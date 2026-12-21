import { SaxesParser } from "saxes";
import type { XmlNode } from "./types";

export interface ParseLimits {
  readonly maxBytes: number;
  readonly maxDepth: number;
  readonly maxElements: number;
}

export const DEFAULT_LIMITS: ParseLimits = {
  maxBytes: 256 * 1024,
  maxDepth: 32,
  maxElements: 20_000,
};

export type ParseFailure =
  | { readonly kind: "malformed"; readonly line: number; readonly detail: string }
  | { readonly kind: "doctype"; readonly line: number }
  | { readonly kind: "too_large"; readonly line: 1; readonly bytes: number; readonly limit: number }
  | {
      readonly kind: "too_complex";
      readonly line: number;
      readonly measure: "depth" | "elements";
      readonly limit: number;
    };

export type ParseResult =
  | { readonly ok: true; readonly root: XmlNode }
  | { readonly ok: false; readonly failure: ParseFailure };

interface Building {
  name: string;
  namespace: string;
  attributes: Record<string, string>;
  children: Building[];
  text: string;
  line: number;
  path: string;
}

/** Thrown to stop saxes at the first problem. Never leaves this module. */
class Stop extends Error {
  constructor(readonly failure: ParseFailure) {
    super(failure.kind);
  }
}

/**
 * Turns XML text into a tree that remembers line numbers.
 *
 * Security: saxes does not resolve custom or external entities, and we also stop
 * at any DOCTYPE. Size is checked before parsing; depth and element count during it.
 */
export function parseXml(xml: string, limits: ParseLimits = DEFAULT_LIMITS): ParseResult {
  const bytes = new TextEncoder().encode(xml).length;
  if (bytes > limits.maxBytes) {
    return { ok: false, failure: { kind: "too_large", line: 1, bytes, limit: limits.maxBytes } };
  }

  const parser = new SaxesParser({ xmlns: true, position: true });
  const stack: Building[] = [];
  let root: Building | undefined;
  let elements = 0;
  let tagStartLine = 1;

  parser.on("error", (error) => {
    // saxes prefixes messages with "line:column: ". The line is reported separately.
    const detail = error.message.replace(/^\d+:\d+: /, "");
    throw new Stop({ kind: "malformed", line: parser.line, detail });
  });
  parser.on("doctype", () => {
    throw new Stop({ kind: "doctype", line: parser.line });
  });
  // Fires when the tag name is read, so a tag spread over several lines keeps its first line.
  parser.on("opentagstart", () => {
    // By now saxes has read one character past the name. If that was a line break, step back.
    tagStartLine = parser.column === 0 ? parser.line - 1 : parser.line;
  });
  parser.on("opentag", (tag) => {
    elements += 1;
    if (elements > limits.maxElements) {
      throw new Stop({
        kind: "too_complex",
        line: tagStartLine,
        measure: "elements",
        limit: limits.maxElements,
      });
    }
    if (stack.length >= limits.maxDepth) {
      throw new Stop({
        kind: "too_complex",
        line: tagStartLine,
        measure: "depth",
        limit: limits.maxDepth,
      });
    }
    const attributes: Record<string, string> = {};
    for (const attribute of Object.values(tag.attributes)) {
      attributes[attribute.name] = attribute.value;
    }
    const node: Building = {
      name: tag.local,
      namespace: tag.uri,
      attributes,
      children: [],
      text: "",
      line: tagStartLine,
      path: "",
    };
    const parent = stack.at(-1);
    if (parent) parent.children.push(node);
    else root = node;
    stack.push(node);
  });
  const addText = (text: string): void => {
    const current = stack.at(-1);
    if (current) current.text += text;
  };
  parser.on("text", addText);
  parser.on("cdata", addText);
  parser.on("closetag", () => {
    stack.pop();
  });

  try {
    // saxes reports a leading byte order mark as an error, but files often have one.
    parser.write(xml.replace(/^\uFEFF/, "")).close();
  } catch (error) {
    if (error instanceof Stop) return { ok: false, failure: error.failure };
    throw error;
  }
  if (!root) {
    return { ok: false, failure: { kind: "malformed", line: 1, detail: "no root element." } };
  }
  assignPaths(root, `/${root.name}`);
  return { ok: true, root };
}

/** Adds an index only where siblings share a name: CdtTrfTxInf[2]. */
function assignPaths(node: Building, path: string): void {
  node.path = path;
  const totals = new Map<string, number>();
  for (const child of node.children) totals.set(child.name, (totals.get(child.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  for (const child of node.children) {
    const position = (seen.get(child.name) ?? 0) + 1;
    seen.set(child.name, position);
    const index = (totals.get(child.name) ?? 0) > 1 ? `[${position}]` : "";
    assignPaths(child, `${path}/${child.name}${index}`);
  }
}
