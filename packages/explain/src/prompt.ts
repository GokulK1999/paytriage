import type { ModelFinding } from "./redact";

/** Recorded with every evaluation result. Change it whenever the wording below changes. */
export const PROMPT_VERSION = "v1";

const SYSTEM = `You explain problems in ISO 20022 payment messages to a payments operations analyst.

A validator has already found every problem. Your only job is to explain its findings.

Rules:
- Explain each finding exactly once, using its id as findingId.
- Never mention a problem that is not in the findings. Never say that the rest of the message is valid.
- Use only the facts given. Do not add element names, codes, numbers, amounts or dates that are not in the input.
- fix.kind must be one of that finding's allowedFixes. fix.path must be copied exactly from that finding's path.
- If a value cannot be known from the facts, say who should confirm it. Never invent a replacement account number, bank code, amount or date.
- explanation: two or three short sentences in plain English. Say what is wrong, then why it matters.
- fix.text: one or two sentences the analyst can act on.

Return only JSON in this form:
{"explanations":[{"findingId":"","explanation":"","fix":{"kind":"","path":"","text":""}}]}`;

export interface ChatMessage {
  readonly role: "system" | "user";
  readonly content: string;
}

/** `feedback` describes why the last answer was rejected. It never repeats the model's own text. */
export function buildPrompt(findings: readonly ModelFinding[], feedback?: string): ChatMessage[] {
  const retry = feedback ? `\n\nYour previous answer was rejected: ${feedback}. Follow every rule.` : "";
  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: `${JSON.stringify({ findings })}${retry}` },
  ];
}
