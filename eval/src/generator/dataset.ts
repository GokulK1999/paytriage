import { DEFECTS, GAPS, type Defect, type Label } from "./defects";
import { randomDraft, render } from "./draft";
import { NEAR_MISSES } from "./near-misses";
import { Random } from "./random";

export const SEED = 20022;

export interface Case {
  readonly id: string;
  readonly kind: "valid" | "near_miss" | "single" | "several" | "gap";
  readonly note: string;
  readonly seenMessageIds: readonly string[];
  readonly expected: readonly Label[];
  readonly xml: string;
}

/** 100 cases: 8 valid, 12 near misses, 60 with one defect, 12 with several, 8 the rules do not cover. */
export function generateDataset(seed = SEED): Case[] {
  const random = new Random(seed);
  const cases: Case[] = [];

  const add = (kind: Case["kind"], note: string, transactions: number, build: (draft: ReturnType<typeof randomDraft>) => Label[]) => {
    const id = `case-${String(cases.length + 1).padStart(3, "0")}`;
    const draft = randomDraft(random, `MSG-${id.slice(5)}`, transactions);
    const expected = build(draft);
    const xml = render(draft);
    cases.push({ id, kind, note, seenMessageIds: draft.seenMessageIds, expected, xml });
  };
  const addSingle = (kind: "single" | "gap", defect: Defect) => {
    const transactions = random.integer(defect.minTransactions ?? 1, 3);
    add(kind, defect.target, transactions, (draft) =>
      defect.apply(draft, random.integer(0, transactions - 1), random),
    );
  };

  for (let i = 0; i < 8; i += 1) add("valid", "ordinary message", random.integer(1, 3), () => []);
  for (const { name, apply } of NEAR_MISSES) {
    add("near_miss", name, random.integer(1, 3), (draft) => {
      apply(draft);
      return [];
    });
  }

  // Every defect once, then more chosen at random.
  const singles = [...DEFECTS, ...random.shuffle(DEFECTS).slice(0, 60 - DEFECTS.length)];
  for (const defect of singles) addSingle("single", defect);

  const inTransaction = DEFECTS.filter((defect) => defect.scope === "transaction");
  const inHeader = DEFECTS.filter((defect) => defect.scope === "header");
  for (let i = 0; i < 12; i += 1) {
    const chosen = random.shuffle(inTransaction).slice(0, random.integer(2, 3));
    const header = random.next() < 0.5 ? [random.pick(inHeader)] : [];
    add("several", [...header, ...chosen].map((defect) => defect.target).join(", "), 3, (draft) => [
      ...header.flatMap((defect) => defect.apply(draft, 0, random)),
      // Each defect gets its own transaction, so they cannot interfere.
      ...chosen.flatMap((defect, index) => defect.apply(draft, index, random)),
    ]);
  }

  for (const defect of [...GAPS, ...GAPS]) addSingle("gap", defect);
  return cases;
}

/** The 30 cases the models are tested on: 20 different single defects, then 10 with several. */
export function modelCases(cases: readonly Case[]): Case[] {
  const seen = new Set<string>();
  const singles = new Random(SEED).shuffle(cases).filter(({ kind, note }) => {
    // A file that cannot be parsed gives a model nothing specific to explain.
    if (kind !== "single" || note.startsWith("PARSE") || seen.has(note)) return false;
    seen.add(note);
    return true;
  });
  const several = cases.filter(({ kind }) => kind === "several");
  return [...singles.slice(0, 20), ...several.slice(0, 10)].toSorted((a, b) => (a.id < b.id ? -1 : 1));
}
