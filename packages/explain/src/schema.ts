import { z } from "zod";

export const FIX_KINDS = [
  "correct_value",
  "add_element",
  "remove_element",
  "restructure",
  "confirm_with_sender",
] as const;

export const responseSchema = z.strictObject({
  explanations: z.array(
    z.strictObject({
      findingId: z.string(),
      explanation: z.string().trim().min(20).max(700),
      fix: z.strictObject({
        kind: z.enum(FIX_KINDS),
        path: z.string(),
        text: z.string().trim().min(10).max(500),
      }),
    }),
  ),
});

export type ModelResponse = z.infer<typeof responseSchema>;
export type ModelExplanation = ModelResponse["explanations"][number];

/** Sent to the model. Length limits are left out because strict modes often refuse them; zod still applies them. */
export const RESPONSE_JSON_SCHEMA = z.toJSONSchema(responseSchema, {
  io: "input",
  override: ({ jsonSchema }) => {
    delete jsonSchema.minLength;
    delete jsonSchema.maxLength;
  },
});
delete RESPONSE_JSON_SCHEMA.$schema;
