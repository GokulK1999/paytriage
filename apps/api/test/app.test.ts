import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, validate } from "@paytriage/core";
import { ModelError, type ModelClient } from "@paytriage/explain";
import { buildMessage } from "@paytriage/fixtures";
import type { FastifyInstance } from "fastify";
import { buildApp, type AppOptions } from "../src/app";
import { DailyBudget } from "../src/daily-budget";

const MODEL = { id: "test/a:free", format: "json_schema" } as const;
const ORIGIN = "http://localhost:5173";
const broken = buildMessage({ transactions: [{ creditorBic: "BAD" }] });

/** Answers correctly for one BIC finding and counts its calls. */
function fakeModel() {
  const state = { calls: 0 };
  const client: ModelClient = {
    complete: (_model, messages) => {
      state.calls += 1;
      const { findings } = JSON.parse(messages.at(-1)?.content ?? "") as {
        findings: { id: string; path: string }[];
      };
      return Promise.resolve(
        JSON.stringify({
          explanations: findings.map(({ id, path }) => ({
            findingId: id,
            explanation: "The bank identifier does not have the required form.",
            fix: { kind: "confirm_with_sender", path, text: "Confirm the identifier with the sender." },
          })),
        }),
      );
    },
  };
  return { client, state };
}

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
});
async function start(options: Partial<AppOptions> = {}) {
  app = await buildApp({ models: [MODEL], budget: new DailyBudget(10), webOrigins: [ORIGIN], ...options });
  const server = app;
  return (url: string, payload?: object | string, headers: Record<string, string> = {}) =>
    server.inject({ method: payload === undefined ? "GET" : "POST", url, headers, ...(payload === undefined ? {} : { payload }) });
}
const sources = (response: { json: () => unknown }) =>
  (response.json() as { explanations: { source: string }[] }).explanations.map((item) => item.source);

describe("GET /api/health", () => {
  it("reports how many model calls are left", async () => {
    const send = await start({ client: fakeModel().client });
    await send("/api/explain", { xml: broken });
    expect((await send("/api/health")).json()).toEqual({ status: "ok", rules: 38, modelCallsLeftToday: 9 });
  });
  it("reports none when no model is set up", async () => {
    const send = await start();
    expect((await send("/api/health")).json()).toMatchObject({ status: "ok", modelCallsLeftToday: 0 });
  });
});

describe("POST /api/triage", () => {
  it("returns the validator's findings", async () => {
    const send = await start();
    const response = await send("/api/triage", { xml: broken });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ findings: validate(broken) });
  });
  it("uses the message history", async () => {
    const send = await start();
    const response = await send("/api/triage", { xml: buildMessage(), seenMessageIds: ["MSG-0001"] });
    expect(response.json()).toMatchObject({ findings: [{ ruleId: "DUP-001" }] });
  });
  it.each([
    ["no xml", {}], ["empty xml", { xml: "" }], ["xml that is not text", { xml: 5 }],
    ["an unknown field", { xml: "<a/>", findings: [] }],
  ])("refuses %s", async (_name, payload) => {
    const send = await start();
    const response = await send("/api/triage", payload);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "bad_request" } });
  });
  it("refuses broken JSON without echoing it", async () => {
    const send = await start();
    const response = await send("/api/triage", '{"xml": SECRET', { "content-type": "application/json" });
    expect(response.statusCode).toBe(400);
    expect(response.body).not.toContain("SECRET");
  });
  it("reports a large message as a finding, and refuses a huge one", async () => {
    const send = await start();
    const large = await send("/api/triage", { xml: "x".repeat(DEFAULT_LIMITS.maxBytes + 1) });
    expect(large.json()).toMatchObject({ findings: [{ ruleId: "PARSE-003" }] });
    expect((await send("/api/triage", { xml: "x".repeat(DEFAULT_LIMITS.maxBytes * 3) })).statusCode).toBe(413);
  });
});

describe("POST /api/explain", () => {
  it("explains findings with the model", async () => {
    const send = await start({ client: fakeModel().client });
    const response = await send("/api/explain", { xml: broken });
    expect(response.json()).toMatchObject({ findings: validate(broken) });
    expect(sources(response)).toEqual([MODEL.id]);
  });
  it("does not call the model for a valid message", async () => {
    const { client, state } = fakeModel();
    const send = await start({ client });
    expect((await send("/api/explain", { xml: buildMessage() })).json()).toEqual({ findings: [], explanations: [] });
    expect(state.calls).toBe(0);
  });
  it("answers the same kind of problem from the cache", async () => {
    const { client, state } = fakeModel();
    const send = await start({ client });
    await send("/api/explain", { xml: broken });
    const other = buildMessage({ messageId: "OTHER", transactions: [{ creditorBic: "ABC" }] });
    expect(sources(await send("/api/explain", { xml: other }))).toEqual([MODEL.id]);
    expect(state.calls).toBe(1);
  });
  it("does not cache the fixed text after a failure", async () => {
    const { client, state } = fakeModel();
    let failing = true;
    const flaky: ModelClient = {
      complete: (...input) =>
        failing ? Promise.reject(new ModelError("request")) : client.complete(...input),
    };
    const send = await start({ client: flaky });
    expect(sources(await send("/api/explain", { xml: broken }))).toEqual(["template"]);
    failing = false;
    expect(sources(await send("/api/explain", { xml: broken }))).toEqual([MODEL.id]);
    expect(state.calls).toBe(1);
  });
  it("uses the fixed text when the daily calls are used up", async () => {
    const { client, state } = fakeModel();
    const send = await start({ client, budget: new DailyBudget(0) });
    expect(sources(await send("/api/explain", { xml: broken }))).toEqual(["template"]);
    expect(state.calls).toBe(0);
  });
  it("limits requests from one address, but leaves triage available", async () => {
    const send = await start({ explainPerMinute: 2 });
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await send("/api/explain", { xml: broken })).statusCode);
    expect(statuses).toEqual([200, 200, 429]);
    expect((await send("/api/triage", { xml: broken })).statusCode).toBe(200);
  });
});

describe("rate limiting behind a proxy", () => {
  const forwarded = async (trustedProxies: number) => {
    const send = await start({ explainPerMinute: 1, trustedProxies });
    const from = (address: string) => send("/api/explain", { xml: broken }, { "x-forwarded-for": address });
    return [(await from("203.0.113.1")).statusCode, (await from("203.0.113.2")).statusCode];
  };
  it("counts each visitor separately when the proxy is trusted", async () => {
    expect(await forwarded(1)).toEqual([200, 200]);
  });
  it("ignores a forwarded address when no proxy is trusted", async () => {
    expect(await forwarded(0)).toEqual([200, 429]);
  });
});

describe("access from browsers", () => {
  it("allows the web app and no other site", async () => {
    const send = await start();
    const allowed = async (origin: string) =>
      (await send("/api/health", undefined, { origin })).headers["access-control-allow-origin"];
    expect(await allowed(ORIGIN)).toBe(ORIGIN);
    expect(await allowed("https://evil.example")).toBeUndefined();
  });
});

describe("DailyBudget", () => {
  it("starts again at midnight UTC", () => {
    let now = new Date("2026-01-01T23:59:59Z");
    const budget = new DailyBudget(1, () => now);
    expect([budget.take(), budget.take()]).toEqual([true, false]);
    now = new Date("2026-01-02T00:00:00Z");
    expect(budget.take()).toBe(true);
  });
});
