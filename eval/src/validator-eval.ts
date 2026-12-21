import { validate } from "@paytriage/core";
import type { Case } from "./generator/dataset";
import { precision, recall, type Counts } from "./metrics";

export interface Row extends Counts {
  readonly ruleId: string;
  /** How many labelled examples there were. A score from very few examples means little. */
  readonly examples: number;
  readonly precision: number | null;
  readonly recall: number | null;
}

export interface ValidatorResult {
  readonly cases: number;
  /** Every labelled defect, including the kinds no rule covers. */
  readonly overall: Row;
  /** Only the kinds of defect that have a rule. */
  readonly covered: Row;
  readonly validMessages: { readonly total: number; readonly wronglyReported: number };
  readonly byRule: readonly Row[];
  readonly mistakes: readonly { readonly caseId: string; readonly kind: "missed" | "false_alarm"; readonly ruleId: string; readonly path: string }[];
}

const row = (ruleId: string, counts: Counts): Row => ({
  ruleId,
  examples: counts.truePositives + counts.falseNegatives,
  ...counts,
  precision: precision(counts),
  recall: recall(counts),
});

/** A report counts as right only if both the rule and the exact element match the label. */
export function evaluateValidator(cases: readonly Case[]): ValidatorResult {
  const counts = new Map<string, { truePositives: number; falsePositives: number; falseNegatives: number }>();
  const count = (ruleId: string) => {
    const current = counts.get(ruleId) ?? { truePositives: 0, falsePositives: 0, falseNegatives: 0 };
    counts.set(ruleId, current);
    return current;
  };
  const mistakes: ValidatorResult["mistakes"][number][] = [];
  let wronglyReported = 0;

  for (const item of cases) {
    const found = validate(item.xml, { seenMessageIds: item.seenMessageIds });
    const unmatched = [...item.expected];
    for (const { ruleId, path } of found) {
      const match = unmatched.findIndex((label) => label.ruleId === ruleId && label.path === path);
      if (match >= 0) {
        unmatched.splice(match, 1);
        count(ruleId).truePositives += 1;
      } else {
        count(ruleId).falsePositives += 1;
        mistakes.push({ caseId: item.id, kind: "false_alarm", ruleId, path });
      }
    }
    for (const { ruleId, path } of unmatched) {
      count(ruleId).falseNegatives += 1;
      mistakes.push({ caseId: item.id, kind: "missed", ruleId, path });
    }
    if (item.expected.length === 0 && found.length > 0) wronglyReported += 1;
  }

  const total = (rows: readonly Counts[]): Counts => ({
    truePositives: rows.reduce((sum, item) => sum + item.truePositives, 0),
    falsePositives: rows.reduce((sum, item) => sum + item.falsePositives, 0),
    falseNegatives: rows.reduce((sum, item) => sum + item.falseNegatives, 0),
  });
  const byRule = [...counts].map(([ruleId, value]) => row(ruleId, value)).toSorted((a, b) => (a.ruleId < b.ruleId ? -1 : 1));
  return {
    cases: cases.length,
    overall: row("all", total(byRule)),
    covered: row("covered", total(byRule.filter(({ ruleId }) => !ruleId.startsWith("gap:")))),
    validMessages: { total: cases.filter(({ expected }) => expected.length === 0).length, wronglyReported },
    byRule,
    mistakes,
  };
}
