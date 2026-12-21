# PayTriage

PayTriage will take a failed or rejected ISO 20022 payment message (starting with pacs.008 XML), find what is wrong, explain it in plain English and suggest a fix.

**Status: in progress.** The parser, validator, explanation layer and evaluation work from the command line, and the API runs locally. The model evaluation has not been completed, and there is no web app yet.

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

To run the API on your machine, use `npm run dev:api` and open http://localhost:3001/api/health.

## The design rule

Deterministic code detects problems. The language model only explains findings the validator produced. A response that refers to anything else is rejected.

## Documents

- [Architecture and data model](docs/ARCHITECTURE.md)
- [Validation rules](docs/RULES.md)
- [Evaluation method](docs/EVALUATION.md)
- [Plan](docs/PLAN.md)
- [Decisions](DECISIONS.md)
- [How AI was used](AI_USAGE.md)

## Data

Synthetic data only. Do not paste real payment messages into this project.
