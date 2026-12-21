import type { Answer } from "./answers";
import type { FailedCall } from "./caller";
import { CRITERIA, JUDGE_VERSION, TEMPLATE, type Judgement } from "./judge";
import type { ValidatorResult } from "./validator-eval";

export interface ModelRow {
  readonly model: string;
  readonly answered: number;
  readonly planned: number;
  /** Answers that were valid JSON in the required form. */
  readonly readable: number;
  /** Answers that passed every check at the first try. */
  readonly accepted: number;
  /** How many answers had each kind of problem. One answer can have several. */
  readonly problems: Readonly<Record<string, number>>;
  readonly medianSeconds: number | null;
  /** Calls that were refused or failed, so gave no answer to measure. */
  readonly failedCalls: number;
}

export interface JudgeRow {
  readonly source: string;
  readonly graded: number;
  readonly faithful: number | null;
  readonly clear: number | null;
  readonly useful: number | null;
}

export interface Summary {
  readonly generatedAt: string;
  readonly seed: number;
  readonly promptVersion: string;
  readonly firstAnswerAt: string | null;
  readonly lastAnswerAt: string | null;
  /** False until every planned answer and grade exists. */
  readonly complete: boolean;
  readonly validator: ValidatorResult;
  readonly models: readonly ModelRow[];
  readonly judge: { readonly model: string; readonly version: string; readonly unusable: number; readonly rows: readonly JudgeRow[] } | null;
}

export interface SummaryInput {
  readonly generatedAt: string;
  readonly seed: number;
  readonly promptVersion: string;
  readonly caseIds: readonly string[];
  readonly modelIds: readonly string[];
  readonly judgeId: string | undefined;
  readonly validator: ValidatorResult;
  readonly answers: readonly Answer[];
  readonly judgements: readonly Judgement[];
  readonly failures: readonly FailedCall[];
}

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

function median(values: readonly number[]): number | null {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length / 2;
  return mean(sorted.slice(Math.ceil(middle) - 1, Math.floor(middle) + 1));
}

/** Only counts and averages what is stored. Nothing is estimated for cases that have not been run. */
export function summarise(input: SummaryInput): Summary {
  const planned = new Set(input.caseIds);
  const answers = input.answers.filter((row) => row.promptVersion === input.promptVersion && planned.has(row.caseId));

  const models = input.modelIds.map((model): ModelRow => {
    const own = answers.filter((row) => row.model === model);
    const problems: Record<string, number> = {};
    for (const row of own) for (const code of new Set(row.problems)) problems[code] = (problems[code] ?? 0) + 1;
    return {
      model,
      answered: own.length,
      planned: planned.size,
      readable: own.filter((row) => row.outcome !== "invalid_json" && row.outcome !== "invalid_shape").length,
      accepted: own.filter((row) => row.outcome === "accepted").length,
      problems,
      medianSeconds: median(own.map((row) => row.ms / 1000)),
      failedCalls: input.failures.filter((row) => row.purpose === "answer" && row.model === model).length,
    };
  });

  const judgements = input.judgements.filter(
    (row) =>
      row.judge === input.judgeId &&
      row.judgeVersion === JUDGE_VERSION &&
      row.promptVersion === input.promptVersion &&
      planned.has(row.caseId),
  );
  const scores = judgements.flatMap((row) => row.scores ?? []);
  const judgeRows = [...input.modelIds, TEMPLATE].map((source): JudgeRow => {
    const own = scores.filter((entry) => entry.source === source);
    const [faithful = null, clear = null, useful = null] = CRITERIA.map((criterion) => mean(own.map((entry) => entry[criterion])));
    return { source, graded: own.length, faithful, clear, useful };
  });

  const times = answers.map((row) => row.at).toSorted();
  return {
    generatedAt: input.generatedAt,
    seed: input.seed,
    promptVersion: input.promptVersion,
    firstAnswerAt: times[0] ?? null,
    lastAnswerAt: times.at(-1) ?? null,
    complete:
      models.length > 0 &&
      models.every((row) => row.answered === row.planned) &&
      new Set(judgements.map((row) => row.caseId)).size === planned.size,
    validator: input.validator,
    models,
    judge:
      input.judgeId && judgements.length > 0
        ? { model: input.judgeId, version: JUDGE_VERSION, unusable: judgements.filter((row) => row.scores === null).length, rows: judgeRows }
        : null,
  };
}
