import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, parseXml } from "@paytriage/core";

const failure = (xml: string, limits = DEFAULT_LIMITS) => {
  const result = parseXml(xml, limits);
  return result.ok ? undefined : result.failure;
};
const root = (xml: string) => {
  const result = parseXml(xml);
  if (!result.ok) throw new Error(result.failure.kind);
  return result.root;
};

describe("parseXml", () => {
  it("records the line where each element starts", () => {
    const tree = root('<?xml version="1.0"?>\n<a xmlns="urn:x">\n  <b\n    c="1">text</b>\n</a>');
    expect(tree).toMatchObject({ name: "a", namespace: "urn:x", line: 2, path: "/a" });
    expect(tree.children[0]).toMatchObject({ line: 3, text: "text", attributes: { c: "1" } });
  });

  it("adds an index to a path only when siblings share a name", () => {
    const tree = root("<a><b/><c/><b/></a>");
    expect(tree.children.map((node) => node.path)).toEqual(["/a/b[1]", "/a/c", "/a/b[2]"]);
  });

  it("reads the five built-in entities, character references and CDATA", () => {
    expect(root("<a>&lt;&amp;&#65;<![CDATA[<x>]]></a>").text).toBe("<&A<x>");
  });

  it("accepts prefixed namespaces, Windows line endings and a byte order mark", () => {
    const tree = root('\uFEFF<p:a xmlns:p="urn:x">\r\n<p:b/>\r\n</p:a>');
    expect(tree).toMatchObject({ name: "a", namespace: "urn:x" });
    expect(tree.children[0]?.line).toBe(2);
  });

  it("rejects an external entity without reading it", () => {
    const xml = '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]>\n<a>&x;</a>';
    expect(failure(xml)).toEqual({ kind: "doctype", line: 1 });
  });

  it("rejects nested entity definitions before expanding them", () => {
    const entities = Array.from(
      { length: 9 },
      (_, i) => `<!ENTITY e${i + 1} "${`&e${i};`.repeat(10)}">`,
    );
    const xml = `<!DOCTYPE a [<!ENTITY e0 "ha">${entities.join("")}]><a>&e9;</a>`;
    expect(failure(xml)?.kind).toBe("doctype");
  });

  it.each([
    ["empty input", ""],
    ["plain text", "hello"],
    ["mismatched tags", "<a>\n<b></c>\n</a>"],
    ["an unclosed element", "<a>\n<b>"],
    ["an undefined entity", "<a>&nope;</a>"],
    ["two root elements", "<a/><b/>"],
    ["an undeclared prefix", "<p:a/>"],
    ["a repeated attribute", '<a b="1" b="2"/>'],
  ])("reports %s as malformed", (_name, xml) => {
    expect(failure(xml)?.kind).toBe("malformed");
  });

  it("gives the line of the first error only", () => {
    expect(failure("<a>\n<b></c>\n</a>")).toMatchObject({ kind: "malformed", line: 2 });
  });

  it("measures size in bytes, not characters", () => {
    const xml = "<a>é</a>"; // 8 characters, 9 bytes
    expect(failure(xml, { ...DEFAULT_LIMITS, maxBytes: 8 })).toMatchObject({ kind: "too_large", bytes: 9 });
    expect(failure(xml, { ...DEFAULT_LIMITS, maxBytes: 9 })).toBeUndefined();
  });

  it("limits depth and element count, allowing exactly the limit", () => {
    const xml = "<a><b><c/></b></a>";
    expect(failure(xml, { ...DEFAULT_LIMITS, maxDepth: 2 })).toMatchObject({ measure: "depth" });
    expect(failure(xml, { ...DEFAULT_LIMITS, maxDepth: 3 })).toBeUndefined();
    expect(failure(xml, { ...DEFAULT_LIMITS, maxElements: 2 })).toMatchObject({ measure: "elements" });
    expect(failure(xml, { ...DEFAULT_LIMITS, maxElements: 3 })).toBeUndefined();
  });
});
