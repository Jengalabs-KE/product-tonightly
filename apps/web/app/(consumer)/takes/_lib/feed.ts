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
