import { correctTotal } from "./defects";
import { addDays, transactionAt, type Draft } from "./draft";

/** Valid messages that sit close to a rule's limit. A careless rule would report them. */
export const NEAR_MISSES: readonly { readonly name: string; readonly apply: (draft: Draft) => void }[] = [
  {
    name: "message ID of exactly 35 characters",
    apply: (draft) => {
      draft.options.messageId = "M".repeat(35);
    },
  },
  {
    name: "dinar amount with three decimal places",
    apply: (draft) => {
      for (const transaction of draft.options.transactions) Object.assign(transaction, { currency: "BHD", amount: "10.125" });
    },
  },
  {
    name: "settlement on the day of creation",
    apply: (draft) => {
      draft.options.settlementDate = (draft.options.createdAt ?? "").slice(0, 10);
    },
  },
  {
    name: "settlement exactly 30 days ahead",
    apply: (draft) => {
      draft.options.settlementDate = addDays((draft.options.createdAt ?? "").slice(0, 10), 30);
    },
  },
  {
    name: "leap day",
    apply: (draft) => {
      Object.assign(draft.options, { createdAt: "2028-02-28T23:59:59+05:30", settlementDate: "2028-02-29" });
    },
  },
  {
    name: "creditor pays, with a zero charge",
    apply: (draft) => {
      const transaction = transactionAt(draft, 0);
      transaction.chargeBearer = "CRED";
      transaction.beforeChargeBearer = `<InstdAmt Ccy="${transaction.currency}">${transaction.amount}</InstdAmt>`;
      transaction.afterChargeBearer = `<ChrgsInf><Amt Ccy="${transaction.currency}">0</Amt><Agt><FinInstnId><BICFI>ZZZADEZZ</BICFI></FinInstnId></Agt></ChrgsInf>`;
    },
  },
  {
    name: "currency conversion with a rate",
    apply: (draft) => {
      const transaction = transactionAt(draft, 0);
      transaction.currency = "EUR";
      transaction.amount = "900.00";
      transaction.beforeChargeBearer = '<InstdAmt Ccy="SGD">1300.00</InstdAmt>\n      <XchgRate>0.6923</XchgRate>';
      for (const other of draft.options.transactions.slice(1)) Object.assign(other, { currency: "EUR", amount: "5.00" });
    },
  },
  {
    name: "settlement date on the transactions instead of the group",
    apply: (draft) => {
      const date = draft.options.settlementDate;
      draft.options.settlementDate = null;
      for (const transaction of draft.options.transactions) {
        transaction.beforeChargeBearer = `<IntrBkSttlmDt>${date}</IntrBkSttlmDt>`;
      }
    },
  },
  {
    name: "group total that matches",
    apply: (draft) => {
      draft.options.total = correctTotal(draft);
    },
  },
  {
    name: "namespace written with a prefix",
    apply: (draft) => {
      draft.fileEdits.push((xml) =>
        xml.replace(/<(\/?)([A-Z])/g, "<$1p:$2").replace("xmlns=", "xmlns:p="),
      );
    },
  },
  {
    name: "comments and CDATA",
    apply: (draft) => {
      draft.fileEdits.push((xml) =>
        xml.replace(/<Nm>[^<]*/, "<!-- <MsgId>not an element</MsgId> --><Nm><![CDATA[A & B <Ltd>]]>"),
      );
    },
  },
  {
    name: "message history without this message",
    apply: (draft) => {
      draft.seenMessageIds = ["MSG-EARLIER", `${draft.options.messageId}X`];
    },
  },
];
