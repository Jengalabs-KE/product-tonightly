/**
 * Reading a long list again without losing the person's place (M5-08): a refresh on coming back reads page after page
 * until it holds as many rows as were on screen.
 */

/** Enough for anything a person scrolls through; past it, the rest loads again near the end. */
export const AGAIN_PAGES = 20;

export async function readUpTo<P, C>(
  read: (cursor: C | undefined) => Promise<P>,
  nextOf: (page: P) => C | null | undefined,
  rowsOf: (page: P) => number,
  join: (so: P, next: P) => P,
  have: number,
): Promise<P> {
  let got: P = await read(undefined);
  for (let n = 1; n < AGAIN_PAGES && rowsOf(got) < have; n++) {
    const next = nextOf(got);
    if (next === null || next === undefined) break;
    got = join(got, await read(next));
  }
  return got;
}

/** The rows of `more` that are not in `rows` yet, added below. */
export function addNew<T extends { id: string }>(rows: readonly T[], more: readonly T[]): T[] {
  const ids = new Set(rows.map((r) => r.id));
  return [...rows, ...more.filter((r) => !ids.has(r.id))];
}
