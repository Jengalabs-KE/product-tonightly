import { PLACE_KIND_DECISIONS, type PlaceKindDecision } from "@/src/contract/admin.ts";

/** Plain names for the kinds, as staff read them on the Categories page. */
export const KIND_LABELS: Record<PlaceKindDecision, string> = {
  restaurant: "Restaurant",
  bar: "Bar",
  club: "Club",
  lounge: "Lounge",
  cafe: "Café",
  rooftop: "Rooftop",
  live_music: "Live music",
  event_venue: "Event venue",
  everyday: "Everyday (hidden from going-out lists)",
  outside: "Going out, none of these (museum, park, spa, hotel)",
};

export function isKindDecision(v: unknown): v is PlaceKindDecision {
  return typeof v === "string" && (PLACE_KIND_DECISIONS as readonly string[]).includes(v);
}

export function kindLabel(v: string | null | undefined): string {
  return isKindDecision(v) ? KIND_LABELS[v] : "—";
}

/** The source category a person sees: the source's own word first, then the others it used. */
export function sourceCategory(row: { subcategory: string | null; source_words: string[] | null }): string {
  const words = [row.subcategory, ...(row.source_words ?? [])].filter((w): w is string => !!w);
  return [...new Set(words)].slice(0, 6).join(", ") || "none";
}

/** Totals for the tiles, from the counts view's rows. */
export function kindTotals(rows: { state: string; kind: string | null; places: number }[]) {
  const t = { pending: 0, sorted: 0, everyday: 0, outside: 0, review: 0 };
  for (const r of rows) {
    if (r.state === "pending") t.pending += r.places;
    else if (r.state === "review") t.review += r.places;
    else if (r.state === "outside") t.outside += r.places;
    else if (r.state === "sorted") {
      t.sorted += r.places;
      if (r.kind === "everyday") t.everyday += r.places;
    }
  }
  return t;
}
