import { describe, expect, it } from "vitest";
import { cut, precision, recall } from "../src/metrics";

// 10 defects are present. The validator reports 9 problems: 8 are real and 1 is a false alarm. It misses 2.
const example = { truePositives: 8, falsePositives: 1, falseNegatives: 2 };

describe("precision", () => {
  it("is the share of reports that were right", () => {
    expect(precision(example)).toBe(8 / 9);
  });
  it("ignores missed defects", () => {
    expect(precision({ ...example, falseNegatives: 100 })).toBe(8 / 9);
  });
  it("is null, not zero, when nothing was reported", () => {
    expect(precision({ truePositives: 0, falsePositives: 0, falseNegatives: 5 })).toBeNull();
  });
});

describe("recall", () => {
  it("is the share of defects that were found", () => {
    expect(recall(example)).toBe(8 / 10);
  });
  it("ignores false alarms", () => {
    expect(recall({ ...example, falsePositives: 100 })).toBe(8 / 10);
  });
  it("is null, not zero, when there was nothing to find", () => {
    expect(recall({ truePositives: 0, falsePositives: 5, falseNegatives: 0 })).toBeNull();
  });
});

describe("cut", () => {
  it("never rounds up", () => {
    expect([cut(99.99, 1), cut(4.666, 2), cut(29, 0), cut(0.29 * 100, 0), cut(null, 1)]).toEqual(["99.9", "4.66", "29", "29", "n/a"]);
  });
});
