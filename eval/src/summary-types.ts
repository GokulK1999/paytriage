/** The form of eval/results/summary.json. The web app reads the same file, so this must not import Node modules. */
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
  /** One entry per answer, so that the app can show every result and not only totals. */
  readonly answers: readonly { readonly caseId: string; readonly outcome: string; readonly seconds: number }[];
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
  /** The messages that every model is asked about. */
  readonly caseIds: readonly string[];
  readonly firstAnswerAt: string | null;
  readonly lastAnswerAt: string | null;
  /** False until every planned answer and grade exists. */
  readonly complete: boolean;
  readonly validator: ValidatorResult;
  readonly models: readonly ModelRow[];
  readonly judge: { readonly model: string; readonly version: string; readonly unusable: number; readonly rows: readonly JudgeRow[] } | null;
}
