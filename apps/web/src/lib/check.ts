import { parseXml, validate, type Finding, type XmlNode } from "@paytriage/core";

/** The result of checking one message. Everything on the workbench is about one of these. */
export interface Check {
  readonly xml: string;
  /** The history that was used, so that the API can repeat exactly the same check. */
  readonly seenMessageIds: readonly string[];
  readonly messageId: string | undefined;
  readonly findings: readonly Finding[];
}

/** Runs in the browser. Nothing is sent anywhere. */
export function checkMessage(xml: string, seenMessageIds: readonly string[]): Check {
  return { xml, seenMessageIds, messageId: messageIdOf(xml), findings: validate(xml, { seenMessageIds }) };
}

function messageIdOf(xml: string): string | undefined {
  const parsed = parseXml(xml);
  if (!parsed.ok) return undefined;
  let node: XmlNode | undefined = parsed.root;
  for (const name of ["FIToFICstmrCdtTrf", "GrpHdr", "MsgId"]) {
    node = node?.children.find((child) => child.name === name);
  }
  return node?.text.trim() || undefined;
}
