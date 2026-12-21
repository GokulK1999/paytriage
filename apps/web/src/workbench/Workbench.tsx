import { DEFAULT_LIMITS, RULES } from "@paytriage/core";
import { templateFor, type Explanation } from "@paytriage/explain";
import { SAMPLES } from "@paytriage/fixtures";
import { useEffect, useMemo, useRef, useState } from "react";
import { CopyButton } from "../CopyButton";
import { AskError, askForExplanations, type AskFailure } from "../lib/api";
import { checkMessage } from "../lib/check";
import { count, filterFindings, sortFindings, type Sort } from "../lib/findings-list";
import { nextId, previousId } from "../lib/selection";
import { indentXml } from "../lib/xml-lines";
import { FindingDetail } from "./FindingDetail";
import { FindingsTable, type Filters } from "./FindingsTable";
import { MessageEditor } from "./MessageEditor";
import { Shortcuts } from "./Shortcuts";
import { XmlViewer } from "./XmlViewer";

const FIRST_SAMPLE = "several-problems";
const NO_FILTERS: Filters = { severity: "all", text: "" };

/** What the explanation layer is doing for the current message. */
type Asking =
  | { readonly state: "idle" }
  | { readonly state: "waiting"; readonly slow: boolean }
  | { readonly state: "done"; readonly explanations: readonly Explanation[] }
  | { readonly state: "failed"; readonly kind: AskFailure };

const FAILURES: Record<AskFailure, string> = {
  unreachable: "The PayTriage API did not answer. The findings and standard explanations below do not need it.",
  too_many_requests: "Too many requests from your address. Wait a minute, then ask again.",
  too_large: "This message is too large to send to the API.",
  bad_answer: "The API's answer did not match the findings, so it was discarded.",
  server: "The API had an error. The standard explanations are still correct.",
};

const sampleXml = (id: string): string => SAMPLES.find((sample) => sample.id === id)?.xml ?? "";

export function Workbench({ active }: { active: boolean }) {
  const [sampleId, setSampleId] = useState(FIRST_SAMPLE);
  const [seen, setSeen] = useState<readonly string[]>([]);
  const [check, setCheck] = useState(() => checkMessage(sampleXml(FIRST_SAMPLE), []));
  const [selectedId, setSelectedId] = useState(check.findings[0]?.id);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState<Asking>({ state: "idle" });
  const [sort, setSort] = useState<Sort>({ key: "line", descending: false });
  const [filters, setFilters] = useState(NO_FILTERS);
  const [problem, setProblem] = useState<string>();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [shortcutsOn, setShortcutsOn] = useState(true);
  const request = useRef<AbortController>(undefined);
  const searchBox = useRef<HTMLInputElement>(null);
  const xmlPanel = useRef<HTMLElement>(null);

  const { xml, findings, messageId } = check;
  const shown = useMemo(
    () => sortFindings(filterFindings(findings, filters.severity, filters.text), sort),
    [findings, filters, sort],
  );
  const selected = findings.find(({ id }) => id === selectedId);
  const errors = findings.filter(({ severity }) => severity === "error").length;
  const alreadySeen = messageId !== undefined && seen.includes(messageId);

  /** The only way a new message or a new history gets onto the screen. */
  const open = (nextXml: string, nextSampleId: string, history = seen) => {
    request.current?.abort();
    const next = checkMessage(nextXml, history);
    setCheck(next);
    setSampleId(nextSampleId);
    setSelectedId(next.findings[0]?.id);
    setAsking({ state: "idle" });
    setFilters(NO_FILTERS);
    setProblem(undefined);
    setEditing(false);
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > DEFAULT_LIMITS.maxBytes) {
      const kilobytes = (bytes: number) => Math.ceil(bytes / 1024);
      setProblem(`${file.name} is ${kilobytes(file.size)} KB. PayTriage reads messages up to ${kilobytes(DEFAULT_LIMITS.maxBytes)} KB.`);
      return;
    }
    try {
      open(await file.text(), "");
    } catch {
      setProblem(`${file.name} could not be read.`);
    }
  };

  const ask = async () => {
    if (asking.state === "waiting" || findings.length === 0) return;
    const controller = new AbortController();
    request.current = controller;
    setAsking({ state: "waiting", slow: false });
    const slow = setTimeout(() => setAsking({ state: "waiting", slow: true }), 8000);
    try {
      const explanations = await askForExplanations(check, controller.signal);
      if (!controller.signal.aborted) setAsking({ state: "done", explanations });
    } catch (error) {
      if (controller.signal.aborted) return;
      setAsking({ state: "failed", kind: error instanceof AskError ? error.kind : "server" });
    } finally {
      clearTimeout(slow);
    }
  };

  useEffect(() => {
    if (!active || !shortcutsOn || editing || shortcutsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof Element && event.target.closest("input, select, textarea");
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      const ids = shown.map(({ id }) => id);
      const actions: Record<string, () => void> = {
        j: () => setSelectedId(nextId(ids, selectedId)),
        k: () => setSelectedId(previousId(ids, selectedId)),
        "/": () => searchBox.current?.focus(),
        m: () => void ask(),
        e: () => setEditing(true),
        "?": () => setShortcutsOpen(true),
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const explanation =
    selected &&
    ((asking.state === "done" && asking.explanations.find(({ findingId }) => findingId === selected.id)) ||
      templateFor(selected));

  return (
    <div className="workbench">
      <h1 className="visually-hidden">Triage a payment message</h1>
      <div className="toolbar">
        <label>
          Sample
          <select
            value={sampleId}
            onChange={(event) => open(sampleXml(event.target.value), event.target.value)}
          >
            {sampleId === "" && <option value="">Your message</option>}
            {SAMPLES.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className="button file">
          Open file
          <input
            type="file"
            accept=".xml,text/xml,application/xml"
            onChange={(event) => {
              void readFile(event.target.files?.[0]);
              event.target.value = ""; // So that choosing the same file again works.
            }}
          />
        </label>
        <button type="button" onClick={() => setEditing(true)} disabled={editing}>
          Paste or edit
        </button>
        <button type="button" className="push" onClick={() => setShortcutsOpen(true)}>
          Shortcuts
        </button>
      </div>
      {problem && (
        <p className="message failed" role="alert">
          {problem}
        </p>
      )}

      <div className="panes">
        <section className="pane results" aria-label="Findings">
          <header className="pane-head">
            <h2 aria-live="polite">
              {findings.length === 0
                ? "No problems found"
                : [count(errors, "error"), count(findings.length - errors, "warning")]
                    .filter((text) => !text.startsWith("0 "))
                    .join(" and ")}
            </h2>
            {messageId && <span className="mono message-id">{messageId}</span>}
            {findings.length > 0 && (
              <button
                type="button"
                className="primary push"
                onClick={() => void ask()}
                disabled={asking.state === "waiting"}
              >
                {asking.state === "waiting" ? "Asking a model" : "Ask a model to explain"}
              </button>
            )}
          </header>
          <AskingMessage asking={asking} />

          {findings.length === 0 ? (
            <div className="empty">
              <p>
                None of the {RULES.length} rules found a problem. This does not prove that a bank would accept the
                message, because PayTriage does not check the full ISO 20022 schema.
              </p>
            </div>
          ) : (
            <FindingsTable
              all={findings}
              shown={shown}
              selectedId={selectedId}
              onSelect={setSelectedId}
              sort={sort}
              onSort={setSort}
              filters={filters}
              onFilters={setFilters}
              searchBox={searchBox}
            />
          )}
          {selected && explanation && (
            <FindingDetail
              finding={selected}
              explanation={explanation}
              waiting={asking.state === "waiting"}
              onShowLine={() => xmlPanel.current?.scrollIntoView({ block: "start" })}
            />
          )}

          <details className="history">
            <summary>Duplicate check ({count(seen.length, "message ID")} remembered)</summary>
            <p>
              A bank compares each message ID with those it has already processed. Here you build that list yourself. It
              stays in this browser tab and is lost when you close it.
            </p>
            <div className="actions">
              <button
                type="button"
                disabled={messageId === undefined || alreadySeen}
                onClick={() => messageId !== undefined && setSeen([...seen, messageId])}
              >
                Mark this message as processed
              </button>
              <button type="button" disabled={editing} onClick={() => open(xml, sampleId)}>
                Check again
              </button>
              <button type="button" disabled={seen.length === 0} onClick={() => setSeen([])}>
                Clear list
              </button>
            </div>
            {seen.length > 0 && <p className="mono">{seen.join(", ")}</p>}
          </details>
        </section>

        <section className="pane source-pane" aria-label="Message" ref={xmlPanel}>
          {editing ? (
            <MessageEditor
              initial={xml}
              onCheck={(draft) => open(draft, "")}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <>
              <header className="pane-head">
                <h2>Message</h2>
                <span className="push" />
                {isOnOneLine(xml) && (
                  <button type="button" onClick={() => open(indentXml(xml), "")}>
                    Split into lines
                  </button>
                )}
                <CopyButton text={xml} label="Copy XML" />
              </header>
              <XmlViewer xml={xml} findings={findings} selected={selected} onSelect={setSelectedId} />
            </>
          )}
        </section>
      </div>

      <Shortcuts
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        enabled={shortcutsOn}
        onEnabled={setShortcutsOn}
      />
    </div>
  );
}

/** Payment systems often write a whole message on one line, which makes line numbers useless. */
const isOnOneLine = (xml: string): boolean => xml.length > 200 && xml.trim().split("\n").length <= 2;

function AskingMessage({ asking }: { asking: Asking }) {
  const text = (() => {
    switch (asking.state) {
      case "idle":
        return undefined;
      case "waiting":
        return asking.slow
          ? "Still waiting. Free models can take a minute, and the API may be starting up."
          : "Waiting for a model.";
      case "failed":
        return FAILURES[asking.kind];
      case "done":
        return asking.explanations.some(({ source }) => source !== "template")
          ? "Explained by a model. The findings themselves have not changed."
          : "No model gave an answer that passed our checks, so you still have the standard text. Free models are often busy, so try again later.";
    }
  })();
  return (
    <div role="status">{text && <p className={asking.state === "failed" ? "message failed" : "message"}>{text}</p>}</div>
  );
}
