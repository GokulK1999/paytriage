/**
 * Checks one file.
 *   npm run triage -- samples/iban-checksum.xml
 *   npm run triage -- samples/iban-checksum.xml --explain
 */
import { existsSync, readFileSync } from "node:fs";
import { validate } from "@paytriage/core";
import { OpenRouterClient, explain, parseModels, templateFor } from "@paytriage/explain";

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error("Usage: npm run triage -- <file.xml> [--explain]");
  process.exit(2);
}

const findings = validate(readFileSync(file, "utf8"));
if (findings.length === 0) {
  console.log("No problems found by the PayTriage rules.");
  process.exit(0);
}

let explanations = findings.map(templateFor);
if (flag === "--explain") {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const apiKey = process.env["OPENROUTER_API_KEY"];
  const models = parseModels(process.env["OPENROUTER_MODELS"]);
  if (!apiKey || models.length === 0) {
    console.error("Set OPENROUTER_API_KEY and OPENROUTER_MODELS in .env first. See .env.example.");
    process.exit(2);
  }
  const result = await explain(findings, {
    client: new OpenRouterClient({ apiKey }),
    models,
    // Reasoning models think before they answer, so allow more time than a web page would.
    timeoutMs: 60_000,
    deadlineMs: 150_000,
  });
  explanations = [...result.explanations];
  for (const { model, outcome } of result.attempts) console.log(`[call] ${model}: ${outcome}`);
  console.log();
}

for (const [index, finding] of findings.entries()) {
  const item = explanations[index];
  console.log(`${finding.id}  ${finding.severity}  line ${finding.line}  ${finding.path}`);
  console.log(`  Found:   ${finding.description}`);
  console.log(`  Meaning: ${item?.explanation}`);
  console.log(`  Fix:     ${item?.fix.text}`);
  console.log(`  Source:  ${item?.source}\n`);
}
