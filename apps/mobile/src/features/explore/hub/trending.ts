/**
 * Trending now (pltrend): published new and trending events and places for the launch city, from
 * GET /trending. Items come only from real counts and only after a person at Plansy published them,
 * so a quiet city shows an honest empty state, never made-up items.
 */
import type { Client, ResponseOf } from "@tonightly/contracts";
import { fromContractEvent, fromContractPlace, type EventItem, type PlaceItem } from "./cards";

/** Plansy starts in Nairobi; the API defaults to it too. */
export const TRENDING_CITY = "nairobi";

export type TrendingKind = "event" | "place";
type Reason = ResponseOf<"getTrending">["items"][number]["reasons"][number];

const WORDS: Record<Reason["signal"], (n: number) => string> = {
  rsvp: (n) => `${n} going`,
  save: (n) => `${n} ${n === 1 ? "save" : "saves"}`,
  take: (n) => `${n} ${n === 1 ? "Take" : "Takes"}`,
  link_out: (n) => `${n} checked tickets or the menu`,
  buzz_mention: (n) => `${n} talking about it`,
  new_source: (n) => `listed on ${n} ${n === 1 ? "site" : "sites"}`,
  pitch: (n) => `suggested in ${n} ${n === 1 ? "plan" : "plans"}`,
  pick: (n) => `picked by ${n} ${n === 1 ? "group" : "groups"}`,
};

/** "12 going · 5 saves", the top two real counts. */
export function trendingWords(reasons: readonly Reason[]): string {
  return reasons
    // A newer API may send a signal this build has no words for: leave it out.
    .filter((r) => r.count > 0 && r.signal in WORDS)
    .slice(0, 2)
    .map((r) => WORDS[r.signal](r.count))
    .join(" · ");
}

export type TrendingRow = { item: PlaceItem | EventItem; rank: number; words: string; isNew: boolean };

/** The API's items as hub cards, best rank first; an item without its card is left out. */
export function trendingRows(res: ResponseOf<"getTrending">, now: Date = new Date()): TrendingRow[] {
  return [...res.items]
    .sort((a, b) => a.rank - b.rank)
    .flatMap((it) => {
      const item = it.place ? fromContractPlace(it.place, now) : it.event ? fromContractEvent(it.event, now) : null;
      return item ? [{ item, rank: it.rank, words: trendingWords(it.reasons), isNew: it.isNew }] : [];
    });
}

/** The list and the hour it was counted (null with nothing listed). */
export type Trending = { rows: TrendingRow[]; countedAt: string | null };

export async function loadTrending(api: Client, kind: TrendingKind, now: Date = new Date()): Promise<Trending> {
  const res = await api.call("getTrending", { query: { city: TRENDING_CITY, kind, limit: 10 } });
  return { rows: trendingRows(res, now), countedAt: res.countedAt ?? null };
}
