export type Severity = "error" | "warning";

/** Where a rule comes from. See docs/RULES.md. */
export type Basis = "schema" | "guide" | "reference" | "policy";

export type FixKind =
  | "correct_value"
  | "add_element"
  | "remove_element"
  | "restructure"
  | "confirm_with_sender";

/**
 * Values that are safe to send to a language model: element names we know, codes,
 * counts and lengths. Never names, account numbers, amounts or free text.
 */
export type Facts = Readonly<Record<string, string | number>>;

export interface Finding {
  /** Rule ID plus its order in the document, for example "AMT-003#1". */
  readonly id: string;
  readonly ruleId: string;
  readonly title: string;
  readonly severity: Severity;
  /** XPath of the element. For a missing element, the path where it should be. */
  readonly path: string;
  /** 1-based. For a missing element, the line of its parent. */
  readonly line: number;
  /** Written by the rule. May quote the message, so it is shown to the user but never sent to a model. */
  readonly description: string;
  readonly facts: Facts;
  readonly allowedFixes: readonly FixKind[];
}

export interface XmlNode {
  readonly name: string;
  readonly namespace: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: readonly XmlNode[];
  /** Direct text content, exactly as written. */
  readonly text: string;
  readonly line: number;
  readonly path: string;
}

export interface Hit {
  readonly node: XmlNode;
  /** Set when the problem is a missing child of `node`. */
  readonly path?: string;
  readonly description: string;
  readonly facts?: Facts;
  /** Overrides the rule's severity for this hit. */
  readonly severity?: Severity;
}

export interface RuleContext {
  readonly document: XmlNode;
  readonly message: XmlNode;
  readonly header: XmlNode | undefined;
  readonly transactions: readonly XmlNode[];
  readonly seenMessageIds: ReadonlySet<string>;
}

export interface RuleInfo {
  readonly id: string;
  readonly title: string;
  readonly severity: Severity;
  readonly basis: Basis;
  readonly allowedFixes: readonly FixKind[];
}

export interface Rule extends RuleInfo {
  check(context: RuleContext): Hit[];
}
