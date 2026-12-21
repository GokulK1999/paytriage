# Architecture

## The design rule

1. The validator is ordinary TypeScript. It is the only component that can create a finding.
2. The language model receives findings, never the raw message. It returns one explanation per finding.
3. A grounding check compares the response with the findings. If it fails, the response is retried, then the next model is tried, then a fixed template is used.

If every model is down, detection still works in full. Only the wording of the explanations changes.

## Flow

```mermaid
flowchart TD
  UI["Web app: runs the same parser and validator, shows standard text"] -->|"only when asked: XML + message IDs already seen"| API["API: size cap, rate limit"]
  API --> PARSE["Parser: rejects DOCTYPE, records line numbers"]
  PARSE --> VAL["Validator: fixed rules"]
  VAL -->|findings| RED["Redaction: facts only, no raw values"]
  RED --> LLM["OpenRouter: model A, then model B"]
  LLM --> CHECK{"Schema and grounding checks"}
  CHECK -->|pass| OUT["Findings + explanations"]
  CHECK -->|"fail, attempts left"| LLM
  CHECK -->|"fail, none left"| TPL["Template explanation"]
  TPL --> OUT
  VAL -->|"findings, unchanged"| OUT
  OUT --> UI
```

The browser and the API run the same `core` package (DECISIONS.md, D15 and D16). The web app compares the finding IDs in the API's answer with its own findings, and discards the answer if they differ.

## What the grounding check can and cannot prove

It checks that:

- every finding ID in the response was produced by the validator;
- every finding is explained exactly once;
- the suggested fix is one of the fix kinds the rule allows, and points at the same element as the finding;
- any XML element name, short code or number of two or more digits in the text was supplied to the model for that finding.

It cannot prove that every sentence is true. A model could cite a valid ID and still describe it wrongly in ordinary words. The evaluation measures how often that happens, and the UI always shows the validator's own description beside the model's text.

## Repository layout

```
packages/core/     parser, rules, finding types. No network, no framework.
packages/explain/  prompt, redaction, model client, grounding check, templates
apps/api/          HTTP server, limits, health endpoint
apps/web/          React app
eval/              seeded generator, scoring, model and judge runners, committed results
samples/           synthetic messages with expected findings
docs/
```

`core` must not import from `explain`, and the evaluation generator must not import `core`. Lint rules enforce both.

## Data model

There is no database (see DECISIONS.md, D4). These are the types that move through the system.

```ts
type Severity = "error" | "warning";

type FixKind =
  | "correct_value"
  | "add_element"
  | "remove_element"
  | "restructure"
  | "confirm_with_sender";

interface Finding {
  id: string;            // "AMT-003#1": rule ID plus its order in the document
  ruleId: string;        // "AMT-003"
  title: string;
  severity: Severity;
  path: string;          // XPath of the element, or of the parent if it is missing
  line: number;          // 1-based
  description: string;   // written by the rule, never by the model
  facts: Record<string, string | number>; // safe to send to a model
  allowedFixes: FixKind[];
}

interface Explanation {
  findingId: string;
  explanation: string;
  fix: { kind: FixKind; path: string; text: string };
  source: string;        // a model ID, or "template"
}

interface ExplainResult {
  explanations: Explanation[];                  // one per finding, same order
  attempts: { model: string; outcome: string }[]; // every call made, for the log and the evaluation
}

interface TriageRequest {
  xml: string;
  seenMessageIds: string[]; // history supplied by the caller, for DUP-001
}
```

The model receives an ID, the rule's title and fixed meaning, the severity, a path, the facts and the allowed fixes. It does not receive `description`, because that can quote the message.

`confirm_with_sender` matters. For a failed IBAN checksum, the tool must never propose a "corrected" account number. A new number that passes the checksum can belong to someone else.

## When a model call fails

| Failure | What happens |
|---|---|
| Timeout, network error, server error, empty answer | Wait, doubling each time with jitter, and try the same model again |
| Provider is busy (429) | Wait if it asks for 8 seconds or less, otherwise use the next model at once |
| Our own OpenRouter quota is used up (429) | Stop calling, because every free model shares it |
| Invalid JSON, wrong shape, failed grounding check | Ask again, saying which check failed |
| Model cannot serve the request | Next model |
| Key, credit or permission problem | Stop calling, because every model would fail |
| All attempts, the total time or the daily cap used up | Fixed text from `rule-notes.ts` |

## Security

| Risk | Handling |
|---|---|
| XXE and entity expansion | Any DOCTYPE is rejected. The parser does not resolve custom entities. |
| Very large or deeply nested input | Byte cap before parsing, then caps on depth and element count. |
| Prompt injection through XML text | Raw message text is not sent to the model. Unexpected values are replaced by their length and type. |
| Someone pastes real data | Visible notice. Messages are not logged or stored, and neither are visitors' addresses in our own logs. The hosts may keep their own. Values are removed before any model call. |
| Free quota used up by visitors | Per-IP rate limit, daily call cap, cached explanations, template fallback. |
| Leaked API key | Key is read only by the API process. |

The daily cap is held in memory, so it resets when a free API host restarts. The hard limit is OpenRouter's own quota on an account with no credits, using only `:free` models.
