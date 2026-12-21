# Evaluation

This page describes the method. The numbers are in `eval/results/summary.json`, which `npm run eval:report` writes from saved results. Reported percentages and averages are cut off, never rounded up.

## The messages

`npm run eval:data` writes 100 synthetic messages from a fixed seed. The same seed always gives the same messages.

| Kind | Messages | Purpose |
|---|---|---|
| Ordinary valid messages | 8 | False alarms |
| Valid messages close to a limit | 12 | False alarms from careless rules |
| One defect | 60 | Every rule at least once, except the two size limits (PARSE-003 and PARSE-004), which have unit tests |
| Several defects | 12 | Defects that could hide each other |
| Defects that no rule covers | 8 | Known gaps |

The labels are written from the defect that was planted. The generator is not allowed to import the validator, and a lint rule enforces that.

## The validator

A report is right only if both the rule and the exact element match the label.

- **Precision:** of everything reported, how much was right?
- **Recall:** of everything that was wrong, how much was found?

**What these numbers do not show.** The same author wrote the rules and the defects, so a high score is expected. It shows that the rules do what they were meant to do. It does not show how they would perform on real rejected payments, which we do not have. Recall over all messages also depends on how many known gaps we chose to include. Most rules have between 1 and 5 examples, so a score for a single rule means little.

## The models

Each model explains the same 30 messages: 20 with one defect and 10 with several. Each gets one try with no correction, so the result shows the model and not our retries. We count:

- answers that are valid JSON in the required form;
- answers that pass every grounding check;
- each kind of problem;
- calls that were refused or failed, which are not counted as answers.

A grounding check proves that IDs, elements, codes and numbers came from the findings. It cannot prove that ordinary sentences are true.

Reading the saved answers showed this in practice. For case-081, `liquid/lfm-3-1.7b:free` asked for an IBAN with a "three-letter country code". The right length is two letters. The checks look at numbers written as digits, so this answer passed.

## The judge

A third model grades each answer from 1 to 5 on three questions: is it faithful to the findings, is it clear, and is the fix useful? It also grades our fixed text, which shows whether a model improves on no model at all. The answers are shuffled and have no names.

**This is weaker evidence than the checks above.** A model can share the mistakes of the models it grades, prefer longer or familiar writing, and give a different grade on another day. There are only 30 messages, and no person has checked the grades. Small differences between averages mean nothing.

## Running it

| Command | Network | Free calls |
|---|---|---|
| `npm run eval` | no | 0 |
| `npm run eval:models` | yes | 60 in total, plus any that fail |
| `npm run eval:judge` | yes | 30 in total, plus any that fail |
| `npm run eval:report` | no | 0 |

OpenRouter allows 50 free calls a day, so a full run takes two days or more. Every result is saved as it arrives, and the same command continues where it stopped.
