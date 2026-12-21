import { createHash } from "node:crypto";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { DEFAULT_LIMITS, RULES, validate, type Finding } from "@paytriage/core";
import {
  PROMPT_VERSION,
  explain,
  templateFor,
  toModelFinding,
  type Explanation,
  type ModelClient,
  type ModelConfig,
} from "@paytriage/explain";
import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";
import { RecentCache } from "./cache";
import type { DailyBudget } from "./daily-budget";

export interface AppOptions {
  /** Leave out to run without a model. Explanations then use the fixed text. */
  readonly client?: ModelClient | undefined;
  readonly models: readonly ModelConfig[];
  readonly budget: DailyBudget;
  readonly webOrigins: readonly string[];
  readonly trustedProxies?: number;
  readonly explainPerMinute?: number;
  readonly logger?: boolean;
}

const triageBody = z.strictObject({
  xml: z.string().min(1),
  seenMessageIds: z.array(z.string().max(100)).max(500).default([]),
});

/** JSON escaping can make the XML longer, so this is larger than the XML limit itself. */
const BODY_LIMIT = DEFAULT_LIMITS.maxBytes * 2 + 64 * 1024;

/**
 * Of the first 43 answers in our evaluation, 42 arrived within 35 seconds and one took 72.
 * Waiting longer for a rare slow answer is worse for the user than trying the next model.
 */
const MODEL_TIMEOUT_MS = 45_000;

/** Builds the server without opening a port, so tests can call it directly. */
export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
  // Logs show the method, path and status. They never contain a message or a visitor's address.
  const app = Fastify({
    logger: options.logger ? { serializers: { req: ({ method, url }) => ({ method, url }) } } : false,
    bodyLimit: BODY_LIMIT,
    // Hop 0 is whoever connected to us. Trusting more hops than exist lets visitors fake their address.
    trustProxy: (_address, hop) => hop < (options.trustedProxies ?? 0),
  });
  const cache = new RecentCache<readonly Explanation[]>(200);

  // Shows how many proxies the host really uses, which is the right value for TRUSTED_PROXIES.
  // Only the number is logged, never the addresses.
  app.addHook("onRequest", async (request) => {
    const forwarded = String(request.headers["x-forwarded-for"] ?? "");
    request.log.info({ forwardedAddresses: forwarded ? forwarded.split(",").length : 0 }, "proxies");
  });

  await app.register(cors, { origin: [...options.webOrigins], methods: ["GET", "POST"] });
  await app.register(rateLimit, { max: 60, timeWindow: "1 minute" });

  app.setErrorHandler((error: { statusCode?: number }, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500) request.log.error(error);
    return reply.status(status).send({ error: errorFor(status) });
  });
  app.setNotFoundHandler((_request, reply) => reply.status(404).send({ error: errorFor(404) }));

  app.get("/api/health", () => ({
    status: "ok",
    rules: RULES.length,
    modelCallsLeftToday: options.client && options.models.length > 0 ? options.budget.remaining : 0,
  }));

  app.post("/api/triage", (request, reply) => {
    const body = triageBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ error: errorFor(400) });
    return { findings: validate(body.data.xml, body.data) };
  });

  /**
   * Takes the message, not the findings. If it accepted findings, anyone could send
   * their own text to the model through it.
   */
  app.post(
    "/api/explain",
    { config: { rateLimit: { max: options.explainPerMinute ?? 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = triageBody.safeParse(request.body);
      if (!body.success) return reply.status(400).send({ error: errorFor(400) });
      const findings = validate(body.data.xml, body.data);
      return { findings, explanations: await explanationsFor(findings) };
    },
  );

  async function explanationsFor(findings: Finding[]): Promise<readonly Explanation[]> {
    const { client, models, budget } = options;
    if (!client || models.length === 0) return findings.map(templateFor);

    // The key holds only what the model would see, so two messages with the same kinds of
    // problem share an answer. Paths are put back below, because they can differ.
    const key = createHash("sha256")
      .update(JSON.stringify([PROMPT_VERSION, findings.map(toModelFinding)]))
      .digest("hex");
    const cached = cache.get(key);
    if (cached) {
      return cached.map((item, index) => ({
        ...item,
        fix: { ...item.fix, path: findings[index]?.path ?? item.fix.path },
      }));
    }

    const { explanations } = await explain(findings, {
      client,
      models,
      allowCall: () => budget.take(),
      timeoutMs: MODEL_TIMEOUT_MS,
      deadlineMs: 120_000,
    });
    // Do not keep the fixed text, or a short outage would last as long as the cache.
    if (explanations.some((item) => item.source !== "template")) cache.set(key, explanations);
    return explanations;
  }

  return app;
}

function errorFor(status: number): { code: string; message: string } {
  switch (status) {
    case 400:
      return { code: "bad_request", message: "Send JSON with an xml field that is not empty." };
    case 404:
      return { code: "not_found", message: "There is nothing at this address." };
    case 413:
      return { code: "too_large", message: "The message is too large." };
    case 415:
      return { code: "wrong_type", message: "Send the request as application/json." };
    case 429:
      return { code: "too_many_requests", message: "Too many requests. Wait a minute and try again." };
    default:
      return status >= 500
        ? { code: "server_error", message: "Something went wrong on the server." }
        : { code: "bad_request", message: "The request could not be read." };
  }
}
