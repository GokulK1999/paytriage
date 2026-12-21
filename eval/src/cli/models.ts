/** Asks the models to explain 30 cases. Continues where it stopped. Run: npm run eval:models -- --max-calls 40 */
import { mkdirSync } from "node:fs";
import { collectAnswers } from "../answers";
import { modelCases } from "../generator/dataset";
import { RESULTS, answerStore, fail, readDataset, readSettings, withCaller } from "./shared";

const { models } = readSettings();
if (models.length < 2) fail("Set EVAL_MODELS in .env to two models. See .env.example.");
mkdirSync(RESULTS, { recursive: true });
await withCaller((caller) => collectAnswers(modelCases(readDataset()), models, caller, answerStore, console.log));
