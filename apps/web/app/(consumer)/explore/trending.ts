// Trending now (pltrend) for the web Explore page: published new and trending events and places in
// Nairobi, from GET /trending. Items come only from real counts and only after a person at Plansy
// published them, so a quiet city gets an honest empty state, never made-up items.
import type { Client, ResponseOf } from "@tonightly/contracts";

export type TrendKind = "event" | "place";
export type TrendingItem = ResponseOf<"getTrending">["items"][number];
type Reason = TrendingItem["reasons"][number];

export type TrendingState =
  | { state: "ready"; kind: TrendKind; items: TrendingItem[]; countedAt?: string | null }
  | { state: "error"; kind: TrendKind }
  /** The API does not serve the route yet: show nothing. */
  | { state: "off"; kind: TrendKind };

export const trendKind = (v: string | undefined): TrendKind => (v === "place" ? "place" : "event");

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

/** "#1 · New · 12 going · 5 saves": the rank and the top two real counts. */
export function trendLine(item: Pick<TrendingItem, "rank" | "isNew" | "reasons">): string {
  // A newer API may send a signal this build has no words for: leave it out.
  const counts = item.reasons.filter((r) => r.count > 0 && r.signal in WORDS).slice(0, 2).map((r) => WORDS[r.signal](r.count));
  return [`#${item.rank}`, item.isNew ? "New" : null, ...counts].filter(Boolean).join(" · ");
}

export async function loadTrending(api: Client, city: string, kind: TrendKind): Promise<TrendingState> {
  try {
    const res = await api.call("getTrending", { query: { city, kind, limit: 12 } });
    const items = [...res.items]
      .filter((i) => (kind === "place" ? i.place !== null : i.event !== null))
      .sort((a, b) => a.rank - b.rank);
    return { state: "ready", kind, items, countedAt: res.countedAt ?? null };
  } catch (e) {
    const err = e as { status?: number; code?: string; message?: string };
    if (err?.status === 404 && /endpoint/i.test(err.message ?? "")) return { state: "off", kind };
    return { state: "error", kind };
  }
}

/**
 * The row on Explore. With no event trending it shows the places that are, and then has no switch (`only`): the other
 * side of it would be empty. A side somebody picked is shown as picked.
 */
export async function trendingNow(api: Parameters<typeof loadTrending>[0], city: string, picked: string | undefined): Promise<{ data: TrendingState; only: boolean }> {
  const data = await loadTrending(api, city, trendKind(picked));
  if (picked || data.state !== "ready" || data.items.length) return { data, only: false };
  const places = await loadTrending(api, city, "place");
  return places.state === "ready" && places.items.length ? { data: places, only: true } : { data, only: true };
}
