import type { ModelFinding } from "./redact";
import type { ModelResponse } from "./schema";

export interface GroundingProblem {
  readonly code:
    | "unknown_finding"
    | "missing_finding"
    | "repeated_finding"
    | "fix_not_allowed"
    | "wrong_path"
    | "unsupported_term";
  readonly detail: string;
}

/** Abbreviations and standard names that are always safe to mention. */
const GENERAL_TERMS = new Set([
  "IBAN", "IBANs", "BIC", "BICs", "UETR", "UETRs", "UUID", "XML", "ISO", "SWIFT", "MT", "ID", "IDs",
  "20022", "4217", "13616", "9362", "97", "NOT", "MUST",
]);

/**
 * Terms that carry a specific claim about the message:
 * XML names (ChrgBr), short codes (SHAR, USD) and numbers of two or more digits.
 */
const SPECIFIC_TERM = /[A-Z][a-z]+(?:[A-Z][A-Za-z0-9]*)+|\b[A-Z]{3,4}\b|\d{2,}/g;

const termsIn = (text: string): string[] => text.match(SPECIFIC_TERM) ?? [];

/**
 * Checks a response against the findings it was meant to explain.
 *
 * It proves that references are real and that no unsupported element, code or number appears.
 * It cannot prove that ordinary sentences are true. The evaluation measures that separately.
 */
export function checkGrounding(
  findings: readonly ModelFinding[],
  response: ModelResponse,
): GroundingProblem[] {
  const problems: GroundingProblem[] = [];
  const byId = new Map(findings.map((finding) => [finding.id, finding]));
  const explained = new Set<string>();

    for (const { findingId, explanation, fix } of response.explanations) {
    const finding = byId.get(findingId);
    if (!finding) {
      problems.push({ code: "unknown_finding", detail: "an ID that was not supplied" });
      continue;
    }

    if (explained.has(findingId)) {
      problems.push({ code: "repeated_finding", detail: findingId });
    }
    explained.add(findingId);

    if (!finding.allowedFixes.includes(fix.kind)) {
      problems.push({ code: "fix_not_allowed", detail: findingId });
    }
    if (fix.path !== finding.path) problems.push({ code: "wrong_path", detail: findingId });

    const supplied = JSON.stringify([finding.problem, finding.rule, finding.path, finding.facts]);
    const supported = new Set([...GENERAL_TERMS, ...termsIn(supplied), ...supplied.split(/\W+/)]);
    if (termsIn(`${explanation} ${fix.text}`).some((term) => !supported.has(term))) {
      problems.push({ code: "unsupported_term", detail: findingId });
    }
  }

  for (const id of byId.keys()) {
    if (!explained.has(id)) {
      problems.push({ code: "missing_finding", detail: id });
    }
  }
  return problems;
}
