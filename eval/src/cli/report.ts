/** Turns the saved results into eval/results/summary.json and prints them. Run: npm run eval:report */
import { mkdirSync, writeFileSync } from "node:fs";
import { PROMPT_VERSION } from "@paytriage/explain";
import { SEED, modelCases } from "../generator/dataset";
import { cut } from "../metrics";
import { summarise } from "../summary";
import { evaluateValidator } from "../validator-eval";
import { RESULTS, answerStore, failureStore, judgementStore, readDataset, readSettings } from "./shared";

const cases = readDataset();
const { models, judge } = readSettings();
const summary = summarise({
  generatedAt: new Date().toISOString(),
  seed: SEED,
  promptVersion: PROMPT_VERSION,
  caseIds: modelCases(cases).map(({ id }) => id),
  modelIds: models.map(({ id }) => id),
  judgeId: judge?.id,
  validator: evaluateValidator(cases),
  answers: answerStore.read(),
  judgements: judgementStore.read(),
  failures: failureStore.read(),
});
mkdirSync(RESULTS, { recursive: true });
writeFileSync(`${RESULTS}/summary.json`, `${JSON.stringify(summary, null, 2)}\n`);

const { covered, overall } = summary.validator;
console.log(`Validator: found ${covered.truePositives} of ${covered.examples} covered defects, ${overall.truePositives} of ${overall.examples} including known gaps, ${overall.falsePositives} false alarms.`);
console.table(
  summary.models.map((row) => ({
    model: row.model,
    answered: `${row.answered} of ${row.planned}`,
    "readable JSON": row.readable,
    "passed all checks": row.accepted,
    "median seconds": row.medianSeconds?.toFixed(1) ?? "n/a",
    "failed calls": row.failedCalls,
  })),
);
if (summary.judge) {
  console.log(`Judge: ${summary.judge.model}. Scores run from 1 to 5 and are weaker evidence than the checks above.`);
  console.table(
    summary.judge.rows.map(({ source, graded, ...scores }) => ({
      source,
      graded,
      ...Object.fromEntries(Object.entries(scores).map(([name, value]) => [name, cut(value, 2)])),
    })),
  );
}
console.log(summary.complete ? "The run is complete." : "PARTIAL: not every planned answer and grade exists yet.");
