import type { Finding, Severity } from "@paytriage/core";

export type SortKey = "severity" | "line" | "rule" | "title";
export interface Sort {
  readonly key: SortKey;
  readonly descending: boolean;
}
export type SeverityFilter = "all" | Severity;

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1 };

const COMPARE: Record<SortKey, (a: Finding, b: Finding) => number> = {
  severity: (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  line: (a, b) => a.line - b.line,
  rule: (a, b) => a.ruleId.localeCompare(b.ruleId),
  title: (a, b) => a.title.localeCompare(b.title),
};

/** Equal findings always keep their document order, in both directions. */
export function sortFindings(findings: readonly Finding[], { key, descending }: Sort): Finding[] {
  const compare = COMPARE[key];
  return findings.toSorted((a, b) => (descending ? compare(b, a) : compare(a, b)));
}

export function filterFindings(findings: readonly Finding[], severity: SeverityFilter, text: string): Finding[] {
  const wanted = text.trim().toLowerCase();
  return findings.filter(
    (finding) =>
      (severity === "all" || finding.severity === severity) &&
      `${finding.id} ${finding.title} ${finding.path}`.toLowerCase().includes(wanted),
  );
}

export function count(amount: number, one: string, many = `${one}s`): string {
  return `${amount} ${amount === 1 ? one : many}`;
}
