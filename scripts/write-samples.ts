/** Writes the synthetic samples as files you can open or upload. Run: npm run samples */
import { mkdirSync, writeFileSync } from "node:fs";
import { SAMPLES } from "@paytriage/fixtures";

mkdirSync("samples", { recursive: true });
for (const sample of SAMPLES) writeFileSync(`samples/${sample.id}.xml`, sample.xml);
writeFileSync(
  "samples/expected.json",
  `${JSON.stringify(
    SAMPLES.map(({ id, title, expected }) => ({ file: `${id}.xml`, title, expected })),
    null,
    2,
  )}\n`,
);
console.log(`Wrote ${SAMPLES.length} samples.`);
