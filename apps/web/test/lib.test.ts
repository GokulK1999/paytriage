import { SAMPLES } from "@paytriage/fixtures";
import { parseXml, validate } from "@paytriage/core";
import { describe, expect, it } from "vitest";
import { checkMessage } from "../src/lib/check";
import { filterFindings, sortFindings } from "../src/lib/findings-list";
import { nextId, previousId } from "../src/lib/selection";
import { indentXml, toLines } from "../src/lib/xml-lines";

const textOf = (xml: string) => toLines(xml).map((pieces) => pieces.map(({ text }) => text).join("")).join("\n");
const several = validate(SAMPLES.find(({ id }) => id === "several-problems")?.xml ?? "");

describe("toLines", () => {
  it.each(SAMPLES.map(({ id, xml }) => [id, xml]))("keeps every character of %s", (_id, xml) => {
    expect(textOf(xml)).toBe(xml);
  });
  it.each([
    "<a", "<", "a < b", "<a b='1' c>", '<a b="x>y">t</a>', "<!-- open", "<a><b</a>", "</", "<>", "", "&lt;<a/>\n\n",
  ])("keeps every character of broken input %j", (xml) => {
    expect(textOf(xml)).toBe(xml);
  });
  it("counts lines the way the parser does", () => {
    const xml = "<a>\r\n<b>\r<c/>\n</b></a>";
    const parsed = parseXml(xml);
    const line = parsed.ok ? parsed.root.children[0]?.children[0]?.line : undefined;
    expect(toLines(xml)[(line ?? 0) - 1]?.[1]).toEqual({ kind: "name", text: "c" });
  });
  it("tells the parts of a tag apart", () => {
    expect(toLines('<Amt Ccy="EUR">5</Amt>')[0]).toEqual([
      { kind: "punctuation", text: "<" }, { kind: "name", text: "Amt" }, { kind: "text", text: " " },
      { kind: "attribute", text: "Ccy" }, { kind: "punctuation", text: "=" }, { kind: "value", text: '"EUR"' },
      { kind: "punctuation", text: ">" }, { kind: "text", text: "5" },
      { kind: "punctuation", text: "</" }, { kind: "name", text: "Amt" }, { kind: "punctuation", text: ">" },
    ]);
  });
});

describe("indentXml", () => {
  it("restores a sample that was squeezed onto one line", () => {
    const xml = SAMPLES[0]?.xml ?? "";
    expect(indentXml(xml.replace(/>\s+</g, "><")).trim()).toBe(xml.trim());
  });
  it("does not change values", () => {
    expect(indentXml("<a><b> x </b><c/><d></d></a>")).toBe("<a>\n  <b> x </b>\n  <c/>\n  <d></d>\n</a>\n");
  });
});

describe("checkMessage", () => {
  it("finds the message ID", () => {
    expect(checkMessage(SAMPLES[1]?.xml ?? "", []).messageId).toBe("MSG-0002");
    expect(checkMessage("<broken", []).messageId).toBeUndefined();
  });
  it("reports a message ID from the history", () => {
    expect(checkMessage(SAMPLES[1]?.xml ?? "", ["MSG-0002"]).findings.map(({ ruleId }) => ruleId)).toEqual(["DUP-001"]);
  });
});

describe("findings list", () => {
  const ids = (findings: { id: string }[]) => findings.map(({ id }) => id);
  it("sorts both ways", () => {
    expect(ids(sortFindings(several, { key: "rule", descending: false }))).toEqual(["AMT-001#1", "BIC-001#1", "ID-003#1"]);
    expect(ids(sortFindings(several, { key: "line", descending: true }))).toEqual(["ID-003#1", "AMT-001#1", "BIC-001#1"]);
  });
  it("filters by severity and by text", () => {
    expect(filterFindings(several, "warning", "")).toEqual([]);
    expect(ids(filterFindings(several, "all", " uetr "))).toEqual(["ID-003#1"]);
  });
});

describe("previousId", () => {
  const ids = ["a", "b", "c"];
  it("moves up one row", () => expect(previousId(ids, "c")).toBe("b"));
  it("stops at the top", () => expect(previousId(ids, "a")).toBe("a"));
  it("starts at the bottom when nothing is selected", () => expect(previousId(ids, undefined)).toBe("c"));
  it("starts at the bottom when a filter hid the selected row", () => expect(previousId(ids, "hidden")).toBe("c"));
  it("returns nothing for an empty list", () => expect(previousId([], undefined)).toBeUndefined());
});

describe("nextId", () => {
  const ids = ["a", "b", "c"];
  it("moves down one row", () => expect(nextId(ids, "a")).toBe("b"));
  it("stops at the bottom", () => expect(nextId(ids, "c")).toBe("c"));
  it("starts at the top when nothing is selected", () => expect(nextId(ids, undefined)).toBe("a"));
  it("starts at the top when a filter hid the selected row", () => expect(nextId(ids, "hidden")).toBe("a"));
  it("returns nothing for an empty list", () => expect(nextId([], undefined)).toBeUndefined());
});
