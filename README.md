# PayTriage

PayTriage will take a failed or rejected ISO 20022 payment message (starting with pacs.008 XML), find what is wrong, explain it in plain English and suggest a fix.

**Status: in progress.** The parser and validator work from the command line. The explanation layer, evaluation, API and web app are not built yet.

## Quick start

You need Node 22.13 or later.

```
npm install
npm test
npm run triage -- samples/several-problems.xml
```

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
