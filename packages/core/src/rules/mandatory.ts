import { child } from "../tree";
import type { Hit, Rule, XmlNode } from "../types";

function missing(parent: XmlNode, name: string): Hit {
  return {
    node: parent,
    path: `${parent.path}/${name}`,
    description: `${name} is missing from ${parent.name}.`,
    facts: { parent: parent.name, missingElement: name },
  };
}

/** Checks a nested field and reports only the outermost missing part. */
function requireField(parent: XmlNode, ...names: string[]): Hit[] {
  let current = parent;
  for (const name of names) {
    const next = child(current, name);
    if (!next) return [missing(current, name)];
    current = next;
  }
  return [];
}

export const mandatoryRules: Rule[] = [
  {
    id: "MAND-001",
    title: "Missing group header field",
    severity: "error",
    basis: "schema",
    allowedFixes: ["add_element"],
    check({ message, header }) {
      if (!header) return [missing(message, "GrpHdr")];
      return [
        ...requireField(header, "MsgId"),
        ...requireField(header, "CreDtTm"),
        ...requireField(header, "NbOfTxs"),
        ...requireField(header, "SttlmInf", "SttlmMtd"),
      ];
    },
  },
  {
    id: "MAND-002",
    title: "Missing transaction field",
    severity: "error",
    basis: "schema",
    allowedFixes: ["add_element", "confirm_with_sender"],
    check({ message, transactions }) {
      if (transactions.length === 0) return [missing(message, "CdtTrfTxInf")];
      return transactions.flatMap((tx) => [
        ...requireField(tx, "PmtId", "EndToEndId"),
        ...requireField(tx, "IntrBkSttlmAmt"),
        ...requireField(tx, "ChrgBr"),
      ]);
    },
  },
  {
    id: "MAND-003",
    title: "Missing party or agent",
    severity: "error",
    basis: "schema",
    allowedFixes: ["add_element", "confirm_with_sender"],
    check({ transactions }) {
      return transactions.flatMap((tx) =>
        ["Dbtr", "DbtrAgt", "CdtrAgt", "Cdtr"].flatMap((name) => requireField(tx, name)),
      );
    },
  },
];
