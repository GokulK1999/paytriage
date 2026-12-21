import { KNOWN_ELEMENTS, STRUCTURE } from "../structure";
import type { Hit, Rule, XmlNode } from "../types";

/** Calls `visit` for every element whose allowed children we model. */
function eachModelled(
  message: XmlNode,
  visit: (node: XmlNode, allowed: readonly string[]) => void,
): void {
  const walk = (node: XmlNode, key: string): void => {
    const allowed = STRUCTURE.get(key);
    if (!allowed) return;
    visit(node, allowed);
    for (const next of node.children) walk(next, key ? `${key}/${next.name}` : next.name);
  };
  walk(message, "");
}

export const structureRules: Rule[] = [
  {
    id: "STR-003",
    title: "Unknown element",
    severity: "error",
    basis: "schema",
    allowedFixes: ["remove_element", "correct_value", "restructure"],
    check({ message }) {
      const hits: Hit[] = [];
      eachModelled(message, (node, allowed) => {
        for (const child of node.children) {
          const known = allowed.includes(child.name);
          if (known && child.namespace === node.namespace) continue;
          hits.push({
            node: child,
            description: known
              ? `${child.name} uses a different namespace from its parent ${node.name}.`
              : `${child.name} is not allowed inside ${node.name} in this message version.`,
            facts: {
              parent: node.name,
              element: KNOWN_ELEMENTS.has(child.name) ? child.name : "unrecognised name",
            },
          });
        }
      });
      return hits;
    },
  },
  {
    id: "STR-004",
    title: "Elements out of order",
    severity: "error",
    basis: "schema",
    allowedFixes: ["restructure"],
    check({ message }) {
      const hits: Hit[] = [];
      eachModelled(message, (node, allowed) => {
        let highest = -1;
        for (const child of node.children) {
          const position = allowed.indexOf(child.name);
          if (position === -1) continue;
          if (position < highest) {
            const before = allowed[highest] ?? "";
            hits.push({
              node: child,
              description: `${child.name} must come before ${before} inside ${node.name}.`,
              facts: { parent: node.name, element: child.name, mustComeBefore: before },
            });
            return; // One report per parent. Later ones are usually the same mistake.
          }
          highest = position;
        }
      });
      return hits;
    },
  },
];
