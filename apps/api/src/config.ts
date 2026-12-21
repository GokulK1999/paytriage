import { parseModels, type ModelConfig } from "@paytriage/explain";
import { z } from "zod";

const environment = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  HOST: z.string().default("127.0.0.1"),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODELS: z.string().optional(),
  /** Websites allowed to call the API, separated by commas. */
  WEB_ORIGINS: z.string().default("http://localhost:5173"),
  /** Below OpenRouter's 50 a day, to leave some for development. */
  DAILY_MODEL_CALLS: z.coerce.number().int().nonnegative().default(40),
  /** How many proxies sit in front of the API. 0 means visitors connect directly. */
  TRUSTED_PROXIES: z.coerce.number().int().nonnegative().default(0),
});

export interface Config {
  readonly port: number;
  readonly host: string;
  readonly apiKey: string | undefined;
  readonly models: readonly ModelConfig[];
  readonly webOrigins: readonly string[];
  readonly dailyModelCalls: number;
  readonly trustedProxies: number;
}

/** Fails at startup, not on the first request, if a setting is wrong. */
export function readConfig(env: NodeJS.ProcessEnv): Config {
  const values = environment.parse(env);
  return {
    port: values.PORT,
    host: values.HOST,
    apiKey: values.OPENROUTER_API_KEY || undefined,
    models: parseModels(values.OPENROUTER_MODELS),
    webOrigins: values.WEB_ORIGINS.split(",").map((origin) => origin.trim()),
    dailyModelCalls: values.DAILY_MODEL_CALLS,
    trustedProxies: values.TRUSTED_PROXIES,
  };
}
