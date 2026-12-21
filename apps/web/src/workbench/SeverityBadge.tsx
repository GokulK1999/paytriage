import type { Severity } from "@paytriage/core";

/** The shape differs as well as the colour, so it can be read without seeing colour. */
export function SeverityMark({ severity }: { severity: Severity }) {
  return (
    <svg className={`mark ${severity}`} viewBox="0 0 12 12" aria-hidden="true">
      {severity === "error" ? <rect x="1" y="1" width="10" height="10" /> : <path d="M6 .5 11.75 11.5H.25Z" />}
    </svg>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`badge ${severity}`}>
      <SeverityMark severity={severity} />
      {severity === "error" ? "Error" : "Warning"}
    </span>
  );
}
