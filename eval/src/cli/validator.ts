/** Measures the validator on the 100 messages. Needs no network. Run: npm run eval */
import { cut } from "../metrics";
import { evaluateValidator } from "../validator-eval";
import { readDataset } from "./shared";

const percent = (value: number | null): string => (value === null ? "n/a" : `${cut(value * 100, 1)}%`);
const result = evaluateValidator(readDataset());

console.table(
  [...result.byRule, result.covered, result.overall].map((row) => ({
    rule: row.ruleId,
    examples: row.examples,
    found: row.truePositives,
    missed: row.falseNegatives,
    "false alarms": row.falsePositives,
    precision: percent(row.precision),
    recall: percent(row.recall),
  })),
);
console.log(`Valid messages wrongly reported: ${result.validMessages.wronglyReported} of ${result.validMessages.total}.`);
console.log('"covered" leaves out the gap rows, which are real defects that no rule checks.');

const unexpected = result.mistakes.filter(({ ruleId }) => !ruleId.startsWith("gap:"));
if (unexpected.length > 0) {
  console.table(unexpected);
  process.exitCode = 1;
}
