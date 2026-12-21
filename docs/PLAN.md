# Plan

This is the plan from Stage 0, kept as a record. The README shows the current state.

A session is about two hours of my time spent reading, running and explaining the code. The session counts are planning guesses, not commitments.

| Stage | Result | Sessions |
|---|---|---|
| 0 | Design documents | 1 |
| 1 | Workspace, parser, labelled synthetic samples | 1 |
| 2 | Validator, with unit tests for every rule | 2 |
| 3 | Explanation layer with mocked tests | 2 |
| 4 | Generator, harness, first real results | 1, plus several days waiting on the free quota |
| 5 | Rate limits, caps, health endpoint | 1 |
| 6 | Web app | 3 |
| 7 | Docker, CI, deployment | 1 |
| 8 | README, screenshots, final checks | 1 |

## Evaluation design

See [EVALUATION.md](EVALUATION.md).

## Free-tier limits that shape the plan

Checked on 21 December 2026. Check again before Stages 4 and 7.

| Service | Limit | Effect |
|---|---|---|
| [OpenRouter free models](https://openrouter.ai/docs/api/reference/limits.md) | 20 requests a minute and 50 a day without buying credits | The evaluation must save progress and resume the next day |
| [Render free web service](https://render.com/docs/free) | Sleeps after 15 minutes idle, takes about a minute to wake, 750 hours a month | The UI needs an honest "API is waking up" state |
| [Cloudflare Pages free](https://developers.cloudflare.com/pages/platform/limits/) | 500 builds a month | Enough for this project |

Render [says](https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026) no credit card is required. That is from an April 2026 article, so confirm it at sign-up.

Free models come and go. Model names are configuration, and each evaluation result records the exact names and date.
