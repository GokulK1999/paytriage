import { buildMessage, makeIban, type MessageOptions, type TransactionOptions } from "@paytriage/fixtures";
import type { Random } from "./random";

export const HEADER = "/Document/FIToFICstmrCdtTrf/GrpHdr";

type Edit = (xml: string) => string;

/** A message being prepared: the values to build it from, then edits to the finished XML. */
export interface Draft {
  readonly options: MessageOptions & { transactions: TransactionOptions[] };
  readonly headerEdits: Edit[];
  readonly transactionEdits: Edit[][];
  readonly fileEdits: Edit[];
  seenMessageIds: string[];
}

const NAMES = ["Example Trading Ltd", "Sample Foods GmbH", "Test Logistics Pte Ltd", "Placeholder Textiles", "Demo Parts & Co"];
const BANKS = ["ZZZADEZZ", "ZZZBGBZZXXX", "ZZZCNLZZ", "ZZZDFRZZXXX", "ZZZESGZZ", "ZZZFINZZXXX"];

/** Synthetic account numbers. The bank codes are zeros or TEST, so they match no real account. */
export function randomIban(random: Random): string {
  switch (random.integer(1, 3)) {
    case 1:
      return makeIban("DE", `00000000${random.digits(10)}`);
    case 2:
      return makeIban("GB", `TEST000000${random.digits(8)}`);
    default:
      return makeIban("NL", `TEST${random.digits(10)}`);
  }
}

export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** A valid message with varied values. */
export function randomDraft(random: Random, messageId: string, transactionCount: number): Draft {
  const currency = random.pick(["EUR", "USD", "GBP", "SGD", "INR", "JPY"]);
  const created = addDays("2026-01-05", random.integer(0, 300));
  const transactions = Array.from({ length: transactionCount }, (_, index): TransactionOptions => {
    const whole = random.integer(10, 99_999);
    return {
      endToEndId: `${messageId}-${index + 1}`,
      uetr: `00000000-0000-4000-8000-${random.digits(12)}`,
      currency,
      amount: currency === "JPY" ? String(whole) : `${whole}.${random.digits(2)}`,
      chargeBearer: random.pick(["SHAR", "SLEV", "DEBT"]),
      debtorName: random.pick(NAMES).replace("&", "&amp;"),
      debtorIban: randomIban(random),
      debtorBic: random.pick(BANKS),
      creditorName: random.pick(NAMES).replace("&", "&amp;"),
      creditorIban: randomIban(random),
      creditorBic: random.pick(BANKS),
    };
  });
  return {
    options: {
      messageId,
      createdAt: `${created}T${String(random.integer(0, 23)).padStart(2, "0")}:${random.integer(10, 59)}:00Z`,
      settlementDate: addDays(created, random.integer(0, 5)),
      settlementMethod: random.pick(["CLRG", "INDA", "INGA"]),
      transactions,
    },
    headerEdits: [],
    transactionEdits: transactions.map(() => []),
    fileEdits: [],
    seenMessageIds: [],
  };
}

export function transactionAt(draft: Draft, index: number): TransactionOptions {
  const transaction = draft.options.transactions[index];
  if (!transaction) throw new Error(`No transaction ${index}`);
  return transaction;
}

export function transactionPath(draft: Draft, index: number): string {
  const path = "/Document/FIToFICstmrCdtTrf/CdtTrfTxInf";
  return draft.options.transactions.length > 1 ? `${path}[${index + 1}]` : path;
}

const apply = (xml: string, edits: readonly Edit[]): string =>
  edits.reduce((current, edit) => {
    const next = edit(current);
    // An edit that changes nothing would leave a valid message labelled as broken.
    if (next === current) throw new Error("An edit changed nothing.");
    return next;
  }, xml);

export function render(draft: Draft): string {
  const [header = "", ...transactions] = buildMessage(draft.options).split(/(?=^ {4}<CdtTrfTxInf>)/m);
  const xml = [
    apply(header, draft.headerEdits),
    ...transactions.map((transaction, index) => apply(transaction, draft.transactionEdits[index] ?? [])),
  ].join("");
  return apply(xml, draft.fileEdits);
}

export const removeElement =
  (name: string): Edit =>
  (xml) =>
    xml.replace(new RegExp(`\\s*<${name}[ >][\\s\\S]*?</${name}>`), "");
