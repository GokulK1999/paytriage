/**
 * Splits XML into coloured pieces, line by line, for display only.
 * It has to cope with broken XML, so it never throws and never drops a character.
 * The validator has its own parser and does not use this.
 */
export type PieceKind = "punctuation" | "name" | "attribute" | "value" | "text" | "comment";

export interface Piece {
  readonly kind: PieceKind;
  readonly text: string;
}

const CHUNK = /<!--[\s\S]*?(?:-->|$)|<[?!][\s\S]*?(?:>|$)|<\/?[^\s<>/]+(?:"[^"]*"|'[^']*'|[^<>"'])*>?|[^<]+|</g;
const TAG = /^(<\/?)([^\s<>/]+)([\s\S]*?)(\/?>)?$/;
const ATTRIBUTE = /([^\s=]+)(\s*=\s*)("[^"]*"|'[^']*')|\s+|[^\s]+/g;

function piecesOf(chunk: string): Piece[] {
  if (chunk.startsWith("<!") || chunk.startsWith("<?")) return [{ kind: "comment", text: chunk }];
  const tag = TAG.exec(chunk);
  if (!tag) return [{ kind: "text", text: chunk }];
  const [, open = "", name = "", rest = "", close = ""] = tag;
  const pieces: Piece[] = [
    { kind: "punctuation", text: open },
    { kind: "name", text: name },
  ];
  for (const [whole, attribute, equals, value] of rest.matchAll(ATTRIBUTE)) {
    if (attribute !== undefined && equals !== undefined && value !== undefined) {
      pieces.push(
        { kind: "attribute", text: attribute },
        { kind: "punctuation", text: equals },
        { kind: "value", text: value },
      );
    } else {
      pieces.push({ kind: "text", text: whole });
    }
  }
  if (close) pieces.push({ kind: "punctuation", text: close });
  return pieces;
}

const chunksOf = (xml: string): string[] => xml.match(CHUNK) ?? [];

/** One entry per line. An empty line is an empty list. */
export function toLines(xml: string): Piece[][] {
  const lines: Piece[][] = [[]];
  // The parser counts \r\n and a lone \r as one line break each, so do the same here.
  for (const { kind, text } of chunksOf(xml.replace(/\r\n?/g, "\n")).flatMap(piecesOf)) {
    text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines.at(-1)?.push({ kind, text: part });
    });
  }
  return lines;
}

/** Puts each element on its own line. Changes only the white space between tags. */
export function indentXml(xml: string): string {
  let depth = 0;
  let output = "";
  let previous = "";
  for (const chunk of chunksOf(xml)) {
    if (chunk.trim() === "") continue;
    const isText = !chunk.startsWith("<");
    const isClosing = chunk.startsWith("</");
    if (isClosing) depth = Math.max(0, depth - 1);
    const closesTextOrEmpty = isClosing && (previous === "text" || previous === "open");
    if (!isText && !closesTextOrEmpty && output) output += `\n${"  ".repeat(depth)}`;
    output += chunk;
    const isOpening = !isText && !isClosing && !/^<[!?]/.test(chunk) && !chunk.endsWith("/>");
    if (isOpening) depth += 1;
    previous = isText ? "text" : isOpening ? "open" : "other";
  }
  return `${output}\n`;
}
