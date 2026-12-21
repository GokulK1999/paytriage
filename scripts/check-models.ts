/**
 * Sends one real explanation request to each free model that supports JSON output, and shows
 * which ones answer right now. Uses one call per model. Run: npm run models:check
 * To check chosen models only: npm run models:check -- <id ending in :free> <another id>
 */
import { existsSync } from "node:fs";
import { validate } from "@paytriage/core";
import { ModelError, OpenRouterClient, buildPrompt, checkAnswer, toModelFinding } from "@paytriage/explain";
import { SAMPLES } from "@paytriage/fixtures";
import { describeQuota, listFreeModels } from "./openrouter";

if (existsSync(".env")) process.loadEnvFile(".env");
const apiKey = process.env["OPENROUTER_API_KEY"];
if (!apiKey) {
  console.error("Set OPENROUTER_API_KEY in .env first.");
  process.exit(2);
}

const chosen = new Set(process.argv.slice(2));
const free = await listFreeModels();
const unknown = [...chosen].filter((id) => !free.some((model) => model.id === id));
if (unknown.length > 0) {
  console.error(`Not in OpenRouter's list of free models: ${unknown.join(", ")}`);
  process.exit(2);
}
// IDs that start with "~" are second names for a model that is already in the list.
const models = free.filter(({ id, format }) =>
  chosen.size > 0 ? chosen.has(id) : format !== "none" && !id.startsWith("~"),
);

const sample = SAMPLES.find(({ id }) => id === "several-problems");
const findings = validate(sample?.xml ?? "").map(toModelFinding);
const client = new OpenRouterClient({ apiKey });

console.log(await describeQuota(apiKey));
console.log(`Checking ${models.length} models, one call each.\n`);
const rows: { setting: string; result: string; seconds: number }[] = [];
for (const model of models) {
  const started = Date.now();
  let result: string;
  try {
    const text = await client.complete(model, buildPrompt(findings), AbortSignal.timeout(90_000));
    result = checkAnswer(findings, text).outcome;
  } catch (error) {
    if (!(error instanceof ModelError)) throw error;
    result = error.kind;
  }
  rows.push({ setting: `${model.id}=${model.format}`, result, seconds: Math.floor((Date.now() - started) / 1000) });
  console.log(`${model.id}  ${result}`);
  if (result === "account_limit" || result === "account") break; // Every other model would fail too.
  await new Promise((resolve) => setTimeout(resolve, 4_000));
}
console.log();
console.table(rows);
console.log(await describeQuota(apiKey));
