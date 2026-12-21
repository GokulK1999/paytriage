export interface Counts {
  /** Labelled defects that were reported. */
  readonly truePositives: number;
  /** Reports with no matching label. */
  readonly falsePositives: number;
  /** Labelled defects that were not reported. */
  readonly falseNegatives: number;
}

/** Of everything reported, how much was right? null when nothing was reported. */
export function precision(counts: Counts): number | null {
  const reported = counts.truePositives + counts.falsePositives;
  return reported === 0 ? null : counts.truePositives / reported;
}

/** Of everything that was wrong, how much was found? null when there was nothing to find. */
export function recall(counts: Counts): number | null {
  const existed = counts.truePositives + counts.falseNegatives;
  return existed === 0 ? null : counts.truePositives / existed;
}

/** Cuts extra decimals off instead of rounding, so a reported number is never better than the real one. */
export function cut(value: number | null, decimals: number): string {
  if (value === null) return "n/a";
  const scale = 10 ** decimals;
  // The small addition undoes binary error, so that 0.29 * 100 gives 29 and not 28.
  return (Math.floor(value * scale + 1e-9) / scale).toFixed(decimals);
}
