import { KNOWN_ELEMENTS, type Finding, type FixKind } from "@paytriage/core";
import { RULE_NOTES } from "./rule-notes";

/** Everything a model is told about a finding. The message itself is never sent. */
export interface ModelFinding {
  readonly id: string;
  readonly problem: string;
  readonly rule: string;
  readonly severity: string;
  readonly path: string;
  readonly facts: Readonly<Record<string, string | number>>;
  readonly allowedFixes: readonly FixKind[];
}

/**
 * Leaves out the line and the description, because the description may quote the message.
 * Element names outside the standard were chosen by the sender, so they are hidden too.
 */
export function toModelFinding(finding: Finding): ModelFinding {
  return {
    id: finding.id,
    problem: finding.title,
    rule: RULE_NOTES[finding.ruleId]?.meaning ?? finding.title,
    severity: finding.severity,
    path: safePath(finding.path),
    facts: finding.facts,
    allowedFixes: finding.allowedFixes,
  };
}

export function safePath(path: string): string {
  return path
    .split("/")
    .map((segment) => {
      const name = segment.replace(/\[\d+\]$/, "");
      return name === "" || KNOWN_ELEMENTS.has(name) ? segment : "UnrecognisedElement";
    })
    .join("/");
}
