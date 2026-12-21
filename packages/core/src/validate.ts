import { DEFAULT_LIMITS, parseXml, type ParseFailure, type ParseLimits } from "./parser";
import { accountRules } from "./rules/accounts";
import { amountRules } from "./rules/amounts";
import { chargeAndIdRules } from "./rules/charges-and-ids";
import { dateRules } from "./rules/dates";
import { mandatoryRules } from "./rules/mandatory";
import { structureRules } from "./rules/structure";
import { MESSAGE, NAMESPACE } from "./structure";
import { child, children } from "./tree";
import type { Finding, Hit, Rule, RuleInfo, XmlNode } from "./types";

/** Rules that need a parsed pacs.008 message. */
const MESSAGE_RULES: readonly Rule[] = [
  ...structureRules,
  ...mandatoryRules,
  ...accountRules,
  ...amountRules,
  ...dateRules,
  ...chargeAndIdRules,
];

/** Checks made before the message rules can run. */
const GATES = {
  malformed: {
    id: "PARSE-001",
    title: "XML is not well formed",
    severity: "error",
    basis: "policy",
    allowedFixes: ["restructure", "confirm_with_sender"],
  },
  doctype: {
    id: "PARSE-002",
    title: "DOCTYPE is not accepted",
    severity: "error",
    basis: "policy",
    allowedFixes: ["remove_element"],
  },
  too_large: {
    id: "PARSE-003",
    title: "Message is too large",
    severity: "error",
    basis: "policy",
    allowedFixes: ["restructure"],
  },
  too_complex: {
    id: "PARSE-004",
    title: "Message is too deeply nested or has too many elements",
    severity: "error",
    basis: "policy",
    allowedFixes: ["restructure"],
  },
  namespace: {
    id: "STR-001",
    title: "Not a supported message version",
    severity: "error",
    basis: "policy",
    allowedFixes: ["correct_value", "confirm_with_sender"],
  },
  message: {
    id: "STR-002",
    title: "Not a customer credit transfer",
    severity: "error",
    basis: "schema",
    allowedFixes: ["restructure", "confirm_with_sender"],
  },
} as const satisfies Record<string, RuleInfo>;

export const RULES: readonly RuleInfo[] = [...Object.values(GATES), ...MESSAGE_RULES];

export interface ValidateOptions {
  readonly seenMessageIds?: Iterable<string>;
  readonly limits?: ParseLimits;
}

/**
 * The only function that creates findings. Same input, same output:
 * no network, no clock, no randomness.
 */
export function validate(xml: string, options: ValidateOptions = {}): Finding[] {
  const parsed = parseXml(xml, options.limits ?? DEFAULT_LIMITS);
  if (!parsed.ok) return number([[GATES[parsed.failure.kind], describeFailure(parsed.failure)]]);

  const { root } = parsed;
  const found: [RuleInfo, Hit][] = [];

  if (root.name !== "Document" || root.namespace !== NAMESPACE) {
    found.push([GATES.namespace, {
      node: root,
      description:
        root.name === "Document"
          ? `The namespace is "${root.namespace}". PayTriage supports ${NAMESPACE}.`
          : `The first element is ${root.name}. PayTriage expects Document.`,
      facts: { supportedVersion: "pacs.008.001.08" },
    }]);
  }

  const message = child(root, MESSAGE);
  if (!message) {
    found.push([GATES.message, {
      node: root,
      path: `${root.path}/${MESSAGE}`,
      description: `${MESSAGE} is missing, so this is not a pacs.008 message.`,
      facts: { missingElement: MESSAGE },
    }]);
    return number(found);
  }

  const context = {
    document: root,
    message,
    header: child(message, "GrpHdr"),
    transactions: children(message, "CdtTrfTxInf"),
    seenMessageIds: new Set(options.seenMessageIds),
  };
  for (const rule of MESSAGE_RULES) {
    for (const hit of rule.check(context)) found.push([rule, hit]);
  }
  return number(found);
}

/** Sorts by position in the document, then gives each finding its ID. */
function number(found: [RuleInfo, Hit][]): Finding[] {
  const counts = new Map<string, number>();
  return found
    .toSorted(([ruleA, a], [ruleB, b]) => a.node.line - b.node.line || compare(ruleA.id, ruleB.id))
    .map(([rule, hit]) => {
      const count = (counts.get(rule.id) ?? 0) + 1;
      counts.set(rule.id, count);
      return {
        id: `${rule.id}#${count}`,
        ruleId: rule.id,
        title: rule.title,
        severity: hit.severity ?? rule.severity,
        path: hit.path ?? hit.node.path,
        line: hit.node.line,
        description: hit.description,
        facts: hit.facts ?? {},
        allowedFixes: rule.allowedFixes,
      };
    });
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function describeFailure(failure: ParseFailure): Hit {
  const at = (description: string, facts: Hit["facts"] = {}): Hit => ({
    node: placeholder(failure.line),
    description,
    facts,
  });
  switch (failure.kind) {
    case "malformed":
      return at(`The XML cannot be read. The parser stopped here: ${failure.detail}`);
    case "doctype":
      return at("The message has a DOCTYPE. PayTriage rejects these because they can carry attacks.");
    case "too_large":
      return at(`The message is ${failure.bytes} bytes. The limit is ${failure.limit}.`, {
        limitBytes: failure.limit,
      });
    case "too_complex":
      return at(
        failure.measure === "depth"
          ? `Elements are nested more than ${failure.limit} levels deep.`
          : `The message has more than ${failure.limit} elements.`,
        { measure: failure.measure, limit: failure.limit },
      );
  }
}

/** Parse failures have no tree, so they point at the document as a whole. */
function placeholder(line: number): XmlNode {
  return { name: "", namespace: "", attributes: {}, children: [], text: "", line, path: "/" };
}
