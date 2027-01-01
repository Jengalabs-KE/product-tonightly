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
  const NONE = { cards: [], cut: false };
  const things = async () => {
    if (!thingsQuery) return NONE;
    const r = await api.call("listActivities", { query: thingsQuery });
    // A server that does not say yet: a full answer may have been cut.
    return { cards: r.activities.map(toThingCard), cut: r.hasMore ?? r.activities.length === LIMIT };
  };
  try {
    if (s.kind === "activity") {
      const { cards, cut } = await things();
      return { status: "ready", cards, things: [], hasMore: false, thingsCut: cut, understood: [], wordsNotMatched: false };
    }
    // Things to do beside places and events are an extra: if they cannot be read, the rest still shows.
    const [r, beside] = await Promise.all([api.call("search", { query: toQuery(asked) }), things().catch(() => NONE)]);
    return {
      status: "ready",
      cards: r.results.map((row) => toCard(row, now, s.area)),
      things: beside.cards,
      hasMore: r.hasMore,
      thingsCut: beside.cut,
      understood: understoodWords(r.understood),
      wordsNotMatched: unread || r.results.some((row) => row.flags.includes("words_not_matched")),
    };
  } catch {
    return { status: "failed" };
  }
}
