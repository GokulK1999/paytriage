import type { Finding } from "@paytriage/core";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { toLines, type Piece } from "../lib/xml-lines";
import { SeverityMark } from "./SeverityBadge";

interface Props {
  readonly xml: string;
  readonly findings: readonly Finding[];
  readonly selected: Finding | undefined;
  readonly onSelect: (id: string) => void;
}

/** Must match the line height in styles.css. */
const LINE_HEIGHT = 21;
/** Shorter messages are drawn whole, so that the browser's own search finds everything. */
const DRAW_ALL_BELOW = 1500;
const WINDOW = 200;
/** A whole message on one line would otherwise be tens of thousands of coloured pieces. */
const LONGEST_LINE = 2000;

export function XmlViewer({ xml, findings, selected, onSelect }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => toLines(xml), [xml]);
  const byLine = useMemo(() => groupByLine(findings), [findings]);
  const longest = useMemo(() => lines.reduce((most, line) => Math.min(Math.max(most, lengthOf(line)), LONGEST_LINE), 0), [lines]);

  // For long messages, only the lines near the visible part exist. This is the first of them.
  const [first, setFirst] = useState(0);
  const isLong = lines.length > DRAW_ALL_BELOW;
  const start = isLong ? Math.min(first, lines.length - 1) : 0;
  const drawn = isLong ? lines.slice(start, start + WINDOW) : lines;

  // Moves only this panel. scrollIntoView would also move the page.
  useEffect(() => {
    const box = scroller.current;
    if (!box || !selected) return;
    const smooth = !isLong && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({
      top: (selected.line - 1) * LINE_HEIGHT - box.clientHeight / 3,
      left: 0,
      behavior: smooth ? "smooth" : "instant",
    });
  }, [selected, isLong]);

  return (
    <div
      className="xml"
      ref={scroller}
      role="region"
      aria-label="Message XML"
      tabIndex={0}
      onScroll={(event) => {
        if (!isLong) return;
        // Changes in steps of 50 lines, so most scrolling does not redraw anything.
        const top = Math.floor(event.currentTarget.scrollTop / LINE_HEIGHT);
        setFirst(Math.max(0, Math.floor(top / 50) * 50 - 50));
      }}
    >
      <div
        className="xml-lines"
        style={{
          paddingTop: start * LINE_HEIGHT,
          paddingBottom: (lines.length - start - drawn.length) * LINE_HEIGHT,
          // One "ch" is one character in a monospaced font. The rest is the gutter and the finding's tag.
          minWidth: `max(100%, calc(${longest}ch + 220px))`,
        }}
      >
        {drawn.map((pieces, index) => {
          const number = start + index + 1;
          const here = byLine.get(number);
          const isSelected = selected?.line === number;
          return (
            <Line
              key={number}
              number={number}
              pieces={pieces}
              findings={here}
              selectedId={isSelected ? selected.id : undefined}
              onSelect={onSelect}
            />
          );
        })}
      </div>
    </div>
  );
}

function groupByLine(findings: readonly Finding[]): Map<number, Finding[]> {
  const groups = new Map<number, Finding[]>();
  for (const finding of findings) {
    const group = groups.get(finding.line);
    if (group) group.push(finding);
    else groups.set(finding.line, [finding]);
  }
  return groups;
}

const lengthOf = (pieces: readonly Piece[]): number => pieces.reduce((sum, { text }) => sum + text.length, 0);

/** Cuts a very long line for display. */
function cutLine(pieces: readonly Piece[]): { shown: readonly Piece[]; hidden: number } {
  const length = lengthOf(pieces);
  if (length <= LONGEST_LINE) return { shown: pieces, hidden: 0 };
  const shown: Piece[] = [];
  let left = LONGEST_LINE;
  for (const { kind, text } of pieces) {
    shown.push({ kind, text: text.slice(0, left) });
    left -= text.length;
    if (left <= 0) break;
  }
  return { shown, hidden: length - LONGEST_LINE };
}

interface LineProps {
  readonly number: number;
  readonly pieces: readonly Piece[];
  readonly findings: readonly Finding[] | undefined;
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string) => void;
}

/** Memoised, so that selecting a finding redraws two lines and not thousands. */
const Line = memo(function Line({ number, pieces, findings, selectedId, onSelect }: LineProps) {
  const { shown, hidden } = cutLine(pieces);
  const worst = findings?.find(({ severity }) => severity === "error") ?? findings?.[0];
  const className = ["line", worst && `has-${worst.severity}`, selectedId && "selected"].filter(Boolean).join(" ");
  return (
    <div className={className} data-line={number} aria-current={selectedId ? "true" : undefined}>
      <span className="gutter">
        {worst && (
          <button
            type="button"
            onClick={() => onSelect(worst.id)}
            aria-label={`Line ${number}: ${worst.title}`}
            title={findings?.slice(0, 10).map(({ id, title }) => `${id} ${title}`).join("\n")}
          >
            <SeverityMark severity={worst.severity} />
          </button>
        )}
        <span aria-hidden="true">{number}</span>
      </span>
      <code>
        {shown.map(({ kind, text }, index) => (
          <span key={index} className={`x-${kind}`}>
            {text}
          </span>
        ))}
        {hidden > 0 && <span className="x-comment"> ({hidden} more characters are not shown)</span>}
        {selectedId && <span className="line-tag">{selectedId}</span>}
      </code>
    </div>
  );
});
