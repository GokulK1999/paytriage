import { PROMPT_VERSION, RULE_NOTES, checkAnswer, type ChatMessage, type ModelConfig, type ModelFinding, type ModelResponse } from "@paytriage/explain";
import { z } from "zod";
import { findingsFor, type Answer } from "./answers";
import type { Caller } from "./caller";
import type { Case } from "./generator/dataset";
import { Random } from "./generator/random";
import type { JsonLines } from "./store";

export const JUDGE_VERSION = "j1";
export const TEMPLATE = "template";
export const CRITERIA = ["faithful", "clear", "useful"] as const;

const score = z.number().int().min(1).max(5);
const verdictSchema = z.object({
  scores: z.array(z.object({ answer: z.string(), faithful: score, clear: score, useful: score, reason: z.string().max(1000) })),
});

export interface Judgement {
  readonly caseId: string;
  readonly judge: string;
  readonly judgeVersion: string;
  readonly promptVersion: string;
  readonly at: string;
  /** null when the judge's answer could not be used. */
  readonly scores: readonly { readonly source: string; readonly faithful: number; readonly clear: number; readonly useful: number; readonly reason: string }[] | null;
  readonly raw: string;
}

const SYSTEM = `You grade explanations of problems in ISO 20022 payment messages.

You get the findings of a validator, which are correct, and several answers that explain them. Grade each answer on its own, from 1 (very poor) to 5 (excellent):
- faithful: every statement is supported by the findings. Any invented problem, value or cause means 2 or less.
- clear: a payments operations analyst understands it at first reading.
- useful: the suggested fix is specific, safe and possible. Suggesting a made-up account number, amount or date means 1.

Longer is not better. The order of the answers means nothing.

Return only JSON, with one entry per answer:
{"scores":[{"answer":"A","faithful":1,"clear":1,"useful":1,"reason":"one short sentence"}]}`;

/** The fixed text, in the same form as a model's answer, so that the judge cannot tell them apart. */
function templateAnswer(findings: readonly ModelFinding[]): ModelResponse {
  return {
    explanations: findings.map(({ id, path }) => {
      const note = RULE_NOTES[id.split("#")[0] ?? ""];
      if (!note) throw new Error(`No note for ${id}`);
      return { findingId: id, explanation: note.meaning, fix: { ...note.fix, path } };
    }),
  };
}

export function buildJudgePrompt(findings: readonly ModelFinding[], answers: readonly { letter: string; response: ModelResponse }[]): ChatMessage[] {
  return [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: JSON.stringify({
        findings,
        answers: answers.map(({ letter, response }) => ({ answer: letter, explanations: response.explanations })),
      }),
    },
  ];
}

/**
 * Has one model grade the others' answers and the fixed text together, in a shuffled order
 * and without names. Runs only when every model has answered a case, so all are graded side by side.
 */
export async function collectJudgements(
  cases: readonly Case[],
  models: readonly ModelConfig[],
  judge: ModelConfig,
  answers: readonly Answer[],
  caller: Caller,
  store: JsonLines<Judgement>,
  log: (line: string) => void,
): Promise<void> {
  if (models.some((model) => model.id === judge.id)) throw new Error("The judge must not be one of the models it grades.");
  const done = new Set(
    store
      .read()
      .filter((row) => row.judgeVersion === JUDGE_VERSION && row.promptVersion === PROMPT_VERSION && row.judge === judge.id)
      .map((row) => row.caseId),
  );

  for (const item of cases) {
    if (done.has(item.id) || caller.hasGivenUpOn(judge.id)) continue;
    const own = models.map((model) =>
      answers.find((row) => row.caseId === item.id && row.model === model.id && row.promptVersion === PROMPT_VERSION),
    );
    if (own.some((answer) => answer === undefined)) continue;

    const findings = findingsFor(item);
    const readable = own.flatMap((answer) => {
      // An answer that failed a grounding check is still graded. One that is not readable JSON cannot be.
      const parsed = answer && checkAnswer(findings, answer.raw).parsed;
      return parsed ? [{ source: answer.model, response: parsed }] : [];
    });
    const order = new Random(Number(item.id.slice(5)))
      .shuffle([...readable, { source: TEMPLATE, response: templateAnswer(findings) }])
      .map((entry, index) => ({ ...entry, letter: String.fromCharCode(65 + index) }));

    const reply = await caller.call(judge, buildJudgePrompt(findings, order), "judge");
    if (!reply) {
      log(`${item.id}  no answer from the judge`);
      continue;
    }
    const scores = readVerdict(reply.text, order);
    store.append({
      caseId: item.id,
      judge: judge.id,
      judgeVersion: JUDGE_VERSION,
      promptVersion: PROMPT_VERSION,
      at: reply.at,
      scores,
      raw: reply.text,
    });
    log(`${item.id}  ${scores ? "graded" : "unusable answer from the judge"}`);
  }
}

function readVerdict(text: string, order: readonly { letter: string; source: string }[]): Judgement["scores"] {
  let json: unknown;
  try {
    json = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return null;
  }
  const parsed = verdictSchema.safeParse(json);
  if (!parsed.success || parsed.data.scores.length !== order.length) return null;
  const byLetter = new Map(parsed.data.scores.map((entry) => [entry.answer, entry]));
  const scores = order.map(({ letter, source }) => {
    const entry = byLetter.get(letter);
    return entry && { source, faithful: entry.faithful, clear: entry.clear, useful: entry.useful, reason: entry.reason };
  });
  return scores.every((entry) => entry !== undefined) ? scores : null;
}
