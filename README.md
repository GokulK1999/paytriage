# PayTriage

[![CI](https://github.com/GokulK1999/paytriage/actions/workflows/ci.yml/badge.svg)](https://github.com/GokulK1999/paytriage/actions/workflows/ci.yml)

PayTriage takes a rejected ISO 20022 payment message (pacs.008), finds what is wrong with it, explains each problem in plain English and suggests a fix.

**[Open the live app](https://paytriage.pages.dev)**. It uses synthetic data only, so do not paste real payment messages.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/triage-dark.png">
  <img src="docs/images/triage-light.png" alt="The triage screen: a table of three errors on the left, and the message on the right with line 35 highlighted">
</picture>

## The design rule

**Fixed rules find the problems. A language model only explains them.**

A model that is asked "what is wrong with this payment?" can invent a problem. Here it never gets that question. Ordinary code decides what is wrong, and the model gets a list of findings to explain. Code then compares the answer with that list. An answer that mentions any other finding, skips one, or uses an element, code or number it was not given is rejected.

If every model is down, detection still works in full, and each rule has a standard explanation.

```mermaid
flowchart LR
  XML[Message] --> V["Validator: 38 fixed rules"]
  V -->|findings| S[Standard explanations]
  V -->|"findings, values removed"| M[Free model, then a second one]
  M --> C{"Checks: same findings? allowed fix? no new terms?"}
  C -->|pass| E[Model explanations]
  C -->|"fail, after retries"| S
```

The first two steps run in the browser. The API repeats the validation before it asks a model, so nobody can send it made-up findings. More in [Architecture](docs/ARCHITECTURE.md).

## Results

<!-- RESULTS -->

### Validator

Measured on 100 synthetic messages from a fixed seed (`npm run eval`):

| | Result |
|---|---|
| Planted mistakes of the kinds the rules cover | 98 of 98 found |
| All planted mistakes, including 8 that no rule covers | 98 of 106 found |
| Valid messages wrongly reported | 0 of 20 |

**This is not evidence about real payments.** The same author wrote the rules and the mistakes, so a high score is expected.

### Models

The comparison of two free models is not finished. Free accounts get 50 calls a day, so it runs over more than one day. The method and its limits are in [Evaluation](docs/EVALUATION.md).

<!-- /RESULTS -->

## Quick start

You need Node 22.13 or later. No key is needed for this part.

```
npm install
npm test
npm run triage -- samples/several-problems.xml
npm run dev:web
```

The last command starts the web app at http://localhost:5173.

To use a model as well:

1. Copy `.env.example` to `.env` and add a free [OpenRouter key](https://openrouter.ai/keys).
2. Run `npm run models:check` to see which free models answer now. Put two of them in `OPENROUTER_MODELS`.
3. Run `npm run dev:api` in a second Terminal window.

With Docker, `docker compose up --watch` starts both parts, and Node is not needed.

## Main decisions

| Decision | Reason |
|---|---|
| Validate in the browser, with the same code as the API | Findings appear at once, even while the free API is asleep |
| Send the model facts, not the message | Names, account numbers and amounts stay out of the prompt, and so does any hidden instruction in the XML |
| Reject any unknown element, code or number | Some good answers are lost, but an invented account number could cost money |
| No database | Nothing a visitor pastes is stored |
| Never suggest a corrected account number | A number that passes the checksum can belong to someone else |

All 21 decisions, each with the option we did not choose, are in [DECISIONS.md](DECISIONS.md).

## Limits

- It is not full schema validation, and it does not check the stricter rules of payment schemes or CBPR+. A message with no findings can still be rejected.
- The rules have not yet been compared with the official ISO 20022 documents. [Rules](docs/RULES.md) shows where each one comes from.
- The comparison of two models is not finished, so there are no final model results yet.
- The automatic checks cannot prove that every sentence is true. In case-081 of the evaluation, a model asked for a "three-letter country code" in an IBAN. The right length is two, and the checks let it through.
- It was tested only on synthetic messages made by this project.
- The free API sleeps after 15 minutes and takes about a minute to start. Free models are often busy.

## What broke, and the lessons

| What broke | Cause | Fix |
|---|---|---|
| Every finding fell back to the standard text in the first live run, although all the tests passed | The code retried a busy model after about a second, and the tests checked only that it retried, not whether that helps | Go to the next model at once, unless the provider asks for a short wait |
| A 176 KB message froze the page for 32 seconds | The rules took 0.1 seconds. Drawing every line and table row took the rest | Draw only the visible part. The same test takes about 0.4 seconds |
| Some findings pointed one line too low | The XML library reads one character past a tag's name before it reports the tag | Correct the line when that character is a line break. A test covers it |
| The API's 30-second limit was too short | It was a guess. In the first 43 real answers, 4 took longer | 45 seconds, based on those answers |
| On the live site, a model said a bank code "has 8 characters, but it must have either 8 or 11", and the checks passed it | Both numbers were supplied, so nothing looked invented. The rule gives the model the length, but not which part of the code is wrong. The real fault was a hyphen where the country code belongs | Not fixed yet. The rule will name the wrong part once the evaluation is finished, because changing it midway would mix two versions in one result |

What this project taught, in short:

- **Passing tests only cover the failures someone thought of.** The retry mistake only showed up in the first live run.
- **Measure before fixing.** Timing the frozen page showed that the rules took 0.1 of the 32 seconds, so making them faster would have changed nothing. The time limit was a guess until there were real answers to time.
- **Checks can show that nothing was invented, not that a sentence makes sense.** So the validator's own description always stays above the model's text.
- **A model explains only as well as the facts it gets.** A vague finding leads to a vague or wrong explanation.

## Documents

- [Architecture and data model](docs/ARCHITECTURE.md)
- [Validation rules and their sources](docs/RULES.md)
- [Evaluation method](docs/EVALUATION.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Decisions](DECISIONS.md)
- [How AI was used](AI_USAGE.md): Claude wrote most of this code. This file says what was generated, checked and corrected.
- [The original plan](docs/PLAN.md)

## License

[MIT](LICENSE)
