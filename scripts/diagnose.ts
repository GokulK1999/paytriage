/**
 * Finds which part of our request a model refuses. Starts from a minimal request and adds one
 * thing at a time. Uses one free call per line. Run: npm run diagnose -- <model id ending in :free>
 */
import { existsSync } from "node:fs";
import { validate } from "@paytriage/core";
import { RESPONSE_JSON_SCHEMA, buildPrompt, toModelFinding } from "@paytriage/explain";
import { SAMPLES } from "@paytriage/fixtures";

if (existsSync(".env")) process.loadEnvFile(".env");
const apiKey = process.env["OPENROUTER_API_KEY"];
const model = process.argv[2];
if (!apiKey || !model?.endsWith(":free")) {
  console.error("Usage: npm run diagnose -- <model id ending in :free>   (needs OPENROUTER_API_KEY in .env)");
  process.exit(2);
}

const sample = SAMPLES.find(({ id }) => id === "several-problems");
const prompt = buildPrompt(validate(sample?.xml ?? "").map(toModelFinding));
const schema = {
  response_format: {
    type: "json_schema",
    json_schema: { name: "explanations", strict: true, schema: RESPONSE_JSON_SCHEMA },
  },
};
const minimal = { messages: [{ role: "user", content: "Say hello" }], max_tokens: 200 };

const variants: [string, object][] = [
  ["minimal request", minimal],
  ["minimal + 8000 max tokens", { ...minimal, max_tokens: 8000 }],
  ["real prompt, no format", { messages: prompt, max_tokens: 8000, temperature: 0 }],
  ["real prompt + JSON schema", { messages: prompt, max_tokens: 8000, temperature: 0, ...schema }],
  [
    "real prompt + JSON schema + require_parameters",
    { messages: prompt, max_tokens: 8000, temperature: 0, ...schema, provider: { require_parameters: true } },
  ],
  ["minimal request again", minimal],
];

interface Reply {
  provider?: string;
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
  error?: {
    code?: number | string;
    message?: string;
    metadata?: { error_type?: string; provider_name?: string; provider_code?: unknown; raw?: unknown };
  };
}

for (const [name, body] of variants) {
  const started = Date.now();
  let line: string;
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, ...body }),
      signal: AbortSignal.timeout(90_000),
    });
    const reply = (await response.json().catch(() => ({}))) as Reply;
    if (reply.error) {
      const { message, metadata } = reply.error;
      const headers = ["retry-after", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset"]
        .filter((header) => response.headers.has(header))
        .map((header) => `${header}=${response.headers.get(header)}`);
      // Only named fields are printed, because the full error can include an account ID.
      const details = [metadata?.error_type, metadata?.provider_name, metadata?.provider_code, metadata?.raw]
        .filter((detail) => detail !== undefined && detail !== null)
        .map((detail) => String(typeof detail === "object" ? JSON.stringify(detail) : detail).slice(0, 300));
      line = [`REFUSED ${response.status}: ${message}`, ...details, ...headers].join("\n    ");
    } else {
      const choice = reply.choices?.[0];
      const length = choice?.message?.content?.length ?? 0;
      line = `ok ${response.status}, provider ${reply.provider}, finish ${choice?.finish_reason}, ${length} characters`;
    }
  } catch (error) {
    line = `no answer: ${error instanceof Error ? error.name : "unknown error"}`;
  }
  console.log(`${name} (${((Date.now() - started) / 1000).toFixed(1)}s)\n    ${line}`);
  // Spread the calls out so that this test does not cause the limit it is looking for.
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
