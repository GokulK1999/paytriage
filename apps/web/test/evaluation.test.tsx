// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Summary } from "../../../eval/src/summary-types";
import { Evaluation } from "../src/pages/Evaluation";

afterEach(cleanup);

const all = { ruleId: "all", examples: 10, truePositives: 9, falsePositives: 0, falseNegatives: 1, precision: 1, recall: 0.9 };
const covered = { ...all, ruleId: "covered", examples: 9, falseNegatives: 0, recall: 1 };
const partial: Summary = {
  generatedAt: "2026-01-02T00:00:00Z",
  seed: 1,
  promptVersion: "v1",
  caseIds: ["case-001", "case-002", "case-003"],
  firstAnswerAt: "2026-01-01T10:00:00Z",
  lastAnswerAt: "2026-01-02T10:00:00Z",
  complete: false,
  validator: { cases: 12, overall: all, covered, validMessages: { total: 2, wronglyReported: 0 }, byRule: [], mistakes: [] },
  models: [
    {
      model: "test/a:free", answered: 2, planned: 3, readable: 2, accepted: 1, problems: {}, medianSeconds: 5.99, failedCalls: 0,
      answers: [
        { caseId: "case-001", outcome: "accepted", seconds: 2 },
        { caseId: "case-002", outcome: "unsupported_term", seconds: 9.98 },
      ],
    },
  ],
  judge: null,
};

describe("Evaluation", () => {
  it("labels partial results and says what is missing", () => {
    render(<Evaluation summary={partial} />);
    expect(screen.getByText("Partial results.")).toBeTruthy();
    expect(screen.getByText("1 of 2 passed, 1 still to run")).toBeTruthy();
    expect(screen.getByText("The judge has not graded any answers yet.")).toBeTruthy();
    expect(screen.getByText(/collected from 1 January 2026 to 2 January 2026/)).toBeTruthy();
  });
  it("cuts numbers and never rounds them up", () => {
    render(<Evaluation summary={partial} />);
    expect(screen.getByText("Median 5.9 seconds")).toBeTruthy();
    const row = screen.getByText("case-002").closest("tr");
    expect(row && within(row).getByText(/Rejected: used a term it was not given/).textContent).toContain("9.9 s");
  });
  it("shows the judge's grades, including those for the standard text", () => {
    const judge = { model: "other/judge:free", version: "j1", unusable: 1, rows: [{ source: "template", graded: 2, faithful: 4.999, clear: null, useful: 3 }] };
    render(<Evaluation summary={{ ...partial, complete: true, judge }} />);
    expect(screen.queryByText("Partial results.")).toBeNull();
    const row = screen.getByText("Standard text").closest("tr");
    expect(row?.textContent).toContain("4.99");
    expect(row?.textContent).toContain("n/a");
    expect(screen.getByText(/1 of its answers could not be used/)).toBeTruthy();
  });
});
