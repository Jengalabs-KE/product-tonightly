// One search against the real routes (GET /search, and GET /activities for things to do), as the page
// shows it.
import type { Client } from "@tonightly/contracts";
import { LIMIT, isBlank, readableWords, toCard, toQuery, toThingCard, toThingsQuery, understoodWords, type SearchState } from "./model";
import type { Loaded } from "./SearchView";

export async function loadSearch(api: Pick<Client, "call">, s: SearchState, now: Date = new Date()): Promise<Loaded> {
  if (isBlank(s)) return { status: "blank" };
  // Words the search cannot read are never sent: it would drop them and answer with the whole city.
  const unread = !!s.q && s.kind !== "activity" && !readableWords(s.q);
  const asked = unread ? { ...s, q: "" } : s;
  if (unread && isBlank(asked)) return { status: "ready", cards: [], things: [], hasMore: false, understood: [], wordsNotMatched: true };
  // Things to do come with the first screenful only.
  const thingsQuery = s.page > 1 && s.kind !== "activity" ? null : toThingsQuery(asked);
  const things = async () => (thingsQuery ? (await api.call("listActivities", { query: thingsQuery })).activities.map(toThingCard) : []);
  try {
    if (s.kind === "activity") {
      const cards = await things();
      return { status: "ready", cards, things: [], hasMore: false, thingsCut: cards.length === LIMIT, understood: [], wordsNotMatched: false };
    }
    // Things to do beside places and events are an extra: if they cannot be read, the rest still shows.
    const [r, beside] = await Promise.all([api.call("search", { query: toQuery(asked) }), things().catch(() => [])]);
    return {
      status: "ready",
      cards: r.results.map((row) => toCard(row, now, s.area)),
      things: beside,
      hasMore: r.hasMore,
      thingsCut: beside.length === LIMIT,
      understood: understoodWords(r.understood),
      wordsNotMatched: unread || r.results.some((row) => row.flags.includes("words_not_matched")),
    };
  } catch {
    return { status: "failed" };
  }
}
