import { RULES, type Finding } from "@paytriage/core";
import type { Explanation } from "@paytriage/explain";
import { CopyButton } from "../CopyButton";
import { BASIS_LABELS, FIX_LABELS } from "../lib/labels";
import { SeverityBadge } from "./SeverityBadge";

interface Props {
  readonly finding: Finding;
  readonly explanation: Explanation;
  /** A model is working on a better explanation. */
  readonly waiting: boolean;
  readonly onShowLine: () => void;
}

export function FindingDetail({ finding, explanation, waiting, onShowLine }: Props) {
  const rule = RULES.find(({ id }) => id === finding.ruleId);
  const fromModel = explanation.source !== "template";
  const summary = [
    `${finding.id} (${finding.severity}, line ${finding.line})`,
    finding.path,
    finding.description,
    explanation.explanation,
    `Suggested fix: ${explanation.fix.text}`,
    fromModel ? `Explanation written by ${explanation.source}` : "Standard explanation",
  ].join("\n");

  return (
    <article className="detail" aria-labelledby="detail-title">
      <header>
        <h2 id="detail-title">{finding.title}</h2>
        <SeverityBadge severity={finding.severity} />
        <CopyButton text={summary} label="Copy finding" />
      </header>

      <dl className="facts">
        <dt>Finding</dt>
        <dd className="mono">{finding.id}</dd>
        <dt>Element</dt>
        <dd className="mono path">{finding.path}</dd>
        <dt>Line</dt>
        <dd>
          {finding.line}
          <button type="button" className="link show-line" onClick={onShowLine}>
            Show in message
          </button>
        </dd>
        {rule && (
          <>
            <dt>Rule source</dt>
            <dd>{BASIS_LABELS[rule.basis]}</dd>
          </>
        )}
      </dl>

      <section>
        <h3>What the validator found</h3>
        <p>{finding.description}</p>
      </section>

      <section className="explained" aria-busy={waiting}>
        <h3>What it means</h3>
        {waiting ? <Skeleton lines={2} /> : <p>{explanation.explanation}</p>}
        <h3>Suggested fix</h3>
        {waiting ? (
          <Skeleton lines={2} />
        ) : (
          <p>
            <strong>{FIX_LABELS[explanation.fix.kind]}.</strong> {explanation.fix.text}
          </p>
        )}
        {!waiting && (
          <p className="source">
            {fromModel ? (
              <>
                Written by <span className="mono">{explanation.source}</span>. It passed the automatic checks, but they
                cannot prove that every sentence is right. Compare it with what the validator found.
              </>
            ) : (
              "Standard text for this rule. No model was used."
            )}
          </p>
        )}
      </section>
    </article>
  );
}

function Skeleton({ lines }: { lines: number }) {
  return (
    <div className="skeleton" aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <span key={index} />
      ))}
    </div>
  );
}
