import type { JudgeRow, ModelRow, Summary } from "../../../../eval/src/summary-types";
import { cut } from "../lib/numbers";

/** The committed results. Empty until "npm run eval:report" has written the file. */
const files = import.meta.glob<Summary>("../../../../eval/results/summary.json", { eager: true, import: "default" });
const committed = Object.values(files)[0];

export function Evaluation({ summary = committed }: { summary?: Summary | undefined }) {
  return (
    <div className="prose">
      <h1>How well does it work?</h1>
      {summary ? <Results summary={summary} /> : <NotFinished />}
    </div>
  );
}

function NotFinished() {
  return (
    <>
      <p>
        The evaluation is not finished, so there are no results here yet. It compares two free models on 30 broken
        messages, and a free account allows only 50 calls a day.
      </p>
      <p>
        You can read{" "}
        <a href="https://github.com/GokulK1999/paytriage/blob/main/docs/EVALUATION.md">how it works and what it cannot show</a>
        .
      </p>
    </>
  );
}

function Results({ summary }: { summary: Summary }) {
  const { validator, models, judge } = summary;
  const { covered, overall, validMessages } = validator;
  const gaps = overall.examples - covered.examples;
  return (
    <>
      <p>
        These results come from {validator.cases} synthetic messages. {validMessages.total} are valid, and the others have
        mistakes that were put there on purpose. They do not show how PayTriage would do on real rejected payments.
      </p>
      {!summary.complete && (
        <p className="message partial">
          <strong>Partial results.</strong> The free models allow 50 calls a day, so the run takes more than one day. The
          numbers below cover only the answers received so far.
        </p>
      )}

      <h2>The validator</h2>
      <p>
        It found <strong>{covered.truePositives} of {covered.examples}</strong> mistakes of the kinds its rules cover,
        and wrongly reported {validMessages.wronglyReported} of {validMessages.total} valid messages. We also planted{" "}
        {gaps} mistakes that no rule covers. Counting those, it found {overall.truePositives} of {overall.examples}.
      </p>
      <p>
        A high score is expected here, because the same author wrote the rules and the mistakes. It shows that the rules
        do what they were meant to do, and little more.
      </p>
      <details>
        <summary>Results for each rule</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Rule or gap</th>
                <th scope="col" className="number">Planted</th>
                <th scope="col" className="number">Found</th>
                <th scope="col" className="number">Missed</th>
                <th scope="col" className="number">False alarms</th>
                <th scope="col" className="number">Precision</th>
                <th scope="col" className="number">Recall</th>
              </tr>
            </thead>
            <tbody>
              {[...validator.byRule, covered, overall].map((row) => (
                <tr key={row.ruleId}>
                  <th scope="row">{ruleLabel(row.ruleId)}</th>
                  <td className="number">{row.examples}</td>
                  <td className="number">{row.truePositives}</td>
                  <td className="number">{row.falseNegatives}</td>
                  <td className="number">{row.falsePositives}</td>
                  <td className="number">{percent(row.precision)}</td>
                  <td className="number">{percent(row.recall)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <h2>The models</h2>
      <p>
        Each model explains the same {summary.caseIds.length} broken messages and gets one try. We then run the automatic
        checks that the app uses.
        {summary.firstAnswerAt && summary.lastAnswerAt && (
          <> The answers were collected {dates(summary.firstAnswerAt, summary.lastAnswerAt)} (UTC).</>
        )}
      </p>
      <h3>Answers that passed every check</h3>
      <ul className="legend">
        <li><i className="cell passed" /> Passed</li>
        <li><i className="cell rejected" /> Rejected</li>
        <li><i className="cell" /> No answer yet</li>
      </ul>
      {models.map((row) => (
        <AnswerGrid key={row.model} row={row} caseIds={summary.caseIds} />
      ))}
      <h3>Seconds for each answer</h3>
      <SpeedChart models={models} />
      <AnswerTable models={models} caseIds={summary.caseIds} />

      <h3>What the checks missed</h3>
      <p>
        Passing the checks does not make an answer right. For message case-081, <code>liquid/lfm-3-1.7b</code> wrote this
        about an account number:
      </p>
      <blockquote>
        Ask the sender to resubmit a correctly formatted IBAN including the three‑letter country code and without spaces
        or dashes.
      </blockquote>
      <p>
        An IBAN starts with a two-letter country code. The checks compare IDs, element names, codes and numbers written
        as digits, so a wrong number written as a word gets through. We found this by reading the answers.
      </p>

      <h2>A model as the judge</h2>
      <p>
        A third model grades each answer from 1 to 5, without knowing who wrote it. It also grades the standard text that
        the app shows when no model is used. This is weaker evidence than the checks above: a model can share the
        mistakes of the models it grades, or simply prefer a style. No person has checked its grades, and small
        differences mean nothing.
      </p>
      {judge ? (
        <JudgeTable rows={judge.rows} judge={judge.model} unusable={judge.unusable} />
      ) : (
        <p className="message partial">The judge has not graded any answers yet.</p>
      )}

      <h2>Repeat it</h2>
      <p>
        The messages come from the fixed seed {summary.seed}, so everyone gets the same ones. Prompt version{" "}
        {summary.promptVersion}. Percentages and averages are cut off, never rounded up. Every raw answer is saved in the
        repository under <code>eval/results</code>.
      </p>
    </>
  );
}

function AnswerGrid({ row, caseIds }: { row: ModelRow; caseIds: readonly string[] }) {
  const byCase = new Map(row.answers.map((answer) => [answer.caseId, answer]));
  return (
    <div className="chart-row">
      <div className="chart-label">
        <span className="mono">{row.model}</span>
        <span>
          {row.accepted} of {row.answered} passed
          {row.answered < row.planned && `, ${row.planned - row.answered} still to run`}
        </span>
      </div>
      {/* The numbers are in the label, and every result is in the table below. */}
      <div className="grid" aria-hidden="true">
        {caseIds.map((caseId) => {
          const outcome = byCase.get(caseId)?.outcome;
          const state = outcome === undefined ? "" : outcome === "accepted" ? "passed" : "rejected";
          return <i key={caseId} className={`cell ${state}`} title={`${caseId}: ${outcomeLabel(outcome)}`} />;
        })}
      </div>
    </div>
  );
}

function SpeedChart({ models }: { models: readonly ModelRow[] }) {
  const slowest = Math.max(10, ...models.flatMap((row) => row.answers.map(({ seconds }) => seconds)));
  const step = slowest > 60 ? 20 : 10;
  const end = Math.ceil(slowest / step) * step;
  const ticks = Array.from({ length: end / step + 1 }, (_, index) => index * step);
  const at = (seconds: number) => ({ left: `${(seconds / end) * 100}%` });
  return (
    <div className="speed">
      {models.map((row) => (
        <div className="chart-row" key={row.model}>
          <div className="chart-label">
            <span className="mono">{row.model}</span>
            <span>Median {cut(row.medianSeconds, 1)} seconds</span>
          </div>
          <div className="strip" aria-hidden="true">
            {ticks.map((tick) => (
              <i key={tick} className="tick" style={at(tick)} />
            ))}
            {row.answers.map(({ caseId, seconds }) => (
              <i key={caseId} className="dot" style={at(seconds)} title={`${caseId}: ${cut(seconds, 1)} seconds`} />
            ))}
            {row.medianSeconds !== null && <i className="median" style={at(row.medianSeconds)} />}
          </div>
        </div>
      ))}
      <div className="chart-row axis" aria-hidden="true">
        <div className="strip-axis">
          {ticks.map((tick) => (
            <span key={tick} style={at(tick)}>
              {tick}
            </span>
          ))}
        </div>
      </div>
      <p className="hint">Each dot is one answer. The upright line marks the median.</p>
    </div>
  );
}

function AnswerTable({ models, caseIds }: { models: readonly ModelRow[]; caseIds: readonly string[] }) {
  return (
    <details>
      <summary>Every answer as a table</summary>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Message</th>
              {models.map(({ model }) => (
                <th scope="col" key={model}>{model}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {caseIds.map((caseId) => (
              <tr key={caseId}>
                <th scope="row">{caseId}</th>
                {models.map(({ model, answers }) => {
                  const answer = answers.find((entry) => entry.caseId === caseId);
                  return (
                    <td key={model}>
                      {outcomeLabel(answer?.outcome)}
                      {answer && `, ${cut(answer.seconds, 1)} s`}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function JudgeTable({ rows, judge, unusable }: { rows: readonly JudgeRow[]; judge: string; unusable: number }) {
  return (
    <>
      <p>
        Judge: <code>{judge}</code>. {unusable === 0 ? "All its answers could be used." : `${unusable} of its answers could not be used.`}
      </p>
      <div className="table-scroll">
        <table className="judge">
          <thead>
            <tr>
              <th scope="col">Written by</th>
              <th scope="col" className="number">Graded</th>
              <th scope="col">Faithful to the findings</th>
              <th scope="col">Clear</th>
              <th scope="col">Useful fix</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.source}>
                <th scope="row">{row.source === "template" ? "Standard text" : row.source}</th>
                <td className="number">{row.graded}</td>
                {[row.faithful, row.clear, row.useful].map((score, index) => (
                  <td key={index}>
                    {cut(score, 2)}
                    {score !== null && (
                      <span className="score" aria-hidden="true">
                        <i style={{ left: `${((score - 1) / 4) * 100}%` }} />
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const percent = (value: number | null): string => (value === null ? "n/a" : `${cut(value * 100, 1)}%`);

function ruleLabel(ruleId: string): string {
  if (ruleId === "covered") return "All rules";
  if (ruleId === "all") return "All rules and gaps";
  return ruleId.startsWith("gap:") ? `Gap: ${ruleId.slice(4).replaceAll("-", " ")}` : ruleId;
}

const OUTCOMES: Record<string, string> = {
  accepted: "Passed",
  unsupported_term: "Rejected: used a term it was not given",
  invalid_json: "Rejected: not valid JSON",
  invalid_shape: "Rejected: wrong form",
  unknown_finding: "Rejected: invented a finding",
  missing_finding: "Rejected: skipped a finding",
  repeated_finding: "Rejected: repeated a finding",
  fix_not_allowed: "Rejected: fix not allowed",
  wrong_path: "Rejected: wrong element",
};
const outcomeLabel = (outcome: string | undefined): string =>
  outcome === undefined ? "No answer yet" : (OUTCOMES[outcome] ?? `Rejected: ${outcome}`);

function dates(first: string, last: string): string {
  const format = (time: string) => new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return format(first) === format(last) ? `on ${format(first)}` : `from ${format(first)} to ${format(last)}`;
}
