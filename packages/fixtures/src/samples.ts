import { buildMessage } from "./build-message";
import { makeIban } from "./iban";

export interface Sample {
  readonly id: string;
  readonly title: string;
  readonly xml: string;
  /** Written by hand from the mistake put into the message, not copied from validator output. */
  readonly expected: readonly { readonly ruleId: string; readonly path: string }[];
}

const TX = "/Document/FIToFICstmrCdtTrf/CdtTrfTxInf";
const HEADER = "/Document/FIToFICstmrCdtTrf/GrpHdr";
const goodIban = makeIban("DE", "000000000000000001");
/** Swaps the last two different characters, a common typing mistake. */
const swappedIban = `${goodIban.slice(0, -2)}10`;

export const SAMPLES: readonly Sample[] = [
  { id: "valid-single", title: "Valid single payment", xml: buildMessage(), expected: [] },
  {
    id: "valid-batch",
    title: "Valid batch of three payments",
    xml: buildMessage({
      messageId: "MSG-0002",
      total: { amount: "600.50", currency: "EUR" },
      transactions: [{ amount: "100.00" }, { amount: "200.25" }, { amount: "300.25" }],
    }),
    expected: [],
  },
  {
    id: "iban-checksum",
    title: "Two digits swapped in the debtor IBAN",
    xml: buildMessage({ messageId: "MSG-0003", transactions: [{ debtorIban: swappedIban }] }),
    expected: [{ ruleId: "ACCT-003", path: `${TX}/DbtrAcct/Id/IBAN` }],
  },
  {
    id: "bic-too-short",
    title: "Creditor bank BIC is one character short",
    xml: buildMessage({ messageId: "MSG-0004", transactions: [{ creditorBic: "ZZZBGBZ" }] }),
    expected: [{ ruleId: "BIC-001", path: `${TX}/CdtrAgt/FinInstnId/BICFI` }],
  },
  {
    id: "yen-with-decimals",
    title: "Yen amount with decimal places",
    xml: buildMessage({
      messageId: "MSG-0005",
      transactions: [{ currency: "JPY", amount: "150000.50" }],
    }),
    expected: [{ ruleId: "AMT-003", path: `${TX}/IntrBkSttlmAmt` }],
  },
  {
    id: "total-mismatch",
    title: "Group total does not match the batch",
    xml: buildMessage({
      messageId: "MSG-0006",
      total: { amount: "350.00", currency: "EUR" },
      transactions: [{ amount: "100.00" }, { amount: "200.00" }],
    }),
    expected: [{ ruleId: "AMT-005", path: `${HEADER}/TtlIntrBkSttlmAmt` }],
  },
  {
    id: "missing-exchange-rate",
    title: "Currency conversion without a rate",
    xml: buildMessage({
      messageId: "MSG-0007",
      transactions: [{ beforeChargeBearer: '<InstdAmt Ccy="SGD">1800.00</InstdAmt>' }],
    }),
    expected: [{ ruleId: "AMT-007", path: `${TX}/XchgRate` }],
  },
  {
    id: "impossible-date",
    title: "Settlement on 30 February",
    xml: buildMessage({ messageId: "MSG-0008", settlementDate: "2026-02-30" }),
    expected: [{ ruleId: "DATE-002", path: `${HEADER}/IntrBkSttlmDt` }],
  },
  {
    id: "old-charge-code",
    title: "SWIFT MT charge code used in an ISO 20022 message",
    xml: buildMessage({ messageId: "MSG-0009", transactions: [{ chargeBearer: "SHA" }] }),
    expected: [{ ruleId: "CHG-001", path: `${TX}/ChrgBr` }],
  },
  {
    id: "several-problems",
    title: "Batch with three separate problems",
    xml: buildMessage({
      messageId: "MSG-0010",
      transactions: [
        { creditorBic: "ZZZB-BZZ" },
        { amount: "1,250.00" },
        { uetr: "00000000-0000-4000-8000-000000000001" },
      ],
    }),
    expected: [
      { ruleId: "BIC-001", path: `${TX}[1]/CdtrAgt/FinInstnId/BICFI` },
      { ruleId: "AMT-001", path: `${TX}[2]/IntrBkSttlmAmt` },
      { ruleId: "ID-003", path: `${TX}[3]/PmtId/UETR` },
    ],
  },
  {
    id: "doctype",
    title: "Message with a DOCTYPE and an external entity",
    xml: buildMessage({ messageId: "MSG-0011", transactions: [{ debtorName: "&secret;" }] }).replace(
      "<Document ",
      '<!DOCTYPE Document [<!ENTITY secret SYSTEM "file:///etc/hostname">]>\n<Document ',
    ),
    expected: [{ ruleId: "PARSE-002", path: "/" }],
  },
  {
    id: "truncated",
    title: "File cut off part-way through",
    xml: buildMessage({ messageId: "MSG-0012" }).split("<CdtrAgt>")[0] ?? "",
    expected: [{ ruleId: "PARSE-001", path: "/" }],
  },
];
