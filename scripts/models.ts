/** Lists OpenRouter's free text models, what they support, and your quota for today. Uses no quota. Run: npm run models */
import { existsSync } from "node:fs";

interface Quota {
  used: number;
  limit: number;
  remaining: number;
}

interface Listed {
  id: string;
  context_length?: number;
  supported_parameters?: string[];
  expiration_date?: string | null;
  architecture?: { output_modalities?: string[] };
}

const response = await fetch("https://openrouter.ai/api/v1/models");
if (!response.ok) throw new Error(`OpenRouter answered ${response.status}`);
const { data } = (await response.json()) as { data: Listed[] };

const rows = data
  .filter((model) => model.id.endsWith(":free"))
  .filter((model) => model.architecture?.output_modalities?.includes("text") ?? true)
  .map((model) => {
    const supports = new Set(model.supported_parameters);
    const format = supports.has("structured_outputs")
      ? "json_schema"
      : supports.has("response_format")
        ? "json_object"
        : "none";
    return { setting: `${model.id}=${format}`, context: model.context_length, expires: model.expiration_date ?? "" };
  })
  .toSorted((a, b) => a.setting.localeCompare(b.setting));
console.table(rows);

if (existsSync(".env")) process.loadEnvFile(".env");
const apiKey = process.env["OPENROUTER_API_KEY"];
if (apiKey) {
  const key = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${apiKey}` } });
  if (key.ok) {
    const body = (await key.json()) as {
      data?: { free_model_daily_requests?: Quota };
      free_model_daily_requests?: Quota;
    };
    const quota = body.data?.free_model_daily_requests ?? body.free_model_daily_requests;
    console.log(
      quota
        ? `Free calls today (UTC): ${quota.used} used, ${quota.remaining} left of ${quota.limit}.`
        : "OpenRouter did not report a daily quota for this key.",
    );
  } else {
    console.log(`Could not read the quota: OpenRouter answered ${key.status}.`);
  }
}
