/** Has a third model grade the answers. Run after eval:models. Run: npm run eval:judge -- --max-calls 40 */
import { modelCases } from "../generator/dataset";
import { collectJudgements } from "../judge";
import { answerStore, fail, judgementStore, readDataset, readSettings, withCaller } from "./shared";

const { models, judge } = readSettings();
if (models.length < 2 || !judge) fail("Set EVAL_MODELS and JUDGE_MODEL in .env. See .env.example.");
if (models.some((model) => model.id === judge.id)) fail("JUDGE_MODEL must not be one of EVAL_MODELS.");
await withCaller((caller) =>
  collectJudgements(modelCases(readDataset()), models, judge, answerStore.read(), caller, judgementStore, console.log),
);
