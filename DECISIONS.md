# Decisions

D1 to D8 were accepted on 22 December 2026, before Stage 1. The others were added as the work went on. D4 may be revisited later, to store evaluation runs in PostgreSQL.

## D1. Repository structure: Accepted (A)

- **A. npm workspaces in one repository (recommended).** Shared types and one CI run. Slightly more setup.
- **B. Separate API and web folders with their own installs.** Simpler to start, but the finding types get copied and drift apart.

## D2. API framework: Accepted (A)

- **A. Fastify (recommended).** Built-in body size limit, request injection for tests without opening a port, official rate-limit plugin.
- **B. Express.** More widely known, but these parts have to be assembled.

## D3. XML parser: Accepted (A)

- **A. saxes (recommended).** A streaming parser that reports the line of every element and does not resolve custom entities. The current release dates from November 2021, which is a maintenance risk. We contain it behind one small module.
- **B. fast-xml-parser.** Actively maintained. It builds an object directly, and we would need extra work to map findings to exact lines.

Tested saxes 6.0.0 on Node 22.23.5 on 21 December 2026:

| Input | Result |
|---|---|
| Three-line message | Correct line numbers and namespace |
| Nested entity definitions | DOCTYPE reported, entity not expanded, "undefined entity" error |
| External entity pointing to a local file | DOCTYPE reported, file not read, "undefined entity" error |
| Mismatched closing tag | Error with line and column |

One malformed tag produced several errors, so our parser must stop at the first.

## D4. Duplicate detection and storage: Accepted (A)

- **A. No database (recommended).** The caller supplies the message IDs already seen. The browser keeps this list for the session and shows it. Rules stay pure functions, results are reproducible, and nothing a visitor pastes is stored.
- **B. PostgreSQL on a free tier.** Closer to a real bank system and shows SQL skills. It adds a service that can expire, stores visitor data, and one visitor's test could flag another's message.

## D5. Structural checks: Accepted (A)

- **A. A hand-written model of the parts we check (recommended).** Clear errors, and every line can be explained in an interview. It is not full schema validation, and the app says so.
- **B. Validate against the official XSD.** Complete, but error messages are hard to read and it needs a native or WebAssembly library. It could be added later as a cross-check in tests.

## D6. Hosting: Accepted (A)

- **A. Cloudflare Pages for the UI, Render for the API (recommended).** The page loads at once even when the API is asleep. Needs a strict CORS setting.
- **B. Render for both.** One deployment, but visitors wait about a minute for a blank page.

## D7. Versions: Accepted (A, with one change)

- **A. Node 22.13 or later and TypeScript 6.0.** The plan said Node 24, but my machine has Node 22, which is also a long-term support release, and every tool we use supports it. The current `typescript-eslint` (8.77.0) accepts TypeScript below 6.1 only.
- **B. Node 26 and TypeScript 7.** Newest, but linting with type information is not supported by that tool yet.

## D8. Size of the LLM evaluation: Accepted (A)

- **A. 30 broken messages.** About 120 calls for two models and a judge, so roughly three days on the free quota. (D13 later cut this to about 90.) The validator is still measured on all 100 messages.
- **B. All 80 broken messages.** About 320 calls, so a week or more. The runner can resume, so A can grow into B.

## D9. One finding per cause

An IBAN with a space would also have the wrong length and fail the checksum. Reporting all three would bury the real problem, so each check runs only if the one before it passed. The cost is that a second fault in the same IBAN appears only after the first is fixed.

## D10. Reference data is generated from packages

IBAN lengths and currencies come from `ibantools` and `currency-codes`, through a script that records versions and dates. The packages are development tools only, so the running code does not depend on them.

## D11. The model is told what each rule means

The prompt includes a fixed, human-readable meaning for each rule. Without it, the model would explain rules from memory, and small free models are unreliable about ISO 20022 details. The cost is that the model adds less of its own, so the evaluation should compare model answers with the fixed text to see whether the model helps at all.

## D12. Strict matching of terms

The grounding check rejects any element name, code or longer number that was not supplied, even if it is correct. Some good answers will be rejected and retried. For payments, a false rejection costs a few seconds, while an invented account number could cost money.

## D13. The judge grades all answers to a message in one call

It sees both models' answers and our fixed text together, shuffled and unnamed. This needs 30 calls instead of 90, which matters with 50 free calls a day, and it lets us ask whether a model beats no model at all. The cost is that answers may be graded against each other instead of on their own.

## D14. Where the limits are counted: Accepted (A)

- **A. In the server's memory (recommended).** No extra service, and easy to test. A restart sets the counts back to zero, and it works only while there is one server.
- **B. In a shared store such as Redis.** Survives restarts and works with several servers. It adds a service to run and secure, which one free server does not need.

If the counts are lost, OpenRouter's own 50 a day is still the final stop, and the account has no credits to spend.

## D15. The API takes the message, not the findings: Accepted (A)

- **A. Send the XML to `/api/explain` and validate it again (recommended).** The model can only be asked about findings that our own validator produced. Validating twice costs a few milliseconds.
- **B. Send the findings the browser already has.** Smaller requests, but anyone could send invented findings, or use our key to ask the model anything.

## D16. Where the web app checks a message: Accepted (A)

- **A. In the browser, with the same `core` package (recommended).** Findings appear at once, even while the free API is asleep, and the message is not sent anywhere until the user asks for a model. The API still checks the message itself (D15).
- **B. In the API only.** A smaller page and one place that checks. But visitors would wait about a minute for a sleeping server before seeing anything.

## D17. When a model is asked: Accepted (A)

- **A. Only when the user presses a button (recommended).** The standard text is shown straight away. This saves the 50 free calls a day and makes sending the message a clear choice.
- **B. Automatically for every message.** Shows off the model sooner, but uses up the quota on people who are only looking around.

## D18. Our own XML viewer: Accepted (A)

- **A. A small viewer written for this app (recommended).** It does one job: colour the XML, mark lines that have findings and move to them. Editing uses a plain text box.
- **B. An editor library such as CodeMirror.** Editing and highlighting in one place, but a large dependency for a page where people mostly read.

The first version drew everything. A 176 KB test message took 32 seconds to open in a headless browser. It now draws only the lines near the visible part, at most 2,000 characters of one line, and 100 table rows at a time. The same test takes about 0.4 seconds.

## D19. How long the API waits for a model: Accepted (A)

- **A. 45 seconds for each call and 2 minutes in total (recommended).** Of the first 43 answers in the evaluation, 42 arrived within 35 seconds and one took 72. The page shows the standard text's place as loading, and says when the wait is long.
- **B. 30 seconds for each call, the first setting.** That was a guess. It would have cut off 4 of those 43 answers.

## D20. How the API is packaged: Accepted (A)

- **A. A Docker image (recommended).** CI builds the same image that Render runs, and starts it to check that it answers. It would also run on other hosts.
- **B. Render's own Node environment.** Faster builds and no Dockerfile, but nothing tests that exact setup before it goes live.

Cloudflare now points new projects to Workers instead of Pages. Pages is still supported, and needs no extra configuration file for static files, so D6 stays as it is.

## D21. Waking the API: Accepted (A)

- **A. The web app asks for `/api/health` as soon as it opens (recommended).** The free API takes about a minute to start, so it is often ready by the time a visitor asks for a model. No message is sent.
- **B. Wait until the button is pressed.** Fewer requests, but nearly every first visitor would wait the full minute.

A scheduled job that keeps the API awake all day was not considered fair use of a free plan.
