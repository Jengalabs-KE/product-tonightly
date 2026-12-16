// pb7 web: rules behind the v3 Takes feed and "Your Take is up". Same rules as the phone (apps/mobile/src/features/
// takes/Feed.tsx). Only our own members' Takes show: never a scraped reviewer's name or photo (decision 46).
import type { Take } from "./takes";

/** Undo after posting stays open this long (v3 `take-posted`). */
export const UNDO_MS = 10_000;
export const undoOpen = (postedAt: number, now: number): boolean => now - postedAt < UNDO_MS;

export type FeedRow = { take: Take; where?: string };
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

/** Swaps in the reaction summary the API answered with, for that one Take. */
export function withReactions<R extends { take: Take }>(rows: readonly R[], id: string, summary: Take["reactions"]): R[] {
  return rows.map((r) => (r.take.id === id ? { ...r, take: { ...r.take, reactions: summary } } : r));
}
