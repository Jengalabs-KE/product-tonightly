// One search against the real route (GET /search), as the page shows it.
import type { Client } from "@tonightly/contracts";
import { isBlank, toCard, toQuery, understoodWords, type SearchState } from "./model";
import type { Loaded } from "./SearchView";

export async function loadSearch(api: Pick<Client, "call">, s: SearchState, now: Date = new Date()): Promise<Loaded> {
  if (isBlank(s)) return { status: "blank" };
  try {
    const r = await api.call("search", { query: toQuery(s) });
    return {
      status: "ready",
      cards: r.results.map((row) => toCard(row, now, s.area)),
      hasMore: r.hasMore,
      understood: understoodWords(r.understood),
      wordsNotMatched: r.results.some((row) => row.flags.includes("words_not_matched")),
    };
  } catch {
    return { status: "failed" };
  }
}
