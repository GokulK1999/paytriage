import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RULES } from "@paytriage/core";
import { DEFECTS } from "../src/generator/defects";
import { generateDataset, modelCases, type Case } from "../src/generator/dataset";
import { evaluateValidator } from "../src/validator-eval";

const cases = generateDataset();
const count = (kind: Case["kind"]) => cases.filter((item) => item.kind === kind).length;

describe("dataset", () => {
  it("has the planned mix", () => {
    expect([cases.length, count("valid"), count("near_miss"), count("single"), count("several"), count("gap")]).toEqual([100, 8, 12, 60, 12, 8]);
  });
  it("is the same for the same seed and different for another", () => {
    expect(generateDataset()).toEqual(cases);
    expect(generateDataset(1)).not.toEqual(cases);
  });
  it("matches the committed file", () => {
    expect(JSON.parse(readFileSync("eval/dataset/messages.json", "utf8"))).toEqual(cases);
  });
  it("covers every rule except the two size limits, which have unit tests", () => {
    const missing = RULES.map((rule) => rule.id).filter((id) => !DEFECTS.some((defect) => defect.target === id));
    expect(missing).toEqual(["PARSE-003", "PARSE-004"]);
  });
  it("labels every broken message and no valid one", () => {
    for (const item of cases) {
      expect(item.expected.length > 0).toBe(item.kind !== "valid" && item.kind !== "near_miss");
    }
  });
  it("picks 30 different cases for the models", () => {
    const chosen = modelCases(cases);
    expect(new Set(chosen.map((item) => item.id)).size).toBe(30);
    expect(chosen.every((item) => item.kind === "single" || item.kind === "several")).toBe(true);
  });
});

describe("evaluateValidator", () => {
  it("has no unexplained mistakes on the committed messages", () => {
    const { mistakes, validMessages } = evaluateValidator(cases);
    expect(mistakes.filter(({ ruleId }) => !ruleId.startsWith("gap:"))).toEqual([]);
    expect(validMessages).toEqual({ total: 20, wronglyReported: 0 });
  });

  // The next tests give it wrong labels, to prove that it would notice a bad validator.
  const single = cases.find((item) => item.kind === "single" && item.note === "BIC-001");
  if (!single) throw new Error("No BIC case");
  it("counts a missed defect", () => {
    const { overall } = evaluateValidator([{ ...single, expected: [...single.expected, { ruleId: "X-001", path: "/x" }] }]);
    expect(overall).toMatchObject({ truePositives: 1, falseNegatives: 1, precision: 1, recall: 0.5 });
  });
  it("counts a false alarm on a valid message", () => {
    const result = evaluateValidator([{ ...single, expected: [] }]);
    expect(result.overall).toMatchObject({ falsePositives: 1, precision: 0, recall: null });
    expect(result.validMessages.wronglyReported).toBe(1);
  });
  it("does not accept the right rule on the wrong element", () => {
    const { overall } = evaluateValidator([{ ...single, expected: [{ ruleId: "BIC-001", path: "/elsewhere" }] }]);
    expect(overall).toMatchObject({ truePositives: 0, falsePositives: 1, falseNegatives: 1 });
  });
});
