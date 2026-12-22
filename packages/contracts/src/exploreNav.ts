// Explore v3 navigation: the address holds the state (screen, area, chips, location, low data), a tap is an
// action, and `step` is the one place that says where an action goes. Pure, for tests.
import { AREA_CHIPS, QUICK_CHIPS, VIBE_CHIPS } from "./exploreFixture";
import { searchExplore } from "./exploreRules";

export const SCREENS = [
  "explore", "explore-filtered", "explore-area", "explore-map", "explore-map-pin", "explore-empty", "explore-map-empty",
  "explore-offline", "explore-map-offline", "explore-error", "low-data", "search", "search-empty", "filters", "location-consent", "place", "event", "me-low-data",
] as const;
export type ScreenId = (typeof SCREENS)[number];

export type V3State = { screen: ScreenId; area: string; chips: string[]; located: boolean; lowData: boolean; everyday?: boolean; /** the screen we came from, so Back returns there (pb3d) */ from?: ScreenId; pin?: string; q?: string };

export type Action =
  | { type: "area"; area: string } | { type: "map" } | { type: "pin"; id: string } | { type: "open-place" } | { type: "open-event"; id: string } | { type: "toggle-everyday" }
  | { type: "chip"; chip: string } | { type: "reset" } | { type: "search" } | { type: "back" } | { type: "drop"; chip: string }
  | { type: "show-area"; area: string } | { type: "show-area-map"; area: string } | { type: "retry" } | { type: "all-areas" }
  | { type: "locate" } | { type: "not-now" } | { type: "allow-location" } | { type: "change-low-data" } | { type: "list" } | { type: "filters" } | { type: "toggle-filter"; chip: string } | { type: "set-chips"; chips: string[] } | { type: "search-submit"; q: string };

/** The tap that leaves each screen (back, a tab, or a button): a screen with none would be a dead end. */
export const EXITS: Record<ScreenId, Array<Action["type"]>> = {
  explore: ["area", "map", "chip", "search"],
  "explore-filtered": ["reset", "back"],
  "explore-area": ["back", "map", "area"],
  "explore-map": ["back", "list"],
  "explore-map-pin": ["back", "open-place"],
  "explore-empty": ["drop", "show-area", "map", "back"],
  "explore-map-empty": ["show-area-map", "back"],
  "explore-offline": ["map"],
  "explore-map-offline": ["retry", "back"],
  "explore-error": ["retry", "all-areas"],
  "low-data": ["change-low-data", "area"],
  search: ["back", "search-submit", "chip"],
  "search-empty": ["back", "search-submit"],
  filters: ["set-chips", "toggle-filter", "back"],
  "location-consent": ["not-now", "allow-location"],
  place: ["back"],
  event: ["back"],
  "me-low-data": ["back"],
};

const AREAS: readonly string[] = AREA_CHIPS;
const CHIPS: readonly string[] = [...QUICK_CHIPS, ...VIBE_CHIPS, "Tonight"];
const DEFAULT_AREA = "Westlands";
const without = (a: string[], c: string) => a.filter((x) => x !== c);

/** Places Back may return to: real pages of Explore, not the sheets and exits that sit on top of them. */
const FROM_OK: readonly ScreenId[] = ["explore", "explore-area", "explore-filtered", "search"];
/** Screens whose Back goes to where the person came from, when they came from one of FROM_OK. */
const BACK_TO_FROM: readonly ScreenId[] = ["explore-area", "explore-map", "explore-filtered", "search", "search-empty", "explore-empty", "explore-map-empty", "filters"];

/** One tap. Back remembers one step: the page we came from (pb3d); the other taps keep it up to date. */
export function step(s: V3State, a: Action): V3State {
  const n = stepRaw(s, a);
  if (a.type === "back") {
    const to = s.from && BACK_TO_FROM.includes(s.screen) && FROM_OK.includes(s.from) && s.from !== s.screen ? s.from : null;
    // Where we came from, but only as a real page: the chips and area stay as they are. Used once, then the usual parent.
    // Chips dropped to none while we were away: a filtered page with no filters is the home.
    const page = to === "explore-filtered" && n.chips.length === 0 ? "explore" : to;
    return page ? { ...n, screen: page, from: undefined } : { ...n, from: s.from };
  }
  // Search and its empty twin are one page; the map and its List are sideways moves: none of them is a place to go back to.
  const search = (x: ScreenId) => x === "search" || x === "search-empty";
  if (n.screen === s.screen || a.type === "list" || (search(n.screen) && search(s.screen))) return { ...n, from: s.from };
  return { ...n, from: FROM_OK.includes(s.screen) ? s.screen : s.from };
}

function stepRaw(s: V3State, a: Action): V3State {
  switch (a.type) {
    case "area": case "show-area": return { ...s, screen: "explore-area", area: a.area, pin: undefined };
    case "show-area-map": return { ...s, screen: "explore-map", area: a.area };
    case "map": return { ...s, screen: s.screen === "explore-empty" ? "explore-map-empty" : s.screen === "explore-offline" ? "explore-map-offline" : "explore-map" };
    case "list": return { ...s, screen: "explore-area" };
    case "pin": return { ...s, screen: "explore-map-pin", pin: a.id };
    case "open-place": return { ...s, screen: "place" };
    case "open-event": return { ...s, screen: "event", pin: a.id };
    case "toggle-everyday": { const everyday = !s.everyday; return { ...s, everyday, screen: s.q && (s.screen === "search" || s.screen === "search-empty") ? (searchExplore(s.q, { everyday }).total === 0 ? "search-empty" : "search") : s.screen }; }
    case "chip": return { ...s, screen: "explore-filtered", chips: s.chips.includes(a.chip) ? without(s.chips, a.chip) : [...s.chips, a.chip] };
    case "drop": return { ...s, screen: "explore-area", chips: without(s.chips, a.chip) };
    case "reset": return { ...s, screen: "explore", chips: [] };
    case "search": return { ...s, screen: "search", q: undefined };
    case "search-submit": { const q = a.q.trim().slice(0, 80); return { ...s, screen: q && searchExplore(q, { everyday: s.everyday }).total === 0 ? "search-empty" : "search", q: q || undefined }; }
    case "toggle-filter": return { ...s, screen: "filters", chips: s.chips.includes(a.chip) ? without(s.chips, a.chip) : [...s.chips, a.chip] };
    case "filters": return { ...s, screen: "filters" };
    case "set-chips": return { ...s, screen: a.chips.length ? "explore-filtered" : "explore", chips: a.chips.filter((c) => CHIPS.includes(c)) };
    case "back": return { ...s, screen: s.screen === "explore-map-pin" || s.screen === "location-consent" ? "explore-map" : s.screen === "explore-area" || s.screen === "explore-map" ? "explore" : s.screen === "explore-map-empty" ? "explore-empty" : s.screen === "explore-map-offline" ? "explore-offline" : "explore", pin: undefined };
    // Retry comes from the area error and the offline map (stored as the map, drawn as the offline map).
    case "retry": return { ...s, screen: s.screen === "explore-map-offline" || s.screen === "explore-map" || s.screen === "explore-map-pin" || s.screen === "explore-map-empty" ? "explore-map" : "explore-area" };
    case "all-areas": return { ...s, screen: "explore" };
    case "locate": return { ...s, screen: "location-consent" };
    case "not-now": return { ...s, screen: "explore-map", located: false };
    case "allow-location": return { ...s, screen: "explore-map", located: true };
    case "change-low-data": return { ...s, screen: "me-low-data" };
  }
}

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : Array.isArray(v) ? v[0] : undefined);

/** The address as a state. `located` is never read from it: only this device, after the browser or phone says yes, can set it. */
/** (see above) Unknown screens, areas and chips are dropped, never trusted. */
export function parseV3(raw: Raw): V3State {
  // "event" is a tap that leaves Explore, never a page of it.
  const asked = SCREENS.find((s) => s === one(raw.screen)) ?? "explore";
  const screen = asked === "event" ? "explore" : asked;
  const area = AREAS.includes(one(raw.area) ?? "") ? one(raw.area)! : DEFAULT_AREA;
  const chips = (one(raw.chips) ?? "").split(",").map((c) => c.trim()).filter((c, i, all) => CHIPS.includes(c) && all.indexOf(c) === i);
  const pin = one(raw.pin);
  const q = (one(raw.q) ?? "").trim().slice(0, 80);
  return { screen, area, chips, located: false, lowData: screen === "low-data" || one(raw.lowdata) === "1", ...(one(raw.everyday) === "1" ? { everyday: true } : {}), ...(FROM_OK.find((f) => f === one(raw.from)) ? { from: one(raw.from) as ScreenId } : {}), ...(pin && /^[\w-]{1,40}$/.test(pin) ? { pin } : {}), ...(q ? { q } : {}) };
}

export function hrefV3(s: V3State): string {
  const qs = new URLSearchParams();
  if (s.screen !== "explore") qs.set("screen", s.screen);
  if (s.area !== DEFAULT_AREA) qs.set("area", s.area);
  if (s.chips.length) qs.set("chips", s.chips.join(","));
  if (s.lowData && s.screen !== "low-data") qs.set("lowdata", "1");
  if (s.from) qs.set("from", s.from);
  if (s.everyday) qs.set("everyday", "1");
  if (s.pin) qs.set("pin", s.pin);
  if (s.q) qs.set("q", s.q);
  const str = qs.toString().replace(/%2C/g, ",");
  return str ? `/explore?${str}` : "/explore";
}

/**
 * The screen to draw when the device has no internet (pb3d). The lists and the map need the network, so they become the
 * offline screens (saved places only); search, filters, the location ask and low data stay as they are. Derived, never
 * stored: the moment the connection is back, the screen the person asked for is the one drawn.
 */
export function screenWhenOffline(screen: ScreenId, offline: boolean): ScreenId {
  if (!offline) return screen;
  switch (screen) {
    case "explore": case "explore-area": case "explore-filtered": case "explore-empty": case "low-data": case "explore-error": return "explore-offline";
    case "explore-map": case "explore-map-pin": case "explore-map-empty": return "explore-map-offline";
    default: return screen;
  }
}
