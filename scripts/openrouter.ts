/** What the scripts need from OpenRouter besides chat. Neither request uses any quota. */
import type { ResponseFormat } from "@paytriage/explain";

interface Listed {
  id: string;
  context_length?: number;
  supported_parameters?: string[];
  expiration_date?: string | null;
  architecture?: { output_modalities?: string[] };
}

export interface FreeModel {
  readonly id: string;
  readonly format: ResponseFormat;
  readonly context: number | undefined;
  readonly expires: string;
}

export async function listFreeModels(): Promise<FreeModel[]> {
  const response = await fetch("https://openrouter.ai/api/v1/models");
  if (!response.ok) throw new Error(`OpenRouter answered ${response.status}`);
  const { data } = (await response.json()) as { data: Listed[] };
  return data
    .filter((model) => model.id.endsWith(":free"))
    .filter((model) => model.architecture?.output_modalities?.includes("text") ?? true)
    .map((model): FreeModel => {
      const supports = new Set(model.supported_parameters);
      const format = supports.has("structured_outputs")
        ? "json_schema"
        : supports.has("response_format")
          ? "json_object"
          : "none";
      return { id: model.id, format, context: model.context_length, expires: model.expiration_date ?? "" };
    })
    .toSorted((a, b) => a.id.localeCompare(b.id));
}

interface Quota {
  used: number;
  limit: number;
  remaining: number;
}

export async function describeQuota(apiKey: string): Promise<string> {
  const response = await fetch("https://openrouter.ai/api/v1/key", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!response.ok) return `Could not read the quota: OpenRouter answered ${response.status}.`;
  const body = (await response.json()) as {
    data?: { free_model_daily_requests?: Quota };
    free_model_daily_requests?: Quota;
  };
  const quota = body.data?.free_model_daily_requests ?? body.free_model_daily_requests;
  return quota
    ? `Free calls today (UTC): ${quota.used} used, ${quota.remaining} left of ${quota.limit}.`
    : "OpenRouter did not report a daily quota for this key.";
}
