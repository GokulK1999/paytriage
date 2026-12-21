import type { ModelConfig, ResponseFormat } from "./client";

const FORMATS: readonly string[] = ["json_schema", "json_object", "none"] satisfies ResponseFormat[];

/**
 * Reads a list such as "vendor/model-a:free=json_schema,vendor/model-b:free=json_object".
 * Refuses any model without the ":free" suffix, so a typing mistake cannot cost money.
 */
export function parseModels(value: string | undefined): ModelConfig[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map((entry) => {
      const [id = "", format = "none"] = entry.split("=");
      if (!id.endsWith(":free")) throw new Error(`OPENROUTER_MODELS: "${id}" does not end in ":free".`);
      if (!FORMATS.includes(format)) throw new Error(`OPENROUTER_MODELS: unknown format "${format}".`);
      return { id, format: format as ResponseFormat };
    });
}
