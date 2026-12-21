import { child, trimmed } from "../tree";
import type { Hit, Rule, RuleContext, XmlNode } from "../types";
import { dayNumber, parseDate, parseDateTime } from "../values";

/** PayTriage policy, not part of the standard. */
export const MAX_DAYS_AHEAD = 30;

const settlementDates = ({ header, transactions }: RuleContext): XmlNode[] =>
  [header, ...transactions]
    .map((parent) => child(parent, "IntrBkSttlmDt"))
    .filter((node) => node !== undefined);

/** Whole days from creation to each settlement date. Uses the message's own dates, never the clock. */
function gaps(context: RuleContext): { node: XmlNode; days: number }[] {
  const createdNode = child(context.header, "CreDtTm");
  const created = createdNode && parseDateTime(trimmed(createdNode));
  if (!created) return [];
  return settlementDates(context).flatMap((node) => {
    const settles = parseDate(trimmed(node));
    return settles ? [{ node, days: dayNumber(settles) - dayNumber(created) }] : [];
  });
}

export const dateRules: Rule[] = [
  {
    id: "DATE-001",
    title: "Creation date and time is not valid",
    severity: "error",
    basis: "schema",
    allowedFixes: ["correct_value"],
    check({ header }) {
      const node = child(header, "CreDtTm");
      if (!node || parseDateTime(trimmed(node))) return [];
      return [{
        node,
        description: `"${node.text}" is not a valid date and time. Use a real date in the form YYYY-MM-DDThh:mm:ss, with an optional time zone.`,
        facts: { element: "CreDtTm", expectedFormat: "YYYY-MM-DDThh:mm:ss" },
      }];
    },
  },
  {
    id: "DATE-002",
    title: "Settlement date is not valid",
    severity: "error",
    basis: "schema",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check(context) {
      return settlementDates(context)
        .filter((node) => !parseDate(trimmed(node)))
        .map((node): Hit => ({
          node,
          description: `"${node.text}" is not a real calendar date in the form YYYY-MM-DD.`,
          facts: { element: "IntrBkSttlmDt", expectedFormat: "YYYY-MM-DD" },
        }));
    },
  },
  {
    id: "DATE-003",
    title: "Settlement date is missing",
    severity: "error",
    basis: "guide",
    allowedFixes: ["add_element", "confirm_with_sender"],
    check({ header, transactions }) {
      if (child(header, "IntrBkSttlmDt")) return [];
      return transactions
        .filter((tx) => !child(tx, "IntrBkSttlmDt"))
        .map((tx): Hit => ({
          node: tx,
          path: `${tx.path}/IntrBkSttlmDt`,
          description:
            "There is no IntrBkSttlmDt in the group header or in this transaction. One of them must have it.",
          facts: { missingElement: "IntrBkSttlmDt", allowedIn: "GrpHdr or CdtTrfTxInf" },
        }));
    },
  },
  {
    id: "DATE-004",
    title: "Settlement date is given twice",
    severity: "error",
    basis: "guide",
    allowedFixes: ["remove_element", "confirm_with_sender"],
    check({ header, transactions }) {
      if (!child(header, "IntrBkSttlmDt")) return [];
      return transactions
        .map((tx) => child(tx, "IntrBkSttlmDt"))
        .filter((node) => node !== undefined)
        .map((node): Hit => ({
          node,
          description:
            "IntrBkSttlmDt is in the group header, so it must not also appear in a transaction.",
          facts: { element: "IntrBkSttlmDt", alsoPresentIn: "GrpHdr" },
        }));
    },
  },
  {
    id: "DATE-005",
    title: "Settlement date is before the creation date",
    severity: "warning",
    basis: "policy",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check(context) {
      return gaps(context)
        .filter(({ days }) => days < 0)
        .map(({ node, days }): Hit => ({
          node,
          description: `Settlement is ${-days} day(s) before the message was created.`,
          facts: { element: "IntrBkSttlmDt", daysBeforeCreation: -days },
        }));
    },
  },
  {
    id: "DATE-006",
    title: "Settlement date is unusually far ahead",
    severity: "warning",
    basis: "policy",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check(context) {
      return gaps(context)
        .filter(({ days }) => days > MAX_DAYS_AHEAD)
        .map(({ node, days }): Hit => ({
          node,
          description: `Settlement is ${days} days after the message was created. PayTriage warns above ${MAX_DAYS_AHEAD}.`,
          facts: { element: "IntrBkSttlmDt", daysAhead: days, warnAbove: MAX_DAYS_AHEAD },
        }));
    },
  },
];
