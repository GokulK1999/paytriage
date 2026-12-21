import { HEADER, addDays, removeElement, transactionAt, transactionPath, type Draft } from "./draft";
import type { Random } from "./random";

/** What a correct validator should report. */
export interface Label {
  /** A rule ID from docs/RULES.md, or "gap:..." for a real defect that no rule covers. */
  readonly ruleId: string;
  readonly path: string;
}

export interface Defect {
  readonly target: string;
  /**
   * file: affects the whole message, so it is never combined with others.
   * header, transaction: can be combined, one per transaction.
   */
  readonly scope: "file" | "header" | "transaction";
  readonly minTransactions?: number;
  /** Breaks the draft and returns the labels, written from what was broken. */
  readonly apply: (draft: Draft, index: number, random: Random) => Label[];
}

type TransactionChange = (draft: Draft, index: number, random: Random) => string;

/** A defect in one transaction. `change` returns the path below the transaction. */
const inTransaction = (target: string, change: TransactionChange): Defect => ({
  target,
  scope: "transaction",
  apply: (draft, index, random) => [
    { ruleId: target, path: `${transactionPath(draft, index)}/${change(draft, index, random)}` },
  ],
});

/** A defect in the group header. `change` returns the path below the header. */
const inHeader = (target: string, change: (draft: Draft, random: Random) => string, scope: "file" | "header" = "header"): Defect => ({
  target,
  scope,
  apply: (draft, _index, random) => [{ ruleId: target, path: `${HEADER}/${change(draft, random)}` }],
});

const IBANS = [["debtorIban", "DbtrAcct/Id/IBAN"], ["creditorIban", "CdtrAcct/Id/IBAN"]] as const;
const BICS = [["debtorBic", "DbtrAgt/FinInstnId/BICFI"], ["creditorBic", "CdtrAgt/FinInstnId/BICFI"]] as const;

const breakIban = (target: string, damage: (iban: string, random: Random) => string): Defect =>
  inTransaction(target, (draft, index, random) => {
    const [field, path] = random.pick(IBANS);
    const transaction = transactionAt(draft, index);
    transaction[field] = damage(transaction[field] ?? "", random);
    return path;
  });

const breakBic = (target: string, bics: readonly string[]): Defect =>
  inTransaction(target, (draft, index, random) => {
    const [field, path] = random.pick(BICS);
    transactionAt(draft, index)[field] = random.pick(bics);
    return path;
  });

const editTransaction = (draft: Draft, index: number, from: string | RegExp, to: string): void => {
  draft.transactionEdits[index]?.push((xml) => xml.replace(from, to));
};

const sumOf = (draft: Draft): bigint =>
  draft.options.transactions.reduce((sum, { amount = "0" }) => sum + BigInt(amount.replace(".", "")), 0n);
const formatLike = (units: bigint, currency: string): string => {
  if (currency === "JPY") return String(units);
  const text = String(units).padStart(3, "0");
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
};
const currencyOf = (draft: Draft): string => transactionAt(draft, 0).currency ?? "EUR";
export const correctTotal = (draft: Draft) => ({
  amount: formatLike(sumOf(draft), currencyOf(draft)),
  currency: currencyOf(draft),
});
const otherCurrency = (currency: string | undefined): string => (currency === "USD" ? "EUR" : "USD");

export const DEFECTS: readonly Defect[] = [
  {
    target: "PARSE-001",
    scope: "file",
    apply: (draft, _index, random) => {
      draft.fileEdits.push(
        random.pick([
          (xml: string) => xml.slice(0, Math.floor(xml.length * 0.7)),
          (xml: string) => xml.replace("</CdtrAgt>", "</CdtrAgnt>"),
          (xml: string) => xml.replace(/<Nm>[^<]*/, "<Nm>Example & Sons"),
        ]),
      );
      return [{ ruleId: "PARSE-001", path: "/" }];
    },
  },
  {
    target: "PARSE-002",
    scope: "file",
    apply: (draft) => {
      draft.fileEdits.push((xml) => xml.replace("<Document ", "<!DOCTYPE Document>\n<Document "));
      return [{ ruleId: "PARSE-002", path: "/" }];
    },
  },
  {
    target: "STR-001",
    scope: "file",
    apply: (draft, _index, random) => {
      const version = random.pick(["02", "07", "10"]);
      draft.fileEdits.push((xml) => xml.replace("pacs.008.001.08", `pacs.008.001.${version}`));
      return [{ ruleId: "STR-001", path: "/Document" }];
    },
  },
  {
    target: "STR-002",
    scope: "file",
    apply: (draft) => {
      draft.fileEdits.push((xml) => xml.replaceAll("FIToFICstmrCdtTrf", "FIToFICstmrDrctDbt"));
      return [{ ruleId: "STR-002", path: "/Document/FIToFICstmrCdtTrf" }];
    },
  },
  inTransaction("STR-003", (draft, index, random) => {
    const [from, to, path] = random.pick([
      [/<Nm>([^<]*)<\/Nm>/, "<Name>$1</Name>", "Dbtr/Name"],
      ["<ChrgBr>", "<Prty>HIGH</Prty>\n      <ChrgBr>", "Prty"],
      ["</EndToEndId>", "</EndToEndId>\n        <Ref>1</Ref>", "PmtId/Ref"],
    ] as const);
    editTransaction(draft, index, from, to);
    return path;
  }),
  inTransaction("STR-004", (draft, index) => {
    editTransaction(draft, index, /(<EndToEndId>.*<\/EndToEndId>)(\s*)(<UETR>.*<\/UETR>)/, "$3$2$1");
    return "PmtId/EndToEndId";
  }),
  inHeader("MAND-001", (draft, random) => {
    const [name, path] = random.pick([
      ["MsgId", "MsgId"], ["CreDtTm", "CreDtTm"], ["NbOfTxs", "NbOfTxs"], ["SttlmMtd", "SttlmInf/SttlmMtd"],
    ] as const);
    draft.headerEdits.push(removeElement(name));
    return path;
  }),
  inTransaction("MAND-002", (draft, index, random) => {
    const [name, path] = random.pick([
      ["EndToEndId", "PmtId/EndToEndId"], ["IntrBkSttlmAmt", "IntrBkSttlmAmt"], ["ChrgBr", "ChrgBr"],
    ] as const);
    draft.transactionEdits[index]?.push(removeElement(name));
    return path;
  }),
  inTransaction("MAND-003", (draft, index, random) => {
    const name = random.pick(["Dbtr", "DbtrAgt", "CdtrAgt", "Cdtr"]);
    draft.transactionEdits[index]?.push(removeElement(name));
    return name;
  }),
  breakIban("ACCT-001", (iban, random) =>
    random.pick([iban.replace(/(.{4})(?=.)/g, "$1 "), iban.replace(/(.{4})(?=.)/g, "$1-"), iban.slice(2)]),
  ),
  breakIban("ACCT-002", (iban, random) => random.pick([iban.slice(0, -1), iban.slice(0, -2), `${iban}0`])),
  breakIban("ACCT-003", (iban, random) => {
    const last = Number(iban.at(-1));
    return `${iban.slice(0, -1)}${(last + random.integer(1, 9)) % 10}`;
  }),
  breakBic("BIC-001", ["ZZZBGBZ", "ZZZB GBZZ", "zzzbgbzz", "ZZZB12ZZ", "ZZZBGBZZX", "ZZZBGBZZ-XXX"]),
  inTransaction("AMT-001", (draft, index, random) => {
    transactionAt(draft, index).amount = random.pick(["1,250.00", "1.250,00", "EUR 500", "12.5.0", "1000000.123456"]);
    return "IntrBkSttlmAmt";
  }),
  inTransaction("AMT-002", (draft, index, random) => {
    transactionAt(draft, index).amount = random.pick(["0", "-75"]);
    return "IntrBkSttlmAmt";
  }),
  inTransaction("AMT-003", (draft, index, random) => {
    const [currency, amount] = random.pick([["JPY", "15000.50"], ["EUR", "99.995"], ["KRW", "1200.5"], ["BHD", "10.1234"]] as const);
    Object.assign(transactionAt(draft, index), { currency, amount });
    return "IntrBkSttlmAmt";
  }),
  inTransaction("AMT-004", (draft, index, random) => {
    if (random.next() < 0.5) transactionAt(draft, index).currency = random.pick(["eur", "EURO", "US$", "QQQ"]);
    else editTransaction(draft, index, / Ccy="[^"]*"/, "");
    return "IntrBkSttlmAmt";
  }),
  {
    ...inHeader("AMT-005", (draft, random) => {
      const total = correctTotal(draft);
      const wrong = sumOf(draft) + BigInt(random.pick([1, -1, 100, 9_900]));
      draft.options.total = { ...total, amount: formatLike(wrong, total.currency) };
      return "TtlIntrBkSttlmAmt";
    }, "file"),
    minTransactions: 2,
  },
  {
    ...inTransaction("AMT-006", (draft, index) => {
      draft.options.total = correctTotal(draft);
      const transaction = transactionAt(draft, index);
      transaction.currency = otherCurrency(transaction.currency);
      return "IntrBkSttlmAmt";
    }),
    scope: "file",
    minTransactions: 2,
  },
  inTransaction("AMT-007", (draft, index) => {
    const transaction = transactionAt(draft, index);
    transaction.beforeChargeBearer = `<InstdAmt Ccy="${otherCurrency(transaction.currency)}">500.00</InstdAmt>`;
    return "XchgRate";
  }),
  inTransaction("AMT-008", (draft, index) => {
    const transaction = transactionAt(draft, index);
    transaction.beforeChargeBearer = `<InstdAmt Ccy="${transaction.currency}">500</InstdAmt>\n      <XchgRate>1.0825</XchgRate>`;
    return "XchgRate";
  }),
  inHeader("CNT-001", (draft, random) => {
    const wrong = draft.options.transactions.length + random.pick([1, 2, 10]);
    draft.headerEdits.push((xml) => xml.replace(/<NbOfTxs>\d+/, `<NbOfTxs>${wrong}`));
    return "NbOfTxs";
  }),
  inHeader("DATE-001", (draft, random) => {
    draft.options.createdAt = random.pick(["2026-13-01T10:00:00Z", "01/02/2026 10:00", "2026-01-14", "2026-01-14T25:10:00Z"]);
    return "CreDtTm";
  }, "file"),
  inHeader("DATE-002", (draft, random) => {
    draft.options.settlementDate = random.pick(["2026-02-30", "2026-06-31", "20260115", "15-01-2026"]);
    return "IntrBkSttlmDt";
  }, "file"),
  {
    target: "DATE-003",
    scope: "file",
    apply: (draft) => {
      draft.options.settlementDate = null;
      return draft.options.transactions.map((_, index) => ({
        ruleId: "DATE-003",
        path: `${transactionPath(draft, index)}/IntrBkSttlmDt`,
      }));
    },
  },
  inTransaction("DATE-004", (draft, index) => {
    transactionAt(draft, index).beforeChargeBearer = `<IntrBkSttlmDt>${draft.options.settlementDate}</IntrBkSttlmDt>`;
    return "IntrBkSttlmDt";
  }),
  inHeader("DATE-005", (draft, random) => {
    draft.options.settlementDate = addDays((draft.options.createdAt ?? "").slice(0, 10), -random.integer(1, 20));
    return "IntrBkSttlmDt";
  }, "file"),
  inHeader("DATE-006", (draft, random) => {
    draft.options.settlementDate = addDays((draft.options.createdAt ?? "").slice(0, 10), random.integer(31, 400));
    return "IntrBkSttlmDt";
  }, "file"),
  inTransaction("CHG-001", (draft, index, random) => {
    transactionAt(draft, index).chargeBearer = random.pick(["SHA", "OUR", "BEN", "shar", "SHARED"]);
    return "ChrgBr";
  }),
  inTransaction("CHG-002", (draft, index) => {
    transactionAt(draft, index).chargeBearer = "CRED";
    return "ChrgsInf";
  }),
  inTransaction("CHG-003", (draft, index) => {
    const transaction = transactionAt(draft, index);
    transaction.afterChargeBearer = `<ChrgsInf><Amt Ccy="${transaction.currency}">5</Amt><Agt><FinInstnId><BICFI>ZZZADEZZ</BICFI></FinInstnId></Agt></ChrgsInf>`;
    return "InstdAmt";
  }),
  inHeader("STTL-001", (draft, random) => {
    draft.options.settlementMethod = random.pick(["GROS", "CLEARING", "clrg", "COVR"]);
    return "SttlmInf/SttlmMtd";
  }),
  inHeader("ID-001", (draft, random) => {
    draft.options.messageId = random.pick(["", "MESSAGE-IDENTIFIER-THAT-IS-FAR-TOO-LONG-0001"]);
    return "MsgId";
  }),
  inTransaction("ID-002", (draft, index, random) => {
    const uetr = transactionAt(draft, index).uetr ?? "";
    transactionAt(draft, index).uetr = random.pick([
      uetr.replaceAll("-", ""), uetr.replace("-4000-", "-1000-"), `ABCDEF00${uetr.slice(8)}`, uetr.slice(0, -1),
    ]);
    return "PmtId/UETR";
  }),
  {
    target: "ID-003",
    scope: "file",
    minTransactions: 2,
    apply: (draft) => {
      const last = draft.options.transactions.length - 1;
      const first = transactionAt(draft, 0).uetr;
      if (first !== undefined) transactionAt(draft, last).uetr = first;
      return [{ ruleId: "ID-003", path: `${transactionPath(draft, last)}/PmtId/UETR` }];
    },
  },
  inHeader("DUP-001", (draft) => {
    draft.seenMessageIds = ["MSG-EARLIER", draft.options.messageId ?? ""];
    return "MsgId";
  }, "file"),
];

/** Real problems that the rules do not cover. They keep the reported recall honest. */
export const GAPS: readonly Defect[] = [
  inHeader("gap:repeated-element", (draft) => {
    draft.headerEdits.push((xml) => xml.replace(/(\s*<MsgId>.*<\/MsgId>)/, "$1$1"));
    return "MsgId[2]";
  }),
  inTransaction("gap:end-to-end-id-too-long", (draft, index) => {
    transactionAt(draft, index).endToEndId = "END-TO-END-IDENTIFIER-THAT-IS-TOO-LONG-01";
    return "PmtId/EndToEndId";
  }),
  breakBic("gap:bic-country-does-not-exist", ["ZZZBQQZZ", "ZZZBXYZZXXX"]),
  inTransaction("gap:exchange-rate-not-a-number", (draft, index) => {
    const transaction = transactionAt(draft, index);
    transaction.beforeChargeBearer = `<InstdAmt Ccy="${otherCurrency(transaction.currency)}">500.00</InstdAmt>\n      <XchgRate>unknown</XchgRate>`;
    return "XchgRate";
  }),
];
