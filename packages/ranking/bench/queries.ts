/**
 * 50 Nairobi search queries with what a good answer looks like, judged by rules over the fixture
 * world (B33's made-up Nairobi), not by hand-picked IDs, so they stay true when fixtures grow.
 * Groups: names (with typos), venue types, type + area, occasions and tags, price and diet, events.
 */
import type { Queryable } from "../src/db.js";
import type { SearchResult } from "../src/types.js";

export interface Fact {
  id: string;
  kind: "place" | "event";
  name: string;
  /** A place's subcategory, or an event's subcategories (B33 events carry their venue's type). */
  subcategories: string[];
  category: string;
  area: string | null;
  tags: string[];
  price: number | null;
}

export interface Case {
  q: string;
  /** Fixture person key to search as (signed out when missing). */
  viewer?: string;
  group: "name" | "type" | "type_area" | "occasion" | "price_diet" | "event" | "trap";
  /** True when the results are good. `all` is every live fact, for "as many as exist" checks. */
  judge: (top: Fact[], all: Fact[]) => boolean;
  want: string;
}

const n = (s: string | null | undefined) => (s ?? "").toLowerCase();
const isName = (name: string) => (f: Fact) => n(f.name) === n(name);
const sub = (...subs: string[]) => (f: Fact) => f.subcategories.some((s) => subs.includes(n(s)));
const tag = (...tags: string[]) => (f: Fact) => tags.some((t) => f.tags.includes(t));
const inArea = (area: string) => (f: Fact) => f.area === area;
const title = (re: RegExp) => (f: Fact) => f.kind === "event" && re.test(f.name);
const or = (...ps: ((f: Fact) => boolean)[]) => (f: Fact) => ps.some((p) => p(f));
const and = (...ps: ((f: Fact) => boolean)[]) => (f: Fact) => ps.every((p) => p(f));

/** The first result is this one. */
const top1 = (p: (f: Fact) => boolean) => (top: Fact[]) => top.length > 0 && p(top[0]!);
/** The first k results all match, or every match that exists is in the first k. */
const topAll = (k: number, p: (f: Fact) => boolean) => (top: Fact[], all: Fact[]) => {
  const exist = all.filter(p).length;
  const need = Math.min(k, exist);
  return need > 0 && top.slice(0, need).every(p);
};
/** At least one of the first k matches. */
const topSome = (k: number, p: (f: Fact) => boolean) => (top: Fact[]) => top.slice(0, k).some(p);
/** Every result matches (filters). */
const every = (p: (f: Fact) => boolean, min = 1) => (top: Fact[]) => top.length >= min && top.every(p);

export const CASES: Case[] = [
  // Names, exact and misspelt (10)
  { q: "Lantern Rooftop", group: "name", judge: top1(isName("Lantern Rooftop")), want: "Lantern Rooftop first" },
  { q: "lantern rooftp", group: "name", judge: top1(isName("Lantern Rooftop")), want: "typo: Lantern Rooftop first" },
  { q: "Hornbill Taproom", group: "name", judge: top1(isName("Hornbill Taproom")), want: "Hornbill Taproom first" },
  { q: "hornbil taproom", group: "name", judge: top1(isName("Hornbill Taproom")), want: "typo: Hornbill Taproom first" },
  { q: "Kanga Theatre", group: "name", judge: top1(isName("Kanga Theatre")), want: "Kanga Theatre first" },
  { q: "Baobab Bakery Kilimani", group: "name", judge: top1(isName("Baobab Bakery Kilimani")), want: "the Kilimani branch first" },
  { q: "Greystone Hotel Lounge", group: "name", judge: top1(isName("Greystone Hotel Lounge")), want: "Greystone Hotel Lounge first" },
  { q: "Kazi Expo Hall", group: "name", judge: top1(isName("Kazi Expo Hall")), want: "Kazi Expo Hall first" },
  { q: "dusk cocktail club cbd", group: "name", judge: top1(isName("Dusk Cocktail Club CBD")), want: "the CBD branch first" },
  { q: "cinamon cafe", group: "name", judge: top1(isName("Cinnamon Café")), want: "typo and accent: Cinnamon Café first" },
  // Venue types (12)
  { q: "nyama choma", group: "type", judge: topAll(5, or(sub("nyama-choma"), title(/nyama choma/i))), want: "choma places first" },
  { q: "rooftop", group: "type", judge: topAll(5, or(sub("rooftop"), tag("rooftop"), title(/rooftop/i))), want: "rooftops first" },
  { q: "cocktail bar", group: "type", judge: topAll(5, sub("cocktail-bar")), want: "cocktail bars first" },
  { q: "craft beer", group: "type", judge: topAll(5, or(sub("craft-beer"), title(/craft beer/i))), want: "craft beer places first" },
  { q: "bakery", group: "type", judge: topAll(5, sub("bakery")), want: "bakeries first" },
  { q: "cafe", group: "type", judge: topAll(5, sub("cafe")), want: "cafés first" },
  { q: "comedy", group: "type", judge: topAll(5, or(sub("comedy"), title(/stand-up|comedy|laugh/i))), want: "comedy rooms and stand-up first" },
  { q: "karaoke", group: "type", judge: topAll(3, or(sub("karaoke"), title(/karaoke/i))), want: "karaoke first" },
  { q: "yoga", group: "type", judge: topAll(3, or(sub("yoga-studio"), title(/yoga/i))), want: "yoga first" },
  { q: "spa", group: "type", judge: topAll(3, sub("spa")), want: "spas first" },
  { q: "cinema", group: "type", judge: topAll(5, sub("cinema")), want: "cinemas first" },
  { q: "wine bar", group: "type", judge: topAll(3, sub("wine-bar")), want: "wine bars first" },
  // Type in an area (10)
  { q: "cafe in westlands", group: "type_area", judge: topAll(5, and(sub("cafe"), inArea("westlands"))), want: "Westlands cafés first" },
  { q: "bakery kilimani", group: "type_area", judge: topAll(5, and(sub("bakery"), inArea("kilimani"))), want: "Kilimani bakeries first" },
  { q: "cocktail bar cbd", group: "type_area", judge: topAll(5, and(sub("cocktail-bar"), inArea("cbd"))), want: "CBD cocktail bars first" },
  { q: "street food south b", group: "type_area", judge: topAll(5, and(sub("street-food"), inArea("south-b-c"))), want: "South B/C street food first" },
  { q: "pop-up lavington", group: "type_area", judge: topAll(5, and(sub("pop-up"), inArea("lavington"))), want: "Lavington pop-ups first" },
  { q: "club westlands", group: "type_area", judge: topAll(5, and(sub("club"), inArea("westlands"))), want: "Westlands clubs first" },
  { q: "brunch karen", group: "type_area", judge: topAll(3, and(or(sub("brunch"), tag("weekend-brunch")), inArea("karen"))), want: "Karen brunch first" },
  { q: "hotel parklands", group: "type_area", judge: topAll(3, and(sub("hotel"), inArea("parklands"))), want: "Parklands hotels first" },
  { q: "craft beer kileleshwa", group: "type_area", judge: topAll(3, and(sub("craft-beer"), inArea("kileleshwa"))), want: "Kileleshwa craft beer first" },
  { q: "rooftop gigiri", group: "type_area", judge: every(inArea("gigiri")), want: "only Gigiri" },
  // Occasions and tags (8)
  { q: "date night", group: "occasion", judge: topAll(5, tag("date-night")), want: "date-night places first" },
  { q: "live music", group: "occasion", judge: topAll(5, or(tag("live-music"), sub("live-music"), title(/live|concert|sessions/i))), want: "live music first" },
  { q: "kids", group: "occasion", judge: topAll(5, or(tag("kids-welcome"), (f) => f.category === "family", title(/kids|family|puppet/i))), want: "places for children first" },
  { q: "good for groups", group: "occasion", judge: topAll(5, tag("good-for-groups")), want: "group-friendly places first" },
  { q: "garden", group: "occasion", judge: topAll(5, or(tag("garden"), (f) => /garden/i.test(f.name))), want: "gardens first" },
  { q: "late night", group: "occasion", judge: topAll(5, or(tag("late-night"), title(/till late|night/i))), want: "late-night places first" },
  { q: "sports screens", group: "occasion", judge: topAll(5, tag("sports-screens")), want: "places with screens first" },
  { q: "halal", group: "occasion", judge: topAll(5, tag("halal")), want: "halal places first" },
  // Price and diet (4)
  { q: "vegetarian kilimani", group: "price_diet", judge: topAll(3, and(inArea("kilimani"), tag("vegetarian-options", "vegan-options"))), want: "Kilimani places with vegetarian options first" },
  { q: "vegan", group: "price_diet", judge: topAll(5, or(tag("vegan-options"), title(/vegan/i))), want: "vegan options first" },
  { q: "cheap eats under 1000", group: "price_diet", judge: every((f) => f.price !== null && f.price <= 100_000), want: "nothing over KES 1,000 (a head, or the cheapest ticket)" },
  { q: "dinner under 2k westlands", group: "price_diet", judge: every((f) => f.price !== null && f.price <= 200_000 && f.area === "westlands"), want: "Westlands, KES 2,000 or less" },
  // Events (6)
  { q: "amapiano", group: "event", judge: topAll(2, title(/amapiano/i)), want: "Amapiano nights first" },
  { q: "stand up comedy", group: "event", judge: topSome(3, title(/stand-up/i)), want: "a stand-up night in the first three" },
  { q: "jazz brunch", group: "event", judge: topSome(3, title(/brunch with live jazz/i)), want: "the jazz brunch in the first three" },
  { q: "fintech", group: "event", judge: top1(title(/fintech/i)), want: "the fintech meetup first" },
  { q: "quiz night", group: "event", judge: top1(title(/quiz night/i)), want: "a quiz night first" },
  { q: "savanna sounds festival", group: "event", judge: top1(title(/savanna sounds/i)), want: "the festival first" },
  // Traps (10): words that must not become filters, numbers that are not prices, and one person
  { q: "business lunch westlands", group: "trap", judge: topAll(3, and(inArea("westlands"), (f) => ["food", "drinks", "hospitality"].includes(f.category))), want: "Westlands lunch places, not only expo halls" },
  { q: "family brunch in karen", group: "trap", judge: topAll(3, and(inArea("karen"), or(sub("brunch", "family-restaurant"), tag("weekend-brunch", "kids-welcome")))), want: "Karen brunch for families" },
  { q: "comedy events tonight", group: "trap", judge: topSome(3, or(sub("comedy"), title(/stand-up|comedy|laugh/i))), want: "comedy in the first three, not stadiums" },
  { q: "venue for up to 100 guests", group: "trap", judge: (top) => top.length >= 5, want: "plenty of results (100 is a group size, not a price)" },
  { q: "bar under 60 minutes away", group: "trap", judge: (top) => top.length >= 5 && top.some((f) => (f.price ?? 0) > 6_000), want: "60 minutes is not KES 60" },
  { q: "sit down dinner", group: "trap", judge: (top) => new Set(top.map((f) => f.area)).size >= 2, want: "no area filter ('down' is not 'town')" },
  { q: "nyama choma kilimani", group: "trap", judge: topAll(2, and(sub("nyama-choma"), inArea("kilimani"))), want: "Kilimani choma first" },
  { q: "quiet cafe gigiri", group: "trap", judge: every(inArea("gigiri")), want: "only Gigiri" },
  { q: "date night kileleshwa", group: "trap", judge: topAll(3, and(tag("date-night"), inArea("kileleshwa"))), want: "Kileleshwa date places first" },
  { q: "", viewer: "kevin", group: "trap", judge: (top) => top.slice(0, 5).filter((f) => ["nightlife", "drinks"].includes(f.category)).length >= 2, want: "browsing as a nightlife lover leans to nightlife" },
];

/** Facts for judging, read straight from the tables (not from the search function). */
export async function loadFacts(db: Queryable): Promise<Map<string, Fact>> {
  const rows = (await db.query<Fact>(`
    select p.id, 'place' as kind, p.name, array_remove(array[p.subcategory], null) as subcategories, p.category, a.slug as area,
           coalesce(array(select t.slug from public.place_tags pt join public.tags t on t.id = pt.tag_id where pt.place_id = p.id), '{}') as tags,
           p.price_per_head_minor as price
      from public.places p left join public.areas a on a.id = p.area_id
     where p.listing_status = 'live'
    union all
    select e.id, 'event', e.title, e.subcategories, e.category, a.slug, '{}', e.price_from_minor
      from public.events e left join ranking.event_docs d on d.event_id = e.id left join public.areas a on a.id = d.area_id
     where e.listing_status = 'live'`)).rows;
  return new Map(rows.map((r) => [r.id, { ...r, price: r.price === null ? null : Number(r.price) }]));
}

export function judge(c: Case, results: SearchResult[], facts: Map<string, Fact>): boolean {
  const top = results.map((r) => facts.get(r.id)).filter((f): f is Fact => f !== undefined);
  return c.judge(top, [...facts.values()]);
}
