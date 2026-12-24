// pb7 web: rules behind the v3 Takes feed and "Your Take is up". Same rules as the phone (apps/mobile/src/features/
// takes/Feed.tsx). Only our own members' Takes show: never a scraped reviewer's name or photo (decision 46).
import { tapReaction } from "../../_lib/takes";
import type { Take } from "./takes";

/** Undo after posting stays open this long (v3 `take-posted`). */
export const UNDO_MS = 10_000;
export const undoOpen = (postedAt: number, now: number): boolean => now - postedAt < UNDO_MS;

export type FeedRow = {
  take: Take;
  where?: string;
  /** The place or event name is still on its way: the card holds room for it. */
  naming?: boolean;
};
export type Seg = "friends" | "near" | "yours";

/** Friends' Takes from the Seen feed: its Take items only (visits stay on Seen), with the place or event name. */
export function friendTakes(feed: { items: ReadonlyArray<{ kind: string; take?: Take; name?: string }> } | null): FeedRow[] {
  return (feed?.items ?? []).flatMap((i) => (i.kind === "take" && i.take ? [{ take: i.take, where: i.name }] : []));
}

/** The vibes on the Takes in view, each once, in the order first seen. */
export function vibesIn(takes: readonly Pick<Take, "tags">[]): string[] {
  const out: string[] = [];
  for (const t of takes) for (const v of t.tags) if (!out.includes(v)) out.push(v);
  return out;
}

export function vibeLabel(slug: string): string {
  const t = slug.replace(/[-_]+/g, " ").trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : slug;
}

export function byVibe<R extends { take: Pick<Take, "tags"> }>(rows: readonly R[], vibe: string | null): R[] {
  return vibe ? rows.filter((r) => r.take.tags.includes(vibe)) : [...rows];
}

/**
 * The kinds a feed card offers: the two everyday ones, plus any already used. The friends-only kinds need a mutual
 * follow, which the web feed does not know, so one shows only when it is already yours (so you can take it back).
 */
const FRIENDS_ONLY = ["want_to_go", "happy_you_went", "love_your_writing"];
export const CARD_KINDS = ["yummy", "helpful"] as const;
const KIND_LABEL: Record<string, string> = {
  yummy: "Yummy", helpful: "Helpful", found_it: "Thanks to you, I found this", want_to_go: "I want to go",
  happy_you_went: "Happy you went", love_your_writing: "Love your writing",
};
export type CardReaction = { kind: string; label: string; count: number; on: boolean };

export function cardReactions(t: Pick<Take, "reactions">): CardReaction[] {
  const kinds: string[] = [...CARD_KINDS];
  for (const k of Object.keys(KIND_LABEL)) {
    if (kinds.includes(k)) continue;
    const used = FRIENDS_ONLY.includes(k) ? t.reactions.mine.includes(k) : (t.reactions.counts[k] ?? 0) > 0 || t.reactions.mine.includes(k);
    if (used) kinds.push(k);
  }
  return kinds.map((k) => ({ kind: k, label: KIND_LABEL[k] ?? k, count: t.reactions.counts[k] ?? 0, on: t.reactions.mine.includes(k) }));
}

/** A page of the Seen feed, as far as the Takes feed needs it. */
export type SeenPage = Parameters<typeof friendTakes>[0] & { nextPage: number | null };
export type FriendsState = { rows: FeedRow[]; next: number | null };
/** The Seen feed mixes Takes and visits, so a page can hold no Takes. One load or tap reads on, up to this many pages. */
export const PAGES_PER_TAP = 3;
export const MORE_ERROR = "We couldn't load more Takes. Try again in a moment.";

/**
 * Reads Seen pages from `start`, adding Takes not already shown. A page with no new Takes and a next page reads on at
 * once, up to `cap` pages. `next` ends at the last page actually read. Throws if a read fails; nothing is merged then.
 */
export async function readFriendsPages(fetchPage: (page: number) => Promise<SeenPage>, start: number, have: readonly FeedRow[] = [], cap = PAGES_PER_TAP): Promise<FriendsState> {
  const rows = [...have];
  const ids = new Set(rows.map((r) => r.take.id));
  let page = start;
  let next: number | null = start;
  for (let n = 0; n < cap && next !== null; n++) {
    const f = await fetchPage(page);
    const fresh = friendTakes(f).filter((r) => !ids.has(r.take.id));
    for (const r of fresh) ids.add(r.take.id);
    rows.push(...fresh);
    next = f.nextPage;
    if (fresh.length > 0 || next === null) break;
    page = next;
  }
  return { rows, next };
}

/** More Takes: reads on from the current state; on a failed read the rows stay and the plain error line comes back. */
export async function moreFriends(cur: FriendsState, fetchPage: (page: number) => Promise<SeenPage>): Promise<{ state: FriendsState; error: string | null }> {
  if (cur.next === null) return { state: cur, error: null };
  try {
    return { state: await readFriendsPages(fetchPage, cur.next, cur.rows), error: null };
  } catch {
    return { state: cur, error: MORE_ERROR };
  }
}

/**
 * Older rows go under what is on screen now, not under what was there when they were asked for: a reaction tapped, or a
 * list read again, while they loaded stays.
 */
export function appendOlder(cur: FriendsState, older: FriendsState): FriendsState {
  const ids = new Set(cur.rows.map((r) => r.take.id));
  return { rows: [...cur.rows, ...older.rows.filter((r) => !ids.has(r.take.id))], next: older.next };
}

/** One call per Take at a time: a second run for the same id is refused while one is out, and the id frees after a failure too. */
export function idLock() {
  const out = new Set<string>();
  return {
    busy: (id: string) => out.has(id),
    async run<T>(id: string, fn: () => Promise<T>): Promise<{ ran: true; value: T } | { ran: false }> {
      if (out.has(id)) return { ran: false };
      out.add(id);
      try {
        return { ran: true, value: await fn() };
      } finally {
        out.delete(id);
      }
    },
  };
}

/** The key a Take's place or event name is looked up by. */
export const targetKey = (t: Pick<Take, "target">): string => (t.target.kind === "place" ? `place:${t.target.placeId}` : `event:${t.target.eventId}`);

/** A late place or event name fills in the cards still shown; a card that is gone stays gone. No name ends the wait. */
export function withName<R extends FeedRow>(rows: readonly R[], key: string, name: string | null): R[] {
  return rows.map((r) => (targetKey(r.take) === key ? { ...r, where: name ?? r.where, naming: false } : r));
}

/**
 * Your tap shows on the card at once; the API's own count replaces it when it answers, and a failed call puts the card
 * back as it was (M8-11, as QuickReactions does). False when it failed.
 */
export async function reactNow<R extends FeedRow>(
  call: () => Promise<Take["reactions"]>, take: Take, kind: string, update: (f: (rows: readonly R[]) => R[]) => void,
): Promise<boolean> {
  const { counts, mine } = tapReaction(take.reactions.counts, take.reactions.mine, kind);
  update((rows) => withReactions(rows, take.id, { counts, mine }));
  try {
    const answer = await call();
    update((rows) => withReactions(rows, take.id, answer));
    return true;
  } catch {
    update((rows) => withReactions(rows, take.id, take.reactions));
    return false;
  }
}

/**
 * Whether a tab is to be read now: not Near you, not one already read since the page opened, and not one that failed
 * (only "Try again" reads that again, or it would call for ever).
 */
export const needsRead = (seg: Seg, have: unknown, read: ReadonlySet<Seg>): boolean => seg !== "near" && have !== "failed" && !read.has(seg);

/** Shown over a list that came back from memory when reading it again failed. */
export const STALE = "We couldn't refresh this. It's what was here before.";

/**
 * Reads the friends' Takes again from the top, as far as they had been read (`upTo` is the old next page, null when it
 * had been read to the end), so a kept list comes back as long as it was.
 */
export async function readAgain(fetchPage: (page: number) => Promise<SeenPage>, upTo: number | null, max = 20): Promise<FriendsState> {
  let state = await readFriendsPages(fetchPage, 0);
  for (let n = 0; n < max && state.next !== null && (upTo === null || state.next < upTo); n++) state = await readFriendsPages(fetchPage, state.next, state.rows);
  return state;
}

/**
 * The fresh rows, over the ones on screen: a name already found stays, a reaction tapped since the read began stays,
 * and a Take deleted since then does not come back.
 */
export function refreshed(shown: readonly FeedRow[], fresh: readonly FeedRow[], tapped: ReadonlySet<string>, deleted: ReadonlySet<string>): FeedRow[] {
  const old = new Map(shown.map((r) => [r.take.id, r]));
  return fresh.filter((r) => !deleted.has(r.take.id)).map((r) => {
    const before = old.get(r.take.id);
    const where = r.where ?? before?.where;
    return { ...r, where, naming: where ? false : r.naming, take: before && tapped.has(r.take.id) ? { ...r.take, reactions: before.take.reactions } : r.take };
  });
}

/** Deletes a Take, and only after the call answers drops its card (through `update`). If the call fails it throws and the cards stay. */
export async function deleteThenDrop<R extends { take: Pick<Take, "id"> }>(call: (id: string) => Promise<unknown>, id: string, update: (f: (rows: R[]) => R[]) => void): Promise<void> {
  await call(id);
  update((rows) => rows.filter((r) => r.take.id !== id));
}

/** Swaps in the reaction summary the API answered with, for that one Take. */
export function withReactions<R extends { take: Take }>(rows: readonly R[], id: string, summary: Take["reactions"]): R[] {
  return rows.map((r) => (r.take.id === id ? { ...r, take: { ...r.take, reactions: summary } } : r));
}
