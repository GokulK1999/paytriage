import type { XmlNode } from "./types";

export function child(node: XmlNode | undefined, name: string): XmlNode | undefined {
  return node?.children.find((candidate) => candidate.name === name);
}

export function children(node: XmlNode | undefined, name: string): XmlNode[] {
  return node?.children.filter((candidate) => candidate.name === name) ?? [];
}

/** Every element below `node` whose name is in `names`, in document order. */
export function descendants(node: XmlNode, names: ReadonlySet<string>): XmlNode[] {
  return node.children.flatMap((candidate) => [
    ...(names.has(candidate.name) ? [candidate] : []),
    ...descendants(candidate, names),
  ]);
}

/** Dates and numbers: the schema ignores whitespace around them. */
export function trimmed(node: XmlNode): string {
  return node.text.trim();
}
