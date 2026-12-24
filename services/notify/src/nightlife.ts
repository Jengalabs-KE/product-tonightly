// The same file as packages/ranking/src/engine/nightlife.ts, kept here because this service builds on its own.
// test/nightlife.test.ts fails when the two differ: change the ranking file, then copy it.
/**
 * What comes first (founder, 23 Dec 2026): food, activities, outdoors and family places. Bars and
 * clubs are one kind of place among many. They are not on the first screen and not a default
 * suggestion; they come when the person or the group asks for them. Every surface reads this file, so
 * the rule is written once.
 *
 * The store answers rest on it too: docs/product/27-store-age-rating.md.
 */

/** The two categories whose main business is alcohol or a late night. */
export const NIGHTLIFE_CATEGORIES = Object.freeze(["drinks", "nightlife"]);

/** What a search with nothing asked for looks in: every going-out category but the two above. */
export const FIRST_CATEGORIES = Object.freeze(["food", "family", "culture", "wellness", "getaways", "hospitality", "events", "business"]);

/** What a Plan is for that asks for bars and clubs. */
const NIGHTLIFE_OCCASIONS = new Set(["drinks", "night_out"]);

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
/** A bar or a club, whatever category it was filed under. */
export const NIGHTLIFE_KINDS = Object.freeze(["bars", "bar", "drinks-bars", "wine-bar", "cocktail-bar", "pub", "club", "clubs", "night-club", "nightclub", "nightlife-clubs", "nightlife-parties"]);
const NIGHT_KINDS = new Set<string>(NIGHTLIFE_KINDS);
/** Shows that are filed under Nightlife but are not a bar or a club. */
const SHOWS = new Set(["live-music", "nightlife-live-music", "comedy", "nightlife-comedy", "theatre", "jazz", "concert", "open-mic"]);

export interface NightlifeFacts {
  kind?: string;
  category?: string | null;
  subcategory?: string | null;
  /** An event's subcategories, or an item's tags. */
  tags?: readonly string[] | null;
}

/** Is this a bar, a club or a club night? A gig, a comedy show or a play is not, unless it is also one of those. */
export function isNightlife(x: NightlifeFacts): boolean {
  const kinds = [...(x.tags ?? []), ...(x.subcategory ? [x.subcategory] : [])].map(slug);
  if (kinds.some((k) => NIGHT_KINDS.has(k))) return true;
  if (!NIGHTLIFE_CATEGORIES.includes((x.category ?? "").trim().toLowerCase())) return false;
  return !(x.kind === "event" && kinds.some((k) => SHOWS.has(k)));
}

/** The same question for a row of the ranking SQL. */
export function isNightlifeRow(row: { kind: string; display?: Record<string, unknown> | null }): boolean {
  if (row.kind !== "place" && row.kind !== "event") return false;
  const d = row.display ?? {};
  const text = (v: unknown) => (typeof v === "string" ? v : null);
  const words = (v: unknown) => (Array.isArray(v) ? v.filter((t): t is string => typeof t === "string") : []);
  return isNightlife({ kind: row.kind, category: text(d.category), subcategory: text(d.subcategory), tags: [...words(d.tags), ...words(d.subcategories)] });
}

/** Did the group ask for bars and clubs by what the Plan is for? No answer is no. */
export function planAsksNightlife(occasion: string | null | undefined): boolean {
  return NIGHTLIFE_OCCASIONS.has(occasion ?? "");
}

/** Place tags that name a night out or something a bar puts on. Every other tag says who a place suits or what it is like. */
const NIGHT_TAGS = new Set<string>([
  ...NIGHTLIFE_CATEGORIES, ...NIGHTLIFE_KINDS, ...SHOWS, "rooftop", "late-night", "after-work", "party-music", "nice-music", "country-music",
  "good-wine", "good-cocktails", "cocktails", "wine", "craft-beer", "happy-hour", "karaoke", "dj", "dancing", "sundowner",
]);

/** Did a tag filter ask for a bar or a club? "Rooftop" does; "good for dates" and "big groups" do not. */
export function tagsAskNightlife(tags: readonly string[] | null | undefined): boolean {
  return (tags ?? []).some((t) => NIGHT_TAGS.has(slug(t)));
}

const NOT_ALCOHOL = /\b(?:soft|hot|cold|non[- ]?alcoholic|alcohol[- ]free)\s+(?:drinks?|beers?|wines?|cocktails?)\b/gi;
const ALCOHOL =
  /\b(?:happy[- ]?hours?|drinks?|cocktails?|beers?|lagers?|ciders?|wines?|champagne|prosecco|sangria|whisk(?:e)?ys?|vodka|gin|rum|tequila|brandy|liquors?|spirits|alcohol|booze|shots?|shooters?|pints?|bottomless|tuskers?|pombe)\b/i;

/** An offer on alcohol: anything from a bar or a club, or words that name a drink. We do not show or send these. */
export function isDrinksOffer(o: { category?: string | null; title?: string | null; terms?: string | null }): boolean {
  if (NIGHTLIFE_CATEGORIES.includes((o.category ?? "").trim().toLowerCase())) return true;
  return ALCOHOL.test(`${o.title ?? ""} ${o.terms ?? ""}`.replace(NOT_ALCOHOL, " "));
}
