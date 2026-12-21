import { RULES } from "@paytriage/core";
import { BASIS_LABELS } from "../lib/labels";
import { SeverityBadge } from "../workbench/SeverityBadge";

export function HowItWorks() {
  return (
    <div className="prose">
      <h1>Fixed rules find the problems. A language model only explains them.</h1>
      <p>
        PayTriage checks one kind of ISO 20022 message: pacs.008.001.08, the customer credit transfer that banks send to
        each other. The part that decides what is wrong is ordinary code, so the same message always gives the same
        findings. A model can make a finding easier to read, but it can never add, remove or change one.
      </p>

      <h2>What happens to a message</h2>
      <div className="lanes">
        <section>
          <h3>In your browser</h3>
          <ol>
            <li>
              <strong>Read.</strong> The parser records the line of every element. It refuses DOCTYPE declarations and
              messages that are too large or too deeply nested.
            </li>
            <li>
              <strong>Check.</strong> {RULES.length} rules look for problems. Each finding gets an ID, a line and a path.
            </li>
            <li>
              <strong>Explain.</strong> Every rule has a standard explanation and fix. You see these at once, without a
              network.
            </li>
          </ol>
        </section>
        <section>
          <h3>On the server, only if you ask</h3>
          <ol start={4}>
            <li>
              <strong>Check again.</strong> The API runs the same rules on the message. It does not accept findings from
              the browser, because someone could make them up.
            </li>
            <li>
              <strong>Remove values.</strong> The model gets the rule, the element and facts such as “7 characters found”. It
              does not get names, account numbers, amounts or the message itself.
            </li>
            <li>
              <strong>Ask.</strong> A free model writes one explanation for each finding. If it is busy, the next model is
              asked.
            </li>
            <li>
              <strong>Compare.</strong> The answer is checked against the findings. If it fails, it is thrown away and tried
              again. If nothing passes, you keep the standard text.
            </li>
          </ol>
        </section>
      </div>

      <h2>What the check on the model proves</h2>
      <div className="columns">
        <div>
          <h3>It proves that</h3>
          <ul>
            <li>every explanation belongs to a finding the validator made;</li>
            <li>no finding is skipped or explained twice;</li>
            <li>the suggested fix is of a kind the rule allows, and points at the right element;</li>
            <li>any element name, code or longer number in the text was given to the model.</li>
          </ul>
        </div>
        <div>
          <h3>It does not prove that</h3>
          <ul>
            <li>every sentence is true. A model can name the right finding and still describe it badly.</li>
          </ul>
          <p>That is why the validator’s own description always appears above the model’s text.</p>
        </div>
      </div>

      <h2>Limits</h2>
      <ul>
        <li>It is not full schema validation. A message with no findings can still be rejected by a bank.</li>
        <li>
          Payment schemes and SWIFT’s CBPR+ have stricter rules of their own. PayTriage does not check those.
        </li>
        <li>
          The rules have not yet been compared with the official ISO 20022 documents. They come from published bank and
          scheme guides, reference data and general knowledge.
        </li>
        <li>It has only been tested on synthetic messages that this project made.</li>
        <li>It never suggests a corrected account number. A number that passes the checksum can belong to someone else.</li>
        <li>Explanations use free models, which are often busy and can be withdrawn at any time.</li>
      </ul>

      <h2>The rules</h2>
      <p>“PayTriage policy” means that we chose the rule. It does not come from ISO 20022.</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Rule</th>
              <th scope="col">Problem</th>
              <th scope="col">Severity</th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            {RULES.map(({ id, title, severity, basis }) => (
              <tr key={id}>
                <td className="mono">{id}</td>
                <td>{title}</td>
                <td>
                  <SeverityBadge severity={severity} />
                </td>
                <td>{BASIS_LABELS[basis]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
