/** Checks one file. Run: npm run triage -- samples/iban-checksum.xml */
import { readFileSync } from "node:fs";
import { validate } from "@paytriage/core";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run triage -- <file.xml>");
  process.exit(2);
}
const findings = validate(readFileSync(file, "utf8"));
if (findings.length === 0) console.log("No problems found by the PayTriage rules.");
for (const finding of findings) {
  console.log(`${finding.id}  ${finding.severity}  line ${finding.line}`);
  console.log(`  ${finding.path}`);
  console.log(`  ${finding.description}\n`);
}
