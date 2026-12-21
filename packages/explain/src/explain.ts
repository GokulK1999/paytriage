import type { Finding, FixKind } from "@paytriage/core";
import { ModelError, type FailureKind, type ModelClient, type ModelConfig } from "./client";
import { checkGrounding, type GroundingProblem } from "./grounding";
import { buildPrompt } from "./prompt";
import { toModelFinding, type ModelFinding } from "./redact";
import { RULE_NOTES } from "./rule-notes";
import { responseSchema, type ModelResponse } from "./schema";

export interface Explanation {
  readonly findingId: string;
  readonly explanation: string;
  readonly fix: { readonly kind: FixKind; readonly path: string; readonly text: string };
  /** A model ID, or "template" when the fixed text was used. */
  readonly source: string;
}

export type Outcome = "accepted" | "invalid_json" | "invalid_shape" | GroundingProblem["code"] | FailureKind;

export interface Attempt {
  readonly model: string;
  readonly outcome: Outcome;
}

export interface ExplainResult {
  readonly explanations: readonly Explanation[];
  readonly attempts: readonly Attempt[];
}

export interface ExplainOptions {
  readonly client: ModelClient;
  /** Tried in order. */
  readonly models: readonly ModelConfig[];
  readonly attemptsPerModel?: number;
  readonly timeoutMs?: number;
  /** Total time allowed for all attempts. */
  readonly deadlineMs?: number;
  /** Findings beyond this number get the fixed text, to keep prompts small. */
  readonly maxFindings?: number;
  /** Called before every request. Return false to stop, for example at a daily limit. */
  readonly allowCall?: () => boolean;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
  readonly random?: () => number;
}

const MAX_WAIT_MS = 8_000;
const RETRYABLE: ReadonlySet<FailureKind> = new Set([
  "timeout", "network", "provider_busy", "account_limit", "server", "empty",
]);

/**
 * Explains findings. Always returns exactly one explanation per finding, in order,
 * and never adds, removes or changes a finding.
 */
export async function explain(findings: readonly Finding[], options: ExplainOptions): Promise<ExplainResult> {
  const forModel = findings.slice(0, options.maxFindings ?? 15);
  const attempts: Attempt[] = [];
  const accepted = forModel.length > 0 ? await askModels(forModel.map(toModelFinding), options, attempts) : undefined;

  const byId = new Map(accepted?.response.explanations.map((item) => [item.findingId, item]));
  return {
    attempts,
    explanations: findings.map((finding) => {
      const item = byId.get(finding.id);
      if (!item || !accepted) return templateFor(finding);
      return {
        findingId: finding.id,
        explanation: item.explanation,
        // The model saw a redacted path. The user gets the real one.
        fix: { ...item.fix, path: finding.path },
        source: accepted.model,
      };
    }),
  };
}

async function askModels(
  findings: readonly ModelFinding[],
  options: ExplainOptions,
  attempts: Attempt[],
): Promise<{ model: string; response: ModelResponse } | undefined> {
  const {
    client,
    models,
    attemptsPerModel = 2,
    timeoutMs = 25_000,
    deadlineMs = 60_000,
    allowCall = () => true,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
    random = Math.random,
  } = options;
  const deadline = now() + deadlineMs;

  for (const model of models) {
    let feedback: string | undefined;
    for (let attempt = 0; attempt < attemptsPerModel; attempt += 1) {
      const remaining = deadline - now();
      if (remaining <= 0 || !allowCall()) return undefined;

      try {
        const signal = AbortSignal.timeout(Math.min(timeoutMs, remaining));
        const text = await client.complete(model, buildPrompt(findings, feedback), signal);
        const checked = checkAnswer(findings, text);
        attempts.push({ model: model.id, outcome: checked.outcome });
        if (checked.response) return { model: model.id, response: checked.response };
        feedback = checked.feedback;
      } catch (error) {
        if (!(error instanceof ModelError)) throw error;
        attempts.push({ model: model.id, outcome: error.kind });
        if (error.kind === "account") return undefined;
        if (!RETRYABLE.has(error.kind)) break;
        const waitRequested = error.retryAfterMs;
        if (error.kind === "account_limit" && (waitRequested === undefined || waitRequested > MAX_WAIT_MS)) {
          return undefined; // The next model would hit the same limit.
        }
        // Without a waiting time, a busy provider rarely recovers in a second or two.
        if (error.kind === "provider_busy" && waitRequested === undefined) break;
        if (attempt + 1 === attemptsPerModel) break;
        // Doubles each time, with jitter so that many clients do not retry together.
        const backoff = 1000 * 2 ** attempt * (0.5 + random() / 2);
        const wait = Math.max(backoff, waitRequested ?? 0);
        // A long wait is worse for the user than trying the next model.
        if (wait > MAX_WAIT_MS || now() + wait >= deadline) break;
        await sleep(wait);
      }
    }
  }
  return undefined;
}

export interface CheckedAnswer {
  readonly outcome: Outcome;
  /** Set only when the answer passed every check. */
  readonly response?: ModelResponse;
  /** Set when the answer had the right form, even if a grounding check failed. */
  readonly parsed?: ModelResponse;
  readonly problems?: readonly GroundingProblem[];
  readonly feedback?: string;
}

/** Runs every check on a model's raw answer. Also used by the evaluation, so both measure the same thing. */
export function checkAnswer(findings: readonly ModelFinding[], text: string): CheckedAnswer {
  let json: unknown;
  try {
    // Some models wrap JSON in a Markdown code block even when told not to.
    json = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { outcome: "invalid_json", feedback: "it was not valid JSON" };
  }
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) {
    return { outcome: "invalid_shape", feedback: "it did not match the required JSON form or lengths" };
  }
  const problems = checkGrounding(findings, parsed.data);
  const [first] = problems;
  if (first) {
    const feedback = problems.map(({ code, detail }) => `${code.replaceAll("_", " ")} (${detail})`).join(", ");
    return { outcome: first.code, feedback, parsed: parsed.data, problems };
  }
  return { outcome: "accepted", response: parsed.data, parsed: parsed.data };
}

/** The fixed text for a finding. Needs no network. */
export function templateFor(finding: Finding): Explanation {
  const note = RULE_NOTES[finding.ruleId];
  if (!note) throw new Error(`No note for rule ${finding.ruleId}`);
  return {
    findingId: finding.id,
    explanation: note.meaning,
    fix: { kind: note.fix.kind, path: finding.path, text: note.fix.text },
    source: "template",
  };
}
