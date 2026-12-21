import { describe, expect, it, vi } from "vitest";
import { ModelError, OpenRouterClient, parseModels, type ModelConfig } from "@paytriage/explain";

const KEY = "test-key-not-real";
const model: ModelConfig = { id: "test/a:free", format: "json_schema" };
const reply = (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), init);

async function call(respond: typeof fetch, config = model, signal = new AbortController().signal) {
  return new OpenRouterClient({ apiKey: KEY, fetch: respond }).complete(config, [{ role: "user", content: "x" }], signal);
}
async function failure(respond: () => Promise<Response>, signal?: AbortSignal): Promise<ModelError> {
  const error: unknown = await call(respond, model, signal).catch((caught: unknown) => caught);
  if (!(error instanceof ModelError)) throw new Error("Expected a ModelError");
  return error;
}

describe("OpenRouterClient", () => {
  it("returns the text and asks for the response format the model supports", async () => {
    const respond = vi.fn<typeof fetch>(() => Promise.resolve(reply({ choices: [{ message: { content: "{}" } }] })));
    expect(await call(respond)).toBe("{}");
    expect(await call(respond, { id: "test/b:free", format: "none" })).toBe("{}");
    const bodies = respond.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
    expect(bodies[0]).toMatchObject({ model: "test/a:free", response_format: { type: "json_schema" } });
    expect(bodies[1]).not.toHaveProperty("response_format");
  });

  it.each([
    [400, "request"], [401, "account"], [402, "account"], [403, "account"],
    [404, "request"], [408, "timeout"], [429, "provider_busy"], [500, "server"], [503, "server"],
  ])("turns status %i into %s", async (status, kind) => {
    expect((await failure(() => Promise.resolve(reply({}, { status })))).kind).toBe(kind);
  });

  it("separates our own quota from a busy provider", async () => {
    const headers = { "x-ratelimit-limit": "50", "x-ratelimit-remaining": "0" };
    expect((await failure(() => Promise.resolve(reply({}, { status: 429, headers })))).kind).toBe("account_limit");
  });

  it("reads Retry-After in seconds", async () => {
    const limited = (value: string) => () =>
      Promise.resolve(reply({}, { status: 429, headers: { "retry-after": value } }));
    expect((await failure(limited("7"))).retryAfterMs).toBe(7000);
    expect((await failure(limited("Wed, 21 Oct 2026 07:28:00 GMT"))).retryAfterMs).toBeUndefined();
  });

  it("notices an error inside a successful response", async () => {
    expect((await failure(() => Promise.resolve(reply({ error: { code: 429 } })))).kind).toBe("provider_busy");
  });

  it.each([{}, { choices: [] }, { choices: [{ message: { content: null } }] }, "text"])(
    "treats %j as empty",
    async (body) => {
      expect((await failure(() => Promise.resolve(reply(body)))).kind).toBe("empty");
    },
  );

  it("separates a timeout from a network failure", async () => {
    const broken = () => Promise.reject(new TypeError("fetch failed"));
    expect((await failure(broken)).kind).toBe("network");
    expect((await failure(broken, AbortSignal.abort())).kind).toBe("timeout");
  });

  it("never puts the key in an error", async () => {
    const error = await failure(() => Promise.reject(new Error(`bad header ${KEY}`)));
    expect(`${error.message}${error.stack}`).not.toContain(KEY);
  });
});

describe("parseModels", () => {
  it("reads models and formats", () => {
    expect(parseModels(" a/b:free=json_schema , c/d:free ")).toEqual([
      { id: "a/b:free", format: "json_schema" },
      { id: "c/d:free", format: "none" },
    ]);
    expect(parseModels(undefined)).toEqual([]);
  });
  it("refuses paid models and unknown formats", () => {
    expect(() => parseModels("a/b")).toThrow(":free");
    expect(() => parseModels("a/b:free=xml")).toThrow("format");
  });
});
