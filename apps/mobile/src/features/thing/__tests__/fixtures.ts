/**
 * Made-up things to do for the page's tests. No real person, phone number or venue contact (repo CLAUDE.md rule 2):
 * the places and sources are invented, the links are example.org.
 */
import type { Thing } from "../types";

/** A full row: every fact present, every fact with its source. */
export const FOREST_WALK: Thing = {
  id: "act-forest-walk",
  title: "Forest walk",
  kindLabel: "Outdoors",
  area: "Gigiri",
  photo: { url: "https://example.org/photos/forest-walk.jpg", alt: "A path through tall trees" },
  reasons: [
    { code: "time.day_part", text: "Good for a Saturday morning" },
    { code: "kids.ok", text: "Good with kids" },
    { code: "taste.saved_similar", text: "You saved 3 outdoors places" },
  ],
  dayParts: ["afternoon", "morning"],
  bestAt: "sunrise",
  durationMinutes: { min: 90, max: 120 },
  price: { minMinor: 0, maxMinor: 100000, currency: "KES" },
  booking: { method: "link", url: "https://example.org/forest/book" },
  setting: "outdoor",
  weatherMatters: true,
  group: { min: 1, max: 20 },
  ageLimit: null,
  goodWithKids: true,
  place: { id: "place-forest", name: "Example Forest Reserve" },
  point: { lat: -1.2406, lng: 36.8349 },
  flags: [],
  lastChecked: "2026-12-03T08:00:00.000Z",
  sources: [
    { id: "s1", name: "Example Forest fee page", href: "https://example.org/forest/fees", checkedAt: "2026-12-03T08:00:00.000Z" },
    { id: "s2", name: "Plansy checks", href: null, checkedAt: "2026-11-20T09:00:00.000Z" },
  ],
  factSources: {
    dayParts: ["s1"],
    duration: ["s1", "s2"],
    price: ["s1"],
    booking: ["s1"],
    kids: ["s2"],
    setting: ["s1"],
    group: ["s1"],
    place: ["s1"],
  },
};

/** A thin row: what open map data gives. No place, no price, no kids fact, walk-in, one source. */
export const GATE_HIKE: Thing = {
  id: "act-gate-hike",
  title: "Hill hike from the gate",
  kindLabel: "Outdoors",
  area: "Ngong",
  photo: null,
  reasons: [],
  dayParts: [],
  bestAt: null,
  durationMinutes: null,
  price: null,
  booking: { method: "walk_in", url: null },
  setting: null,
  weatherMatters: null,
  group: null,
  ageLimit: null,
  goodWithKids: null,
  place: null,
  point: { lat: -1.3711, lng: 36.6529 },
  flags: ["Hours may be out of date"],
  lastChecked: "2026-08-01T08:00:00.000Z",
  sources: [{ id: "g1", name: "Open map data", href: null, checkedAt: "2026-08-01T08:00:00.000Z" }],
  factSources: { booking: ["g1"] },
};

/** The same walk, but the reply names no source for the price row. */
export const NO_PRICE_SOURCE: Thing = { ...FOREST_WALK, id: "act-no-price-source", factSources: { ...FOREST_WALK.factSources, price: [] } };

/** Prices keep the shilling sign and the number together with a non-breaking space; tests compare with a plain one. */
export const plain = (s: string): string => s.replace(new RegExp(String.fromCharCode(160), "g"), " ");

/** The day the fixtures are read on. */
export const NOW = new Date("2026-12-04T10:00:00.000Z");
