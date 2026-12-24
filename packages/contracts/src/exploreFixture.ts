// Made-up Explore data for pb3b screens and tests (no real places, people or positions).
import type { AreaCount, ExplorePlace, SavedPlace } from "./exploreRules";

export type ExploreArea = { id: string; name: string; art: string; places: number; openNow: number; goodFor: string };
export const EXPLORE_AREAS: ExploreArea[] = [
  { id: "westlands", name: "Westlands", art: "rooftop", places: 243, openNow: 34, goodFor: "Rooftops, live music, big groups" },
  { id: "kilimani", name: "Kilimani", art: "brunch", places: 181, openNow: 22, goodFor: "Brunch, dates, quiet coffees" },
  { id: "karen", name: "Karen", art: "garden", places: 96, openNow: 9, goodFor: "Gardens, long lunches, family" },
  { id: "cbd", name: "CBD", art: "matatu-art", places: 130, openNow: 17, goodFor: "Quick bites, culture, late nights" },
];
export const AREA_CHIPS = ["Westlands", "Kilimani", "Karen", "CBD", "Kileleshwa", "Lavington"] as const;
export const QUICK_CHIPS = ["Filters", "Open now", "This area", "Under KES 2,000", "4+"] as const;
export const VIBE_CHIPS = ["Live music", "Rooftop", "Chill", "Dates", "Big groups", "Choma"] as const;

const p = (id: string, name: string, kind: string, area: string, price: string | null, match: number, reason: string, openUntil: string | null, checkedAt: string | null, distanceM: number | null): ExplorePlace =>
  ({ id, name, kind, area, price, match, reason, openUntil, checkedAt, distanceM });

export const EXPLORE_PLACES: ExplorePlace[] = [
  p("p-sky", "Skyline Terrace", "Rooftop restaurant", "Westlands", "KES 1,800 pp", 94, "Live music tonight", "1am", "2026-12-08T09:00:00+03:00", 1200),
  p("p-acacia", "Acacia Grill", "Choma", "Westlands", "KES 1,500 pp", 88, "Big tables for groups", "midnight", "2026-12-08T09:00:00+03:00", 2400),
  p("p-jazz", "Blue Door Jazz", "Live music", "Westlands", "KES 1,200 pp", 86, "Band from 9pm", "2am", "2026-12-08T09:00:00+03:00", 450),
  p("p-old", "Old Mill Bistro", "Restaurant", "Westlands", "KES 2,200 pp", 71, "Quiet on weeknights", "11pm", "2026-11-20T09:00:00+03:00", 3100),
  p("p-nohrs", "Corner Stop", "Cafe", "Westlands", null, 64, "Close to you", null, "2026-12-08T09:00:00+03:00", 800),
  p("p-garden", "Garden House", "Garden cafe", "Kilimani", "KES 1,100 pp", 90, "Chill and green", "9pm", "2026-12-08T09:00:00+03:00", 5200),
  p("p-karen", "Karen Garden Lunch", "Garden cafe", "Karen", "KES 1,300 pp", 80, "Long lunches under trees", "5pm", "2026-12-08T09:00:00+03:00", 14000),
  p("p-lamp", "Lamplight", "Bistro", "Kilimani", "KES 1,900 pp", 84, "Good for dates", "1am", "2026-12-08T09:00:00+03:00", 5600),
];

/** Per-area counts of places that match the current chips (Karen has none: the empty state). */
export const LIVE_MUSIC_OPEN: AreaCount[] = [
  { area: "Westlands", matches: 6 }, { area: "Kilimani", matches: 2 }, { area: "Karen", matches: 0 }, { area: "CBD", matches: 1 },
];
export const SAVED_LIST: { area: string; savedAt: string; rows: SavedPlace[] } = {
  area: "Westlands", savedAt: "5:12pm",
  rows: EXPLORE_PLACES.filter((x) => x.area === "Westlands").slice(0, 3).map(({ id, name, kind, area, checkedAt }) => ({ id, name, kind, area, checkedAt })),
};
export const EXPLORE_NOW = "2026-12-14T10:00:00+03:00";

/** Made-up dishes, collections and events that search shows under "Also". */
export const EXPLORE_ALSO: Array<{ kind: "Dish" | "Collection" | "Event"; title: string }> = [
  { kind: "Dish", title: "Nyama choma platter" }, { kind: "Collection", title: "Rooftops with a view" }, { kind: "Event", title: "Live music night at Blue Door" },
];
/** Made-up everyday places (not going-out): search shows them only when "Show everyday places" is on. */
export const EXPLORE_EVERYDAY: ExplorePlace[] = [
  p("e-pharm", "Westlands Pharmacy", "Pharmacy", "Westlands", null, 60, "Open late", "10pm", "2026-12-08T09:00:00+03:00", 600),
  p("e-super", "Corner Supermarket", "Supermarket", "Kilimani", null, 55, "Groceries nearby", "9pm", "2026-12-08T09:00:00+03:00", 4800),
];

/** Made-up events (no real venues or dates). They sit on the shelves and the map until they start (T25). */
export type ExploreEvent = { id: string; title: string; placeId: string; startsAt: string; shelf: "trending" | "weekend" };
export const EXPLORE_EVENTS: ExploreEvent[] = [
  { id: "ev-jazz", title: "Live music night at Blue Door", placeId: "p-jazz", startsAt: "2026-12-14T21:00:00+03:00", shelf: "trending" },
  { id: "ev-sunset", title: "Rooftop food market", placeId: "p-sky", startsAt: "2026-12-14T09:00:00+03:00", shelf: "trending" },
  { id: "ev-brunch", title: "Sunday choma brunch", placeId: "p-acacia", startsAt: "2026-12-20T11:00:00+03:00", shelf: "weekend" },
];

/** The shelves under By area on the home (made-up). */
export const EXPLORE_SHELVES: Array<{ id: string; title: string; items: Array<{ placeId: string; tag?: string; reason: string }> }> = [
  { id: "trending", title: "Trending places and events", items: [{ placeId: "p-sky", tag: "Up 3x this week", reason: "Live music tonight" }, { placeId: "p-jazz", reason: "Band from 9pm" }] },
  { id: "picks", title: "Picks for your taste", items: [{ placeId: "p-garden", reason: "You said: chill and green" }, { placeId: "p-lamp", reason: "You said: good for dates" }] },
  { id: "weekend", title: "This weekend", items: [{ placeId: "p-acacia", reason: "Big tables for groups" }] },
];
