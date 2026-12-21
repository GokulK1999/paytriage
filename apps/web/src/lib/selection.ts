/**
 * Moving through the findings with the keyboard. `ids` are the rows as they are shown,
 * after sorting and filtering. Both functions stop at the ends of the list.
 */

/** The row above. With nothing selected, starts at the bottom. */
export function previousId(ids: readonly string[], current: string | undefined): string | undefined {
  const index = current === undefined ? -1 : ids.indexOf(current);
  if (index === -1) return ids[ids.length - 1];
  return ids[Math.max(index - 1, 0)];
}

/** The row below. With nothing selected, starts at the top. */
export function nextId(ids: readonly string[], current: string | undefined): string | undefined {
  const index = current === undefined ? -1 : ids.indexOf(current);
  if (index === -1) return ids[0];
  return ids[Math.min(index + 1, ids.length - 1)];
}
