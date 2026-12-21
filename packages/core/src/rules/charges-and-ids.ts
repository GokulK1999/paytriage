import { child, children } from "../tree";
import type { Hit, Rule } from "../types";
import { safeCode } from "../values";

const CHARGE_BEARERS = ["DEBT", "CRED", "SHAR", "SLEV"];
const SETTLEMENT_METHODS = ["INDA", "INGA", "COVE", "CLRG"];
const UETR_SHAPE = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const MAX_ID_LENGTH = 35;

export const chargeAndIdRules: Rule[] = [
  {
    id: "CHG-001",
    title: "Charge bearer code is not valid",
    severity: "error",
    basis: "schema",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check({ transactions }) {
      return transactions.flatMap((tx): Hit[] => {
        const node = child(tx, "ChrgBr");
        if (!node || CHARGE_BEARERS.includes(node.text)) return [];
        return [{
          node,
          description: `"${node.text}" is not a charge bearer code. Use ${CHARGE_BEARERS.join(", ")}.`,
          facts: { valueFound: safeCode(node.text), valuesAllowed: CHARGE_BEARERS.join(", ") },
        }];
      });
    },
  },
  {
    id: "CHG-002",
    title: "Charges information is missing",
    severity: "error",
    basis: "guide",
    allowedFixes: ["add_element", "confirm_with_sender"],
    check({ transactions }) {
      return transactions
        .filter((tx) => child(tx, "ChrgBr")?.text === "CRED" && !child(tx, "ChrgsInf"))
        .map((tx): Hit => ({
          node: child(tx, "ChrgBr") ?? tx,
          path: `${tx.path}/ChrgsInf`,
          description: "ChrgBr is CRED, so at least one ChrgsInf must be present.",
          facts: { missingElement: "ChrgsInf", chargeBearer: "CRED" },
        }));
    },
  },
  {
    id: "CHG-003",
    title: "Instructed amount is missing",
    severity: "error",
    basis: "guide",
    allowedFixes: ["add_element", "confirm_with_sender"],
    check({ transactions }) {
      return transactions
        .filter((tx) => children(tx, "ChrgsInf").length > 0 && !child(tx, "InstdAmt"))
        .map((tx): Hit => ({
          node: child(tx, "ChrgsInf") ?? tx,
          path: `${tx.path}/InstdAmt`,
          description: "ChrgsInf is present, so InstdAmt must be present too.",
          facts: { missingElement: "InstdAmt", becauseOf: "ChrgsInf" },
        }));
    },
  },
  {
    id: "STTL-001",
    title: "Settlement method code is not valid",
    severity: "error",
    basis: "schema",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check({ header }) {
      const node = child(child(header, "SttlmInf"), "SttlmMtd");
      if (!node || SETTLEMENT_METHODS.includes(node.text)) return [];
      return [{
        node,
        description: `"${node.text}" is not a settlement method code. Use ${SETTLEMENT_METHODS.join(", ")}.`,
        facts: { valueFound: safeCode(node.text), valuesAllowed: SETTLEMENT_METHODS.join(", ") },
      }];
    },
  },
  {
    id: "ID-001",
    title: "Message ID is empty or too long",
    severity: "error",
    basis: "schema",
    allowedFixes: ["correct_value"],
    check({ header }) {
      const node = child(header, "MsgId");
      if (!node) return [];
      const length = [...node.text].length;
      if (length >= 1 && length <= MAX_ID_LENGTH) return [];
      return [{
        node,
        description: `MsgId has ${length} characters. It must have 1 to ${MAX_ID_LENGTH}.`,
        facts: { element: "MsgId", lengthFound: length, lengthMaximum: MAX_ID_LENGTH },
      }];
    },
  },
  {
    id: "ID-002",
    title: "UETR is not valid",
    severity: "error",
    basis: "schema",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check({ transactions }) {
      return transactions.flatMap((tx): Hit[] => {
        const node = child(child(tx, "PmtId"), "UETR");
        if (!node || UETR_SHAPE.test(node.text)) return [];
        const onlyCase = UETR_SHAPE.test(node.text.toLowerCase());
        return [{
          node,
          description: onlyCase
            ? "The UETR uses capital letters. The schema allows only lowercase."
            : "The UETR is not a version 4 UUID.",
          facts: { element: "UETR", problem: onlyCase ? "capital letters" : "not a version 4 UUID" },
        }];
      });
    },
  },
  {
    id: "ID-003",
    title: "UETR is repeated",
    severity: "error",
    basis: "policy",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check({ transactions }) {
      const seen = new Set<string>();
      return transactions.flatMap((tx): Hit[] => {
        const node = child(child(tx, "PmtId"), "UETR");
        if (!node || !UETR_SHAPE.test(node.text)) return [];
        if (!seen.has(node.text)) {
          seen.add(node.text);
          return [];
        }
        return [{
          node,
          description: "Another transaction in this message already uses this UETR.",
          facts: { element: "UETR" },
        }];
      });
    },
  },
  {
    id: "DUP-001",
    title: "Message ID was already used",
    severity: "error",
    basis: "policy",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check({ header, seenMessageIds }) {
      const node = child(header, "MsgId");
      if (!node || !seenMessageIds.has(node.text)) return [];
      return [{
        node,
        description: "This MsgId is in the list of messages already seen. It may be a duplicate.",
        facts: { element: "MsgId" },
      }];
    },
  },
];
