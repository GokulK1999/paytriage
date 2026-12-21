import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, RULES, validate } from "@paytriage/core";
import { SAMPLES, buildMessage } from "@paytriage/fixtures";

describe("samples", () => {
  it.each(SAMPLES.map((sample) => [sample.id, sample] as const))("%s", (_id, sample) => {
    const found = validate(sample.xml).map(({ ruleId, path }) => ({ ruleId, path }));
    expect(found).toEqual(sample.expected);
  });

  it.each(SAMPLES.map((sample) => [sample.id, sample] as const))("%s matches its file", (id, sample) => {
    expect(readFileSync(`samples/${id}.xml`, "utf8")).toBe(sample.xml);
  });
});

describe("validate", () => {
  const broken = buildMessage({
    transactions: [{ creditorBic: "BAD" }, { creditorBic: "BAD", chargeBearer: "SHA" }],
  });

  it("numbers findings per rule, in document order", () => {
    expect(validate(broken).map((finding) => finding.id)).toEqual(["BIC-001#1", "CHG-001#1", "BIC-001#2"]);
  });

  it("gives the same result every time", () => {
    expect(validate(broken)).toEqual(validate(broken));
  });

  it("points at the right line", () => {
    for (const finding of validate(broken)) {
      const line = broken.split("\n")[finding.line - 1];
      expect(line).toContain(`<${finding.path.split("/").at(-1)}>`);
    }
  });

  it.each([
    ["PARSE-001", "<a>", DEFAULT_LIMITS],
    ["PARSE-002", "<!DOCTYPE a><a/>", DEFAULT_LIMITS],
    ["PARSE-003", "<a/>", { ...DEFAULT_LIMITS, maxBytes: 1 }],
    ["PARSE-004", "<a><b/></a>", { ...DEFAULT_LIMITS, maxDepth: 1 }],
  ])("%s stops every other rule", (ruleId, xml, limits) => {
    expect(validate(xml, { limits }).map((finding) => finding.ruleId)).toEqual([ruleId]);
  });

  it("keeps personal and payment values out of the facts", () => {
    const names = ["Example Debtor Ltd", "Example Creditor Ltd"];
    for (const sample of SAMPLES) {
      const values = [...sample.xml.matchAll(/<(?:IBAN|BICFI|MsgId|EndToEndId|IntrBkSttlmAmt[^>]*)>([^<]+)</g)];
      const facts = JSON.stringify(validate(sample.xml).map((finding) => finding.facts));
      for (const secret of [...names, ...values.map((match) => match[1] ?? "")]) {
        expect(facts).not.toContain(secret);
      }
    }
  });
});

describe("rule list", () => {
  const documented = readFileSync("docs/RULES.md", "utf8")
    .split("\n")
    .map((line) => /^\| ([A-Z]+-\d{3}) \|.*\| (error|warning) \| (\w+) \|$/.exec(line))
    .filter((match) => match !== null)
    .map(([, id, severity, basis]) => `${id} ${severity} ${basis?.toLowerCase()}`);

  it("has no repeated IDs", () => {
    expect(new Set(RULES.map((rule) => rule.id)).size).toBe(RULES.length);
  });

  it("matches docs/RULES.md exactly", () => {
    expect(documented.toSorted()).toEqual(
      RULES.map((rule) => `${rule.id} ${rule.severity} ${rule.basis}`).toSorted(),
    );
  });
});
