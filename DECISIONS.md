# Decisions

Status is **Proposed** until I accept it.

## D1. Repository structure: Proposed

- **A. npm workspaces in one repository (recommended).** Shared types and one CI run. Slightly more setup.
- **B. Separate API and web folders with their own installs.** Simpler to start, but the finding types get copied and drift apart.

## D2. API framework: Proposed

- **A. Fastify (recommended).** Built-in body size limit, request injection for tests without opening a port, official rate-limit plugin.
- **B. Express.** More widely known, but these parts have to be assembled.

## D3. XML parser: Proposed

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

## D4. Duplicate detection and storage: Proposed

- **A. No database (recommended).** The caller supplies the message IDs already seen. The browser keeps this list for the session and shows it. Rules stay pure functions, results are reproducible, and nothing a visitor pastes is stored.
- **B. PostgreSQL on a free tier.** Closer to a real bank system and shows SQL skills. It adds a service that can expire, stores visitor data, and one visitor's test could flag another's message.

## D5. Structural checks: Proposed

- **A. A hand-written model of the parts we check (recommended).** Clear errors, and every line can be explained in an interview. It is not full schema validation, and the app says so.
- **B. Validate against the official XSD.** Complete, but error messages are hard to read and it needs a native or WebAssembly library. It could be added later as a cross-check in tests.

## D6. Hosting: Proposed

- **A. Cloudflare Pages for the UI, Render for the API (recommended).** The page loads at once even when the API is asleep. Needs a strict CORS setting.
- **B. Render for both.** One deployment, but visitors wait about a minute for a blank page.

## D7. Versions: Proposed

- **A. Node 24 and TypeScript 6.0 (recommended).** Node 24 is a long-term support release. The current `typescript-eslint` (8.77.0) accepts TypeScript below 6.1 only.
- **B. Node 26 and TypeScript 7.** Newest, but linting with type information is not supported by that tool yet.
