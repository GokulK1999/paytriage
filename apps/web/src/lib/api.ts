import type { Finding } from "@paytriage/core";
import type { Explanation } from "@paytriage/explain";
import { z } from "zod";
import type { Check } from "./check";

const responseSchema = z.object({
  explanations: z.array(
    z.object({
      findingId: z.string(),
      explanation: z.string(),
      fix: z.object({
        kind: z.enum(["correct_value", "add_element", "remove_element", "restructure", "confirm_with_sender"]),
        path: z.string(),
        text: z.string(),
      }),
      source: z.string(),
    }),
  ),
});

export type AskFailure = "unreachable" | "too_many_requests" | "too_large" | "bad_answer" | "server";

export class AskError extends Error {
  constructor(readonly kind: AskFailure) {
    super(kind);
  }
}

/** Long enough for a sleeping free server to start and a slow model to answer. */
const TIMEOUT_MS = 180_000;

/** Empty in development, where Vite passes /api on to the local API. */
const API_URL: string = import.meta.env["VITE_API_URL"] ?? "";

/**
 * The free host stops the API when nobody uses it, and starting it takes about a minute.
 * This starts it while the visitor is still reading. No message is sent, and the answer does not matter.
 */
export function wakeApi(): void {
  fetch(`${API_URL}/api/health`).catch(() => undefined);
}

export async function askForExplanations(check: Check, signal: AbortSignal): Promise<readonly Explanation[]> {
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`${API_URL}/api/explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ xml: check.xml, seenMessageIds: check.seenMessageIds }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    body = await response.json().catch(() => undefined);
  } catch {
    throw new AskError("unreachable");
  }
  if (response.status === 429) throw new AskError("too_many_requests");
  if (response.status === 413) throw new AskError("too_large");
  // Vite and hosting proxies answer 5xx without our JSON error when the API itself is down.
  if (!response.ok) throw new AskError(isOurError(body) ? "server" : "unreachable");
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success || !matches(check.findings, parsed.data.explanations)) throw new AskError("bad_answer");
  return parsed.data.explanations;
}

const isOurError = (body: unknown): boolean => typeof body === "object" && body !== null && "error" in body;

/** The design rule once more, on this side: one explanation for each finding we made, and no others. */
function matches(findings: readonly Finding[], explanations: readonly Explanation[]): boolean {
  return (
    findings.length === explanations.length &&
    findings.every((finding, index) => finding.id === explanations[index]?.findingId)
  );
}
