import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ModelError, PROMPT_VERSION, type ChatMessage, type ModelClient, type ModelConfig, type ModelFinding } from "@paytriage/explain";
import { collectAnswers, type Answer } from "../src/answers";
import { Caller, StopRun, type FailedCall } from "../src/caller";
import { generateDataset, modelCases } from "../src/generator/dataset";
import { collectJudgements, type Judgement } from "../src/judge";
import { JsonLines } from "../src/store";
import { summarise } from "../src/summary";
import { evaluateValidator } from "../src/validator-eval";

const A: ModelConfig = { id: "test/a:free", format: "json_schema" };
const B: ModelConfig = { id: "test/b:free", format: "json_schema" };
const JUDGE: ModelConfig = { id: "other/judge:free", format: "json_schema" };
const cases = modelCases(generateDataset()).slice(0, 3);

let folder = "";
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "paytriage-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});
const stores = () => ({
  answers: new JsonLines<Answer>(join(folder, "answers.jsonl")),
  judgements: new JsonLines<Judgement>(join(folder, "judgements.jsonl")),
});

const userContent = (messages: readonly ChatMessage[]) =>
  JSON.parse(messages.at(-1)?.content ?? "") as { findings: ModelFinding[]; answers?: { answer: string }[] };

const goodAnswer = (messages: readonly ChatMessage[]): string =>
  JSON.stringify({
    explanations: userContent(messages).findings.map((finding) => ({
      findingId: finding.id,
      explanation: "This value does not meet the rule, so the message can be rejected.",
      fix: { kind: finding.allowedFixes[0], path: finding.path, text: "Confirm the right value with the sender." },
    })),
  });
const goodVerdict = (messages: readonly ChatMessage[]): string =>
  JSON.stringify({ scores: userContent(messages).answers?.map(({ answer }) => ({ answer, faithful: 5, clear: 4, useful: 3, reason: "ok" })) });

type Reply = (model: ModelConfig, messages: readonly ChatMessage[]) => string;
function setUp(reply: Reply, maxCalls = 100) {
  const asked: string[] = [];
  const failures: FailedCall[] = [];
  const client: ModelClient = {
    complete: (model, messages) => {
      asked.push(model.id);
      return new Promise((resolve) => {
        resolve(reply(model, messages));
      });
    },
  };
  const caller = new Caller({ client, maxCalls, onFailure: (failure) => failures.push(failure), sleep: () => Promise.resolve() });
  return { caller, asked, failures };
}
const silent = () => undefined;
const byRole: Reply = (model, messages) => (model.id === JUDGE.id ? goodVerdict(messages) : goodAnswer(messages));

describe("collectAnswers", () => {
  it("asks each model about each case once, and nothing on a second run", async () => {
    const { answers } = stores();
    const first = setUp(byRole);
    await collectAnswers(cases, [A, B], first.caller, answers, silent);
    expect(first.asked).toEqual([A.id, B.id, A.id, B.id, A.id, B.id]);
    expect(answers.read().every((row) => row.outcome === "accepted")).toBe(true);

    const second = setUp(byRole);
    await collectAnswers(cases, [A, B], second.caller, answers, silent);
    expect(second.asked).toEqual([]);
  });

  it("keeps what it has when the call limit stops it, then continues", async () => {
    const { answers } = stores();
    await expect(collectAnswers(cases, [A, B], setUp(byRole, 4).caller, answers, silent)).rejects.toThrow(StopRun);
    expect(answers.read()).toHaveLength(4);
    const rest = setUp(byRole);
    await collectAnswers(cases, [A, B], rest.caller, answers, silent);
    expect(rest.asked).toHaveLength(2);
  });

  it("records a bad answer as a result instead of asking again", async () => {
    const { answers } = stores();
    const { caller, asked } = setUp((_model, messages) => goodAnswer(messages).replace(/#1/, "#99"));
    await collectAnswers(cases.slice(0, 1), [A], caller, answers, silent);
    expect(asked).toHaveLength(1);
    expect(answers.read()[0]?.problems).toEqual(expect.arrayContaining(["unknown_finding", "missing_finding"]));
  });

  it("does not record a refused call as an answer, and gives up on a model that keeps refusing", async () => {
    const { answers } = stores();
    const { caller, asked, failures } = setUp((model, messages) => {
      if (model.id === A.id) throw new ModelError("provider_busy");
      return goodAnswer(messages);
    });
    const more = modelCases(generateDataset()).slice(0, 5);
    await collectAnswers(more, [A, B], caller, answers, silent);
    expect(answers.read().map((row) => row.model)).toEqual(Array(5).fill(B.id));
    expect(asked.filter((id) => id === A.id)).toHaveLength(6); // Two tries for each of three cases.
    expect(failures).toHaveLength(6);
  });

  it("stops at once when our own quota is used up", async () => {
    const { caller, asked } = setUp(() => {
      throw new ModelError("account_limit");
    });
    await expect(collectAnswers(cases, [A, B], caller, stores().answers, silent)).rejects.toThrow("midnight UTC");
    expect(asked).toHaveLength(1);
  });
});

describe("collectJudgements", () => {
  it("grades both models and the fixed text together, without naming them", async () => {
    const { answers, judgements } = stores();
    const prompts: string[] = [];
    const { caller } = setUp((model, messages) => {
      if (model.id === JUDGE.id) prompts.push(JSON.stringify(messages));
      return byRole(model, messages);
    });
    await collectAnswers(cases, [A, B], caller, answers, silent);
    await collectJudgements(cases, [A, B], JUDGE, answers.read(), caller, judgements, silent);
    expect(judgements.read()).toHaveLength(3);
    for (const row of judgements.read()) {
      expect(row.scores?.map((entry) => entry.source).toSorted()).toEqual(["template", A.id, B.id]);
    }
    for (const prompt of prompts) expect(prompt).not.toMatch(/test\/|template/);
  });

  it("waits until every model has answered a case", async () => {
    const { answers, judgements } = stores();
    const { caller, asked } = setUp(byRole);
    await collectAnswers(cases, [A], caller, answers, silent);
    await collectJudgements(cases, [A, B], JUDGE, answers.read(), caller, judgements, silent);
    expect(asked).not.toContain(JUDGE.id);
  });

  it("stores an unusable grade as null", async () => {
    const { answers, judgements } = stores();
    const { caller } = setUp((model, messages) => (model.id === JUDGE.id ? '{"scores":[]}' : goodAnswer(messages)));
    await collectAnswers(cases, [A, B], caller, answers, silent);
    await collectJudgements(cases, [A, B], JUDGE, answers.read(), caller, judgements, silent);
    expect(judgements.read().map((row) => row.scores)).toEqual([null, null, null]);
  });

  it("refuses to let a model grade itself", async () => {
    const { answers, judgements } = stores();
    await expect(collectJudgements(cases, [A, B], A, answers.read(), setUp(byRole).caller, judgements, silent)).rejects.toThrow("judge");
  });
});

describe("summarise", () => {
  it("reports only what was measured", async () => {
    const { answers, judgements } = stores();
    const { caller, failures } = setUp((model, messages) => (model.id === B.id ? "not json" : byRole(model, messages)));
    await collectAnswers(cases.slice(0, 2), [A, B], caller, answers, silent);
    await collectJudgements(cases, [A, B], JUDGE, answers.read(), caller, judgements, silent);
    const input = {
      generatedAt: "2026-01-01T00:00:00Z", seed: 1, promptVersion: PROMPT_VERSION, caseIds: cases.map((item) => item.id),
      modelIds: [A.id, B.id], judgeId: JUDGE.id, validator: evaluateValidator([]),
      answers: answers.read(), judgements: judgements.read(), failures,
    };
    const summary = summarise(input);
    expect(summary.complete).toBe(false);
    expect(summary.models).toMatchObject([
      { model: A.id, answered: 2, planned: 3, readable: 2, accepted: 2 },
      { model: B.id, answered: 2, planned: 3, readable: 0, accepted: 0 },
    ]);
    // B gave nothing readable, so it has no grades. That is null, not zero.
    expect(summary.judge?.rows).toMatchObject([
      { source: A.id, graded: 2, faithful: 5, clear: 4, useful: 3 },
      { source: B.id, graded: 0, faithful: null },
      { source: "template", graded: 2 },
    ]);
    expect(summarise({ ...input, promptVersion: "v0" }).models[0]).toMatchObject({ answered: 0, medianSeconds: null });
  });
});
