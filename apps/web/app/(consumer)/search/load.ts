// One search against the real routes (GET /search, and GET /activities for things to do), as the page
// shows it.
import type { Client } from "@tonightly/contracts";
import { isBlank, toCard, toQuery, toThingCard, toThingsQuery, understoodWords, type SearchState } from "./model";
import type { Loaded } from "./SearchView";

export async function loadSearch(api: Pick<Client, "call">, s: SearchState, now: Date = new Date()): Promise<Loaded> {
  if (isBlank(s)) return { status: "blank" };
  const thingsQuery = toThingsQuery(s);
  const things = async () => (thingsQuery ? (await api.call("listActivities", { query: thingsQuery })).activities.map(toThingCard) : []);
  try {
    if (s.kind === "activity") {
      return { status: "ready", cards: await things(), things: [], hasMore: false, understood: [], wordsNotMatched: false };
    }
    // Things to do beside places and events are an extra: if they cannot be read, the rest still shows.
    const [r, beside] = await Promise.all([api.call("search", { query: toQuery(s) }), things().catch(() => [])]);
    return {
      status: "ready",
      cards: r.results.map((row) => toCard(row, now, s.area)),
      things: beside,
      hasMore: r.hasMore,
      understood: understoodWords(r.understood),
      wordsNotMatched: r.results.some((row) => row.flags.includes("words_not_matched")),
    };
  } catch {
    return { status: "failed" };
  }
}
