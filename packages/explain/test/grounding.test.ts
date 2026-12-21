import { describe, expect, it } from "vitest";
import { RULES, validate } from "@paytriage/core";
import { RULE_NOTES, checkGrounding, responseSchema, toModelFinding, type ModelResponse } from "@paytriage/explain";
import { buildMessage } from "@paytriage/fixtures";

const findings = validate(buildMessage({ transactions: [{ currency: "JPY", amount: "150.25" }] })).map(toModelFinding);
const [finding] = findings;
if (!finding) throw new Error("The test message should have one finding.");

type Item = ModelResponse["explanations"][number];
const item: Item = {
  findingId: finding.id,
  explanation: "JPY allows 0 decimal places, but IntrBkSttlmAmt is written with 2.",
  fix: { kind: "confirm_with_sender", path: finding.path, text: "Confirm the exact amount with the sender." },
};
const codes = (...explanations: Item[]) =>
  checkGrounding(findings, { explanations }).map((problem) => problem.code);

describe("checkGrounding", () => {
  it("accepts an answer that uses only the supplied facts", () => {
    expect(codes(item)).toEqual([]);
  });
  it("rejects an ID the validator did not produce", () => {
    expect(codes(item, { ...item, findingId: "BIC-001#1" })).toEqual(["unknown_finding"]);
  });
  it("rejects a skipped finding", () => {
    expect(codes()).toEqual(["missing_finding"]);
  });
  it("rejects a finding explained twice", () => {
    expect(codes(item, item)).toEqual(["repeated_finding"]);
  });
  it("rejects a kind of fix the rule does not allow", () => {
    expect(codes({ ...item, fix: { ...item.fix, kind: "remove_element" } })).toEqual(["fix_not_allowed"]);
  });
  it("rejects a fix aimed at another element", () => {
    expect(codes({ ...item, fix: { ...item.fix, path: "/Document" } })).toEqual(["wrong_path"]);
  });
  it.each([
    ["an element that is not involved", "The ChrgBr element is also wrong."],
    ["a code that is not in the facts", "The amount should be in USD instead."],
    ["an invented amount", "The amount should be 15025 yen."],
    ["an invented account number", "Use DE89370400440532013000 instead."],
  ])("rejects %s", (_name, explanation) => {
    expect(codes({ ...item, explanation })).toEqual(["unsupported_term"]);
  });

  it("cannot catch a false claim made in ordinary words", () => {
    // A known limit, kept as a test so that nobody assumes otherwise.
    expect(codes({ ...item, explanation: "The debtor's bank has also closed this account." })).toEqual([]);
  });
});

describe("rule notes", () => {
  it("has one note for every rule, and no extra ones", () => {
    expect(Object.keys(RULE_NOTES).toSorted()).toEqual(RULES.map((rule) => rule.id).toSorted());
  });

  it.each(RULES.map((rule) => [rule.id, rule] as const))("%s passes the checks a model must pass", (id, rule) => {
    const note = RULE_NOTES[id];
    if (!note) throw new Error("missing");
    const input = {
      id: `${id}#1`, problem: rule.title, rule: note.meaning, severity: rule.severity,
      path: "/Document", facts: {}, allowedFixes: rule.allowedFixes,
    };
    const response = {
      explanations: [{ findingId: input.id, explanation: note.meaning, fix: { ...note.fix, path: input.path } }],
    };
    expect(responseSchema.safeParse(response).success).toBe(true);
    expect(checkGrounding([input], response)).toEqual([]);
  });
});
