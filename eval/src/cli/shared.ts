import { existsSync, readFileSync } from "node:fs";
import { OpenRouterClient, parseModels, type ModelConfig } from "@paytriage/explain";
import type { Answer } from "../answers";
import { Caller, StopRun, type FailedCall } from "../caller";
import type { Case } from "../generator/dataset";
import type { Judgement } from "../judge";
import { JsonLines } from "../store";

export const DATASET = "eval/dataset/messages.json";
export const RESULTS = "eval/results";
export const answerStore = new JsonLines<Answer>(`${RESULTS}/answers.jsonl`);
export const judgementStore = new JsonLines<Judgement>(`${RESULTS}/judgements.jsonl`);
export const failureStore = new JsonLines<FailedCall>(`${RESULTS}/failed-calls.jsonl`);

export const readDataset = (): Case[] => JSON.parse(readFileSync(DATASET, "utf8")) as Case[];

export interface EvalSettings {
  readonly models: readonly ModelConfig[];
  readonly judge: ModelConfig | undefined;
}

export function readSettings(): EvalSettings {
  if (existsSync(".env")) process.loadEnvFile(".env");
  return {
    models: parseModels(process.env["EVAL_MODELS"]),
    judge: parseModels(process.env["JUDGE_MODEL"])[0],
  };
}

export function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

/** Runs `work` with a paced client, and explains why it stopped. `--max-calls 20` limits one run. */
export async function withCaller(work: (caller: Caller) => Promise<void>): Promise<void> {
  const apiKey = process.env["OPENROUTER_API_KEY"] ?? fail("Set OPENROUTER_API_KEY in .env first.");
  const flag = process.argv.indexOf("--max-calls");
  const maxCalls = flag === -1 ? 40 : Number(process.argv[flag + 1]);
  if (!Number.isInteger(maxCalls) || maxCalls < 1) fail("--max-calls needs a whole number above 0.");

  const caller = new Caller({
    client: new OpenRouterClient({ apiKey }),
    maxCalls,
    onFailure: (failure) => {
      failureStore.append(failure);
      console.log(`          ${failure.model}  ${failure.kind}`);
    },
  });
  try {
    await work(caller);
  } catch (error) {
    if (!(error instanceof StopRun)) throw error;
    console.log(`\nStopped: ${error.message}`);
  }
  console.log(`\nCalls made in this run: ${caller.calls}. Everything received is saved. Run the same command again to continue.`);
}
