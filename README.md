# PayTriage

PayTriage will take a failed or rejected ISO 20022 payment message (starting with pacs.008 XML), find what is wrong, explain it in plain English and suggest a fix.

**Status: in progress.** The parser, validator and explanation layer work from the command line. The evaluation, API and web app are not built yet.

## Quick start

You need Node 22.13 or later.

```
npm install
npm test
npm run triage -- samples/several-problems.xml
```

This uses fixed explanations and needs no key. To use a language model:

1. Copy `.env.example` to `.env` and add a free [OpenRouter key](https://openrouter.ai/keys).
2. Run `npm run models`, pick two models, and put them in `OPENROUTER_MODELS`.
3. Run `npm run triage -- samples/several-problems.xml --explain`.

## The design rule

Deterministic code detects problems. The language model only explains findings the validator produced. A response that refers to anything else is rejected.

## Documents

- [Architecture and data model](docs/ARCHITECTURE.md)
- [Validation rules](docs/RULES.md)
- [Plan](docs/PLAN.md)
- [Decisions](DECISIONS.md)
- [How AI was used](AI_USAGE.md)

## Data

Synthetic data only. Do not paste real payment messages into this project.
