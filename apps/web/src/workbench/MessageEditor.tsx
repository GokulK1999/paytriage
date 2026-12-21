import { useState } from "react";

interface Props {
  readonly initial: string;
  readonly onCheck: (xml: string) => void;
  /** Left out when there is nothing to go back to. */
  readonly onCancel: (() => void) | undefined;
}

export function MessageEditor({ initial, onCheck, onCancel }: Props) {
  const [draft, setDraft] = useState(initial);
  const isEmpty = draft.trim() === "";

  return (
    <form
      className="editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isEmpty) onCheck(draft);
      }}
    >
      <label htmlFor="message">pacs.008 message (XML)</label>
      <textarea
        id="message"
        value={draft}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoFocus
        // Everything starts selected, so pasting replaces the old message.
        onFocus={(event) => event.target.select()}
        placeholder={'<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08">'}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) event.currentTarget.form?.requestSubmit();
        }}
      />
      <div className="actions">
        <button className="primary" disabled={isEmpty}>
          Check message
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
        <span className="hint">Checking happens in your browser. Nothing is sent.</span>
      </div>
    </form>
  );
}
