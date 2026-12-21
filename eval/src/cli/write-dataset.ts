/** Writes the 100 synthetic messages and their labels. Run: npm run eval:data */
import { mkdirSync, writeFileSync } from "node:fs";
import { SEED, generateDataset } from "../generator/dataset";
import { DATASET } from "./shared";

const cases = generateDataset();
mkdirSync("eval/dataset", { recursive: true });
writeFileSync(DATASET, `${JSON.stringify(cases, null, 1)}\n`);
console.log(`Wrote ${cases.length} messages with seed ${SEED}.`);
