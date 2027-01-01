/**
 * Reading a long list again without losing the person's place (M5-08): a refresh on coming back reads page after page
 * until it holds as many rows as were on screen. The next page loads as the person nears the end.
 */
import { useEffect, useRef, useState } from "react";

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

/**
 * The one rule for a page that comes in late: it is added only as the next one, under the end of the list it was asked
 * for. Where the list ends somewhere else by now, what is held stays as it is and the page is asked for again there.
 */
export const addNext = <L, C>(held: L, end: C, asked: C, add: (held: L) => L): L => (end === asked ? add(held) : held);

/**
 * The next page of a list. `loadMore` is the button's; `nearEnd` is the list's, and asks once for each place reached,
 * so a failed page is not asked for again and again (the button still is). `more` is for the end the list has now: a slow
 * page of an end it no longer has does not hold it up.
 */
export function useMore<C>(cursor: C | null | undefined, load: (cursor: C) => Promise<void>, onError: (e: unknown) => void) {
  const [busy, setBusy] = useState<readonly string[]>([]);
  const going = useRef(new Set<string>());
  const tried = useRef<string | null>(null);
  // Another end of the list (a page was added, or a refresh gave fewer): the list may ask by itself again.
  useEffect(() => { tried.current = null; }, [cursor]);
  const loadMore = async () => {
    if (cursor === null || cursor === undefined || going.current.has(String(cursor))) return;
    const asked = String(cursor);
    going.current.add(asked);
    tried.current = asked;
    setBusy((b) => [...b, asked]);
    try {
      await load(cursor);
    } catch (e) {
      onError(e);
    } finally {
      going.current.delete(asked);
      setBusy((b) => b.filter((x) => x !== asked));
    }
  };
  const nearEnd = () => {
    if (tried.current !== String(cursor)) void loadMore();
  };
  return { more: busy.includes(String(cursor)), loadMore, nearEnd };
}
