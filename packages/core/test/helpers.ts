import { validate, type Finding } from "@paytriage/core";
import { buildMessage, type MessageOptions, type TransactionOptions } from "@paytriage/fixtures";

export const TX = "/Document/FIToFICstmrCdtTrf/CdtTrfTxInf";
export const HEADER = "/Document/FIToFICstmrCdtTrf/GrpHdr";

export const ruleIds = (xml: string): string[] => validate(xml).map((finding) => finding.ruleId);
export const message = (options?: MessageOptions): string[] => ruleIds(buildMessage(options));
export const payment = (...transactions: TransactionOptions[]): string[] => message({ transactions });

export function only(findings: Finding[]): Finding {
  const [first] = findings;
  if (!first || findings.length !== 1) {
    throw new Error(`Expected one finding, got: ${findings.map((f) => f.id).join(", ") || "none"}`);
  }
  return first;
}

/** Replaces text and fails if it was not there, so a test cannot pass by changing nothing. */
export function edit(xml: string, from: string | RegExp, to: string): string {
  const result = xml.replace(from, to);
  if (result === xml) throw new Error(`Nothing to replace: ${String(from)}`);
  return result;
}
