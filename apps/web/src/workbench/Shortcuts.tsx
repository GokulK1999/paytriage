import { useEffect, useRef } from "react";

const SHORTCUTS = [
  ["j", "Next finding"],
  ["k", "Previous finding"],
  ["/", "Filter the findings"],
  ["m", "Ask a model to explain"],
  ["e", "Edit the message"],
  ["?", "Show this list"],
] as const;

interface Props {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly enabled: boolean;
  readonly onEnabled: (enabled: boolean) => void;
}

export function Shortcuts({ open, onClose, enabled, onEnabled }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="shortcuts-title">
      <h2 id="shortcuts-title">Keyboard shortcuts</h2>
      <dl className="shortcuts">
        {SHORTCUTS.map(([key, action]) => (
          <div key={key}>
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
        <div>
          <dt>
            <kbd>Ctrl</kbd> or <kbd>⌘</kbd> <kbd>Enter</kbd>
          </dt>
          <dd>Check the message while editing</dd>
        </div>
      </dl>
      {/* Single-letter shortcuts can fire by accident with speech input, so they can be turned off. */}
      <label className="checkbox">
        <input type="checkbox" checked={enabled} onChange={(event) => onEnabled(event.target.checked)} />
        Use single-key shortcuts
      </label>
      <form method="dialog">
        <button>Close</button>
      </form>
    </dialog>
  );
}
