import { CURRENCIES, CURRENCY_LIST_DATE } from "../reference/currencies";
import { child, children, trimmed } from "../tree";
import type { Hit, Rule, RuleContext, XmlNode } from "../types";
import { amountOf, currencyOf, safeCode } from "../values";

const present = (nodes: (XmlNode | undefined)[]): XmlNode[] =>
  nodes.filter((node) => node !== undefined);

/** Payment amounts. Zero is not meaningful here. */
const paymentAmounts = ({ header, transactions }: RuleContext): XmlNode[] =>
  present([
    child(header, "TtlIntrBkSttlmAmt"),
    ...transactions.flatMap((tx) => [child(tx, "IntrBkSttlmAmt"), child(tx, "InstdAmt")]),
  ]);

/** Charge amounts. Zero is legitimate: it means no charge was taken. */
const chargeAmounts = ({ transactions }: RuleContext): XmlNode[] =>
  present(transactions.flatMap((tx) => children(tx, "ChrgsInf").map((info) => child(info, "Amt"))));

const allAmounts = (context: RuleContext): XmlNode[] => [
  ...paymentAmounts(context),
  ...chargeAmounts(context),
];

/** The instructed and settlement currencies of a transaction, when both are given. */
function currencyPair(tx: XmlNode): { instructed: string; settlement: string } | undefined {
  const instructed = currencyOf(child(tx, "InstdAmt"));
  const settlement = currencyOf(child(tx, "IntrBkSttlmAmt"));
  return instructed && settlement ? { instructed, settlement } : undefined;
}

export const amountRules: Rule[] = [
  {
    id: "AMT-001",
    title: "Amount is not a valid number",
    severity: "error",
    basis: "schema",
    allowedFixes: ["correct_value"],
    check(context) {
      return allAmounts(context)
        .filter((node) => amountOf(node) === undefined)
        .map((node): Hit => ({
          node,
          description: `"${node.text}" is not a valid amount. Use digits with an optional decimal point, no thousands separators, at most 18 digits and at most 5 decimal places.`,
          facts: { element: node.name, containsComma: node.text.includes(",") ? "yes" : "no" },
        }));
    },
  },
  {
    id: "AMT-002",
    title: "Amount is zero or negative",
    severity: "error",
    basis: "policy",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check(context) {
      const zero = paymentAmounts(context).filter((node) => amountOf(node)?.units === 0n);
      const negative = allAmounts(context).filter((node) => (amountOf(node)?.units ?? 0n) < 0n);
      return [
        ...zero.map((node): Hit => ({
          node,
          description: `${node.name} is zero. PayTriage expects a payment to move money.`,
          facts: { element: node.name, sign: "zero" },
        })),
        ...negative.map((node): Hit => ({
          node,
          description: `${node.name} is negative. The schema does not allow negative amounts.`,
          facts: { element: node.name, sign: "negative" },
        })),
      ];
    },
  },
  {
    id: "AMT-003",
    title: "Too many decimal places for the currency",
    severity: "error",
    basis: "reference",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check(context) {
      return allAmounts(context).flatMap((node): Hit[] => {
        const amount = amountOf(node);
        const currency = currencyOf(node);
        const allowed = currency === undefined ? undefined : CURRENCIES.get(currency);
        // null means ISO 4217 defines no decimal places for it, for example gold.
        if (!amount || currency === undefined || allowed === undefined || allowed === null) return [];
        if (amount.decimals <= allowed) return [];
        return [{
          node,
          description: `${currency} allows ${allowed} decimal places. This amount is written with ${amount.decimals}.`,
          facts: {
            element: node.name,
            currency,
            decimalsAllowed: allowed,
            decimalsFound: amount.decimals,
          },
        }];
      });
    },
  },
  {
    id: "AMT-004",
    title: "Currency code is missing or unknown",
    severity: "error",
    basis: "reference",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check(context) {
      return allAmounts(context).flatMap((node): Hit[] => {
        const currency = currencyOf(node);
        if (currency === undefined) {
          return [{
            node,
            description: `${node.name} has no Ccy attribute, so its currency is unknown.`,
            facts: { element: node.name, attribute: "Ccy", problem: "missing" },
          }];
        }
        if (!/^[A-Z]{3}$/.test(currency)) {
          return [{
            node,
            description: `"${currency}" is not a currency code. It must be three capital letters.`,
            facts: { element: node.name, attribute: "Ccy", problem: "not three capital letters" },
          }];
        }
        // InstdAmt and charges may use historic currencies, which our list does not hold.
        const activeOnly = node.name === "IntrBkSttlmAmt" || node.name === "TtlIntrBkSttlmAmt";
        if (!activeOnly || CURRENCIES.has(currency)) return [];
        return [{
          node,
          severity: "warning",
          description: `${currency} is not in our ISO 4217 list, dated ${CURRENCY_LIST_DATE}. Check whether it is a typing mistake or a newer currency.`,
          facts: { element: node.name, attribute: "Ccy", currency, problem: "not in the list" },
        }];
      });
    },
  },
  {
    id: "AMT-005",
    title: "Group total does not match the transactions",
    severity: "error",
    basis: "guide",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check({ header, transactions }) {
      const total = child(header, "TtlIntrBkSttlmAmt");
      const declared = amountOf(total);
      if (!total || !declared || transactions.length === 0) return [];
      let sum = 0n;
      for (const tx of transactions) {
        const node = child(tx, "IntrBkSttlmAmt");
        const amount = amountOf(node);
        // Without comparable amounts a sum means nothing. Other rules report the cause.
        if (!amount || currencyOf(node) !== currencyOf(total)) return [];
        sum += amount.units;
      }
      if (sum === declared.units) return [];
      return [{
        node: total,
        description: `The group total is ${trimmed(total)}, but the transactions do not add up to it.`,
        facts: {
          element: total.name,
          transactionCount: transactions.length,
          declaredTotalIs: declared.units > sum ? "higher than the sum" : "lower than the sum",
        },
      }];
    },
  },
  {
    id: "AMT-006",
    title: "Transaction currency differs from the group total",
    severity: "error",
    basis: "guide",
    allowedFixes: ["restructure", "correct_value", "confirm_with_sender"],
    check({ header, transactions }) {
      const totalCurrency = currencyOf(child(header, "TtlIntrBkSttlmAmt"));
      if (!totalCurrency) return [];
      return transactions.flatMap((tx): Hit[] => {
        const node = child(tx, "IntrBkSttlmAmt");
        const currency = currencyOf(node);
        if (!node || !currency || currency === totalCurrency) return [];
        return [{
          node,
          description: `This transaction is in ${currency}, but the group total is in ${totalCurrency}. With a group total, every transaction must use the same currency.`,
          facts: {
            transactionCurrency: safeCode(currency),
            totalCurrency: safeCode(totalCurrency),
          },
        }];
      });
    },
  },
  {
    id: "AMT-007",
    title: "Exchange rate is missing",
    severity: "error",
    basis: "guide",
    allowedFixes: ["add_element", "confirm_with_sender"],
    check({ transactions }) {
      return transactions.flatMap((tx): Hit[] => {
        const pair = currencyPair(tx);
        if (!pair || pair.instructed === pair.settlement || child(tx, "XchgRate")) return [];
        return [{
          node: tx,
          path: `${tx.path}/XchgRate`,
          description: `The instructed amount is in ${pair.instructed} and the settlement amount is in ${pair.settlement}, but there is no XchgRate.`,
          facts: {
            missingElement: "XchgRate",
            instructedCurrency: safeCode(pair.instructed),
            settlementCurrency: safeCode(pair.settlement),
          },
        }];
      });
    },
  },
  {
    id: "AMT-008",
    title: "Exchange rate is not allowed",
    severity: "error",
    basis: "guide",
    allowedFixes: ["remove_element", "confirm_with_sender"],
    check({ transactions }) {
      return transactions.flatMap((tx): Hit[] => {
        const pair = currencyPair(tx);
        const rate = child(tx, "XchgRate");
        if (!pair || !rate || pair.instructed !== pair.settlement) return [];
        return [{
          node: rate,
          description: `Both amounts are in ${pair.settlement}, so XchgRate must not be present.`,
          facts: { element: "XchgRate", currency: safeCode(pair.settlement) },
        }];
      });
    },
  },
  {
    id: "CNT-001",
    title: "Transaction count is wrong",
    severity: "error",
    basis: "guide",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check({ header, transactions }) {
      const node = child(header, "NbOfTxs");
      if (!node || transactions.length === 0) return [];
      if (!/^[0-9]{1,15}$/.test(node.text)) {
        return [{
          node,
          description: `NbOfTxs is "${node.text}". It must be a whole number of 1 to 15 digits.`,
          facts: { transactionsFound: transactions.length, declared: "not a whole number" },
        }];
      }
      if (Number(node.text) === transactions.length) return [];
      return [{
        node,
        description: `NbOfTxs says ${node.text}, but the message contains ${transactions.length}.`,
        facts: { transactionsFound: transactions.length, declared: Number(node.text) },
      }];
    },
  },
];
