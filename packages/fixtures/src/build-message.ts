import { makeIban } from "./iban";

export interface TransactionOptions {
  endToEndId?: string;
  uetr?: string;
  amount?: string;
  currency?: string;
  /** XML placed between IntrBkSttlmAmt and ChrgBr, such as a settlement date or InstdAmt. */
  beforeChargeBearer?: string;
  chargeBearer?: string;
  /** XML placed straight after ChrgBr, such as ChrgsInf. */
  afterChargeBearer?: string;
  debtorName?: string;
  debtorIban?: string;
  debtorBic?: string;
  creditorName?: string;
  creditorIban?: string;
  creditorBic?: string;
}

export interface MessageOptions {
  messageId?: string;
  createdAt?: string;
  /** null leaves the element out. */
  settlementDate?: string | null;
  total?: { amount: string; currency: string } | null;
  settlementMethod?: string;
  transactions?: TransactionOptions[];
}

// The bank codes below are all zeros or the letters TEST, so they do not identify a real account.
const DEBTOR_IBAN = makeIban("DE", "000000000000000001");
const CREDITOR_IBAN = makeIban("GB", "TEST00000000000002");

function transaction(options: TransactionOptions, position: number): string {
  const uetr = `00000000-0000-4000-8000-${String(position).padStart(12, "0")}`;
  const line = (xml: string | undefined): string => (xml ? `\n      ${xml}` : "");
  return `    <CdtTrfTxInf>
      <PmtId>
        <EndToEndId>${options.endToEndId ?? `E2E-${position}`}</EndToEndId>
        <UETR>${options.uetr ?? uetr}</UETR>
      </PmtId>
      <IntrBkSttlmAmt Ccy="${options.currency ?? "EUR"}">${options.amount ?? "1250.00"}</IntrBkSttlmAmt>${line(options.beforeChargeBearer)}
      <ChrgBr>${options.chargeBearer ?? "SHAR"}</ChrgBr>${line(options.afterChargeBearer)}
      <Dbtr>
        <Nm>${options.debtorName ?? "Example Debtor Ltd"}</Nm>
      </Dbtr>
      <DbtrAcct>
        <Id>
          <IBAN>${options.debtorIban ?? DEBTOR_IBAN}</IBAN>
        </Id>
      </DbtrAcct>
      <DbtrAgt>
        <FinInstnId>
          <BICFI>${options.debtorBic ?? "ZZZADEZZ"}</BICFI>
        </FinInstnId>
      </DbtrAgt>
      <CdtrAgt>
        <FinInstnId>
          <BICFI>${options.creditorBic ?? "ZZZBGBZZXXX"}</BICFI>
        </FinInstnId>
      </CdtrAgt>
      <Cdtr>
        <Nm>${options.creditorName ?? "Example Creditor Ltd"}</Nm>
      </Cdtr>
      <CdtrAcct>
        <Id>
          <IBAN>${options.creditorIban ?? CREDITOR_IBAN}</IBAN>
        </Id>
      </CdtrAcct>
    </CdtTrfTxInf>`;
}

/** Builds a synthetic pacs.008.001.08 message. With no options it is valid. */
export function buildMessage(options: MessageOptions = {}): string {
  const transactions = options.transactions ?? [{}];
  const date = options.settlementDate === undefined ? "2026-01-15" : options.settlementDate;
  const total = options.total
    ? `\n      <TtlIntrBkSttlmAmt Ccy="${options.total.currency}">${options.total.amount}</TtlIntrBkSttlmAmt>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08">
  <FIToFICstmrCdtTrf>
    <GrpHdr>
      <MsgId>${options.messageId ?? "MSG-0001"}</MsgId>
      <CreDtTm>${options.createdAt ?? "2026-01-14T09:30:00Z"}</CreDtTm>
      <NbOfTxs>${transactions.length}</NbOfTxs>${total}${date === null ? "" : `\n      <IntrBkSttlmDt>${date}</IntrBkSttlmDt>`}
      <SttlmInf>
        <SttlmMtd>${options.settlementMethod ?? "CLRG"}</SttlmMtd>
      </SttlmInf>
    </GrpHdr>
${transactions.map((tx, index) => transaction(tx, index + 1)).join("\n")}
  </FIToFICstmrCdtTrf>
</Document>
`;
}
