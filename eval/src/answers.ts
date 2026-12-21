import { validate } from "@paytriage/core";
import { PROMPT_VERSION, buildPrompt, checkAnswer, toModelFinding, type ModelConfig, type ModelFinding } from "@paytriage/explain";
import type { Caller } from "./caller";
import type { Case } from "./generator/dataset";
import type { JsonLines } from "./store";

export interface Answer {
  readonly caseId: string;
  readonly model: string;
  readonly promptVersion: string;
  readonly at: string;
  readonly ms: number;
  readonly outcome: string;
  /** Every grounding problem, not just the first. */
  readonly problems: readonly string[];
  readonly raw: string;
}

export const findingsFor = (item: Case): ModelFinding[] =>
  validate(item.xml, { seenMessageIds: item.seenMessageIds }).map(toModelFinding);

/**
 * Asks each model to explain each case once. Unlike the app, a bad answer is not retried,
 * so the result shows how good the model is rather than how good our retries are.
 */
export async function collectAnswers(
  cases: readonly Case[],
  models: readonly ModelConfig[],
  caller: Caller,
  store: JsonLines<Answer>,
  log: (line: string) => void,
): Promise<void> {
  const key = (caseId: string, model: string): string => `${caseId} ${model}`;
  const done = new Set(
    store.read().filter((row) => row.promptVersion === PROMPT_VERSION).map((row) => key(row.caseId, row.model)),
  );
  // One case at a time across all models, so a partial run still compares them on the same cases.
  for (const item of cases) {
    for (const model of models) {
      if (done.has(key(item.id, model.id)) || caller.hasGivenUpOn(model.id)) continue;
      const findings = findingsFor(item);
      const reply = await caller.call(model, buildPrompt(findings), "answer");
      if (!reply) {
        log(`${item.id}  ${model.id}  no answer`);
        continue;
      }
      const { outcome, problems = [] } = checkAnswer(findings, reply.text);
      store.append({
        caseId: item.id,
        model: model.id,
        promptVersion: PROMPT_VERSION,
        at: reply.at,
        ms: reply.ms,
        outcome,
        problems: problems.map(({ code }) => code),
        raw: reply.text,
      });
      log(`${item.id}  ${model.id}  ${outcome}  ${(reply.ms / 1000).toFixed(1)}s`);
    }
  }
}
