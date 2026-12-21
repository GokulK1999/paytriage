import { IBAN_LENGTHS } from "../reference/iban-lengths";
import { descendants } from "../tree";
import type { Hit, Rule, RuleContext, XmlNode } from "../types";
import { ibanRemainder } from "../values";

const IBAN_SHAPE = /^[A-Z]{2}[0-9]{2}[a-zA-Z0-9]{1,30}$/;
const BIC_SHAPE = /^[A-Z0-9]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/;

const ibans = ({ message }: RuleContext): XmlNode[] => descendants(message, new Set(["IBAN"]));
const hasShape = (node: XmlNode): boolean => IBAN_SHAPE.test(node.text);
const expectedLength = (node: XmlNode): number | undefined =>
  IBAN_LENGTHS.get(node.text.slice(0, 2));

/** Each IBAN gets at most one finding: shape first, then length, then checksum. */
export const accountRules: Rule[] = [
  {
    id: "ACCT-001",
    title: "IBAN has invalid characters or shape",
    severity: "error",
    basis: "schema",
    allowedFixes: ["confirm_with_sender"],
    check(context) {
      return ibans(context)
        .filter((node) => !hasShape(node))
        .map((node): Hit => ({
          node,
          description:
            "The IBAN must be two capital letters, two digits, then 1 to 30 letters or digits, with no spaces.",
          facts: { lengthFound: node.text.length, containsSpace: /\s/.test(node.text) ? "yes" : "no" },
        }));
    },
  },
  {
    id: "ACCT-002",
    title: "IBAN length is wrong for its country",
    severity: "error",
    basis: "reference",
    allowedFixes: ["confirm_with_sender"],
    check(context) {
      return ibans(context).flatMap((node): Hit[] => {
        if (!hasShape(node)) return [];
        const country = node.text.slice(0, 2);
        const expected = expectedLength(node);
        if (expected === undefined) {
          return [{
            node,
            description: `The IBAN starts with ${country}, which is not in the IBAN country list we use.`,
            facts: { country, lengthFound: node.text.length },
          }];
        }
        if (node.text.length === expected) return [];
        return [{
          node,
          description: `An IBAN starting with ${country} must have ${expected} characters. This one has ${node.text.length}.`,
          facts: { country, lengthFound: node.text.length, lengthExpected: expected },
        }];
      });
    },
  },
  {
    id: "ACCT-003",
    title: "IBAN fails its checksum",
    severity: "error",
    basis: "reference",
    allowedFixes: ["confirm_with_sender"],
    check(context) {
      return ibans(context)
        .filter((node) => hasShape(node) && expectedLength(node) === node.text.length)
        .filter((node) => ibanRemainder(node.text) !== 1)
        .map((node): Hit => ({
          node,
          description:
            "The IBAN fails the mod-97 checksum, so at least one character is wrong. The checksum cannot say which one.",
          facts: { country: node.text.slice(0, 2), checksum: "mod-97" },
        }));
    },
  },
  {
    id: "BIC-001",
    title: "BIC is not valid",
    severity: "error",
    basis: "schema",
    allowedFixes: ["correct_value", "confirm_with_sender"],
    check({ message }) {
      return descendants(message, new Set(["BICFI", "AnyBIC"]))
        .filter((node) => !BIC_SHAPE.test(node.text))
        .map((node): Hit => ({
          node,
          description: `"${node.text}" is not a valid BIC. It must have 8 or 11 characters: four letters or digits, a two-letter country code, two letters or digits, and an optional three-character branch.`,
          facts: { lengthFound: node.text.length, lengthsAllowed: "8 or 11" },
        }));
    },
  },
];
