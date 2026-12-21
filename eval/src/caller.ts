import { ModelError, type ChatMessage, type FailureKind, type ModelClient, type ModelConfig } from "@paytriage/explain";

export interface FailedCall {
  readonly at: string;
  readonly model: string;
  readonly purpose: "answer" | "judge";
  readonly kind: FailureKind;
}

export interface CallerOptions {
  readonly client: ModelClient;
  /** Every request counts, including refused ones. */
  readonly maxCalls: number;
  readonly onFailure: (failure: FailedCall) => void;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => Date;
}

/** Stop the whole run: our own quota or key is the problem, or the call budget is spent. */
export class StopRun extends Error {}

const GAP_MS = 4_000; // At most 15 requests a minute. OpenRouter allows 20.
const TIMEOUT_MS = 180_000;
const MAX_WAIT_MS = 30_000;

/** Sends one request at a time, at a steady pace, and gives up on a model that keeps failing. */
export class Caller {
  calls = 0;
  readonly #failuresInARow = new Map<string, number>();
  readonly #options: CallerOptions;

  constructor(options: CallerOptions) {
    this.#options = options;
  }

  hasGivenUpOn(model: string): boolean {
    return (this.#failuresInARow.get(model) ?? 0) >= 3;
  }

  /** Returns undefined if the model did not answer. The case can be tried again in a later run. */
  async call(
    model: ModelConfig,
    messages: readonly ChatMessage[],
    purpose: FailedCall["purpose"],
  ): Promise<{ text: string; at: string; ms: number } | undefined> {
    const { client, maxCalls, onFailure, now = () => new Date() } = this.#options;
    const sleep = this.#options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (this.calls >= maxCalls) throw new StopRun(`Reached the limit of ${maxCalls} calls for this run.`);
      if (this.calls > 0) await sleep(GAP_MS);
      this.calls += 1;
      const started = now();
      try {
        const text = await client.complete(model, messages, AbortSignal.timeout(TIMEOUT_MS));
        this.#failuresInARow.set(model.id, 0);
        return { text, at: started.toISOString(), ms: now().getTime() - started.getTime() };
      } catch (error) {
        if (!(error instanceof ModelError)) throw error;
        onFailure({ at: started.toISOString(), model: model.id, purpose, kind: error.kind });
        if (error.kind === "account_limit") throw new StopRun("OpenRouter's free limit is used up. Run this again after midnight UTC.");
        if (error.kind === "account") throw new StopRun("OpenRouter refused the key. Check OPENROUTER_API_KEY.");
        if (error.kind === "request") throw new StopRun(`${model.id} cannot serve this request. Check its name and format with: npm run models`);
        const wait = error.retryAfterMs ?? 10_000;
        if (attempt === 0 && wait <= MAX_WAIT_MS) await sleep(wait);
        else break;
      }
    }
    this.#failuresInARow.set(model.id, (this.#failuresInARow.get(model.id) ?? 0) + 1);
    return undefined;
  }
}
