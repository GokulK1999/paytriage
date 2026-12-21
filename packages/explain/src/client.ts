import { z } from "zod";
import type { ChatMessage } from "./prompt";
import { RESPONSE_JSON_SCHEMA } from "./schema";

export type ResponseFormat = "json_schema" | "json_object" | "none";

export interface ModelConfig {
  readonly id: string;
  /** What the model's endpoint supports. Check with: npm run models */
  readonly format: ResponseFormat;
}

export type FailureKind =
  | "timeout"
  | "network"
  | "provider_busy" // The provider behind this model is limiting requests. Another model may work.
  | "account_limit" // Our own OpenRouter quota is used up. Every free model shares it.
  | "server"
  | "account" // Key, credit or permission problem. Another model will not help.
  | "request" // This model or endpoint cannot serve the request.
  | "empty";

export class ModelError extends Error {
  constructor(
    readonly kind: FailureKind,
    readonly retryAfterMs?: number,
  ) {
    super(kind);
  }
}

/** Kept small so that tests can replace it. */
export interface ModelClient {
  complete(model: ModelConfig, messages: readonly ChatMessage[], signal: AbortSignal): Promise<string>;
}

const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullish() }) })).optional(),
  error: z.object({ code: z.union([z.number(), z.string()]).nullish() }).optional(),
});

export interface OpenRouterOptions {
  readonly apiKey: string;
  readonly fetch?: typeof fetch;
  readonly baseUrl?: string;
  /** Includes hidden reasoning. If it is too low, a reasoning model returns no answer at all. */
  readonly maxTokens?: number;
}

export class OpenRouterClient implements ModelClient {
  readonly #options: OpenRouterOptions;

  constructor(options: OpenRouterOptions) {
    this.#options = options;
  }

  async complete(
    model: ModelConfig,
    messages: readonly ChatMessage[],
    signal: AbortSignal,
  ): Promise<string> {
    const { apiKey, baseUrl = "https://openrouter.ai/api/v1", maxTokens = 8000 } = this.#options;
    let response: Response;
    let body: unknown;
    try {
      response = await (this.#options.fetch ?? fetch)(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: model.id,
          messages,
          temperature: 0,
          max_tokens: maxTokens,
          ...formatOptions(model.format),
        }),
        signal,
      });
      body = await response.json().catch(() => {
        if (signal.aborted) throw new ModelError("timeout");
        return undefined;
      });
    } catch (error) {
      if (error instanceof ModelError) throw error;
      throw new ModelError(signal.aborted ? "timeout" : "network");
    }

    if (!response.ok) throw fromStatus(response.status, response.headers);
    const parsed = completionSchema.safeParse(body);
    if (!parsed.success) throw new ModelError("empty");
    // OpenRouter can return status 200 with an error from the provider inside.
    if (parsed.data.error) throw fromStatus(Number(parsed.data.error.code) || 500, response.headers);
    const content = parsed.data.choices?.[0]?.message.content;
    if (!content?.trim()) throw new ModelError("empty");
    return content;
  }
}

function formatOptions(format: ResponseFormat): object {
  switch (format) {
    case "json_schema":
      return {
        response_format: {
          type: "json_schema",
          json_schema: { name: "explanations", strict: true, schema: RESPONSE_JSON_SCHEMA },
        },
        provider: { require_parameters: true },
      };
    case "json_object":
      return { response_format: { type: "json_object" }, provider: { require_parameters: true } };
    case "none":
      return {};
  }
}

function fromStatus(status: number, headers: Headers): ModelError {
  if (status === 429) {
    // OpenRouter sends this header only for its own limits, not for a provider's.
    const kind = headers.get("x-ratelimit-remaining") === "0" ? "account_limit" : "provider_busy";
    return new ModelError(kind, retryAfter(headers.get("retry-after")));
  }
  if (status === 401 || status === 402 || status === 403) return new ModelError("account");
  if (status === 408) return new ModelError("timeout");
  if (status >= 500) return new ModelError("server");
  return new ModelError("request");
}

/** Handles the form in seconds. A date is ignored, and normal backoff is used instead. */
function retryAfter(value: string | null): number | undefined {
  return value !== null && /^\d+$/.test(value) ? Number(value) * 1000 : undefined;
}
