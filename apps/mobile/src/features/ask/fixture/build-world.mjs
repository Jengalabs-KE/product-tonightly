/**
 * Writes `world.json`: a slim copy of the made-up Nairobi in packages/fixtures, for the fixture
 * Tilly (the stand-in for B28 until the Ask routes exist). Only the fields the finder needs; no
 * phone numbers. Times are kept relative to the fixtures' anchor so the app can move them to today.
 *
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/ask/fixture/build-world.mjs
 *   (run from apps/mobile)
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AREAS, DEFAULT_ANCHOR, buildWorld } from "../../../../../../packages/fixtures/src/index.ts";
import posters from "../../../../../../packages/fixtures/assets/posters.json" with { type: "json" };

const w = buildWorld();
const t = w.tables;
const areaName = new Map(AREAS.map((a) => [a.slug, a.name]));
const areaById = new Map(AREAS.map((a) => [a.id, a.name]));
const placeById = new Map(t.places.map((p) => [p.id, p]));
const anchor = DEFAULT_ANCHOR.getTime();
const rel = (iso) => (iso ? Math.round((Date.parse(iso) - anchor) / 60_000) : null); // minutes from the anchor

const places = t.places
  .filter((p) => p.status !== "closed_permanently" && p.listing_status !== "removed" && p.listing_status !== "hidden")
  .map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    sub: p.subcategory,
    area: areaName.get(p.area) ?? p.area,
    loc: [p.location.lat, p.location.lng],
    price: p.price_per_head_minor ? Math.round(p.price_per_head_minor / 100) : null,
    booking: p.booking_method,
    group: p.group_capacity,
    age: p.age_limit,
    status: p.status,
    listing: p.listing_status,
    conf: p.confidence,
    verified: rel(p.last_verified),
    seen: rel(p.last_seen),
    tags: p.tag_slugs,
    alcohol: p.serves_alcohol,
    diet: p.diet_support,
    allergens: p.allergen_data,
    // Mon..Sun, each "HH:MM-HH:MM" pairs joined by "+"; "" when closed that day.
    hours: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => (p.hours[d] ?? []).map(([a, b]) => `${a}-${b}`).join("+")),
    web: p.website,
    ig: p.instagram_handle,
    wa: Boolean(p.whatsapp_number),
  }));

const events = t.events
  .filter((e) => e.listing_status !== "removed" && e.listing_status !== "hidden")
  .map((e) => {
    const venue = e.place_id ? placeById.get(e.place_id) : null;
    return {
      id: e.id,
      title: e.title,
      category: e.category,
      subs: e.subcategories,
      placeId: e.place_id,
      venue: venue ? venue.name : e.venue_text,
      area: venue ? areaName.get(venue.area) ?? venue.area : e.area_id ? areaById.get(e.area_id) ?? null : null,
      loc: e.location ? [e.location.lat, e.location.lng] : null,
      start: rel(e.starts_at),
      end: rel(e.ends_at),
      price: e.price_from_minor === null ? null : Math.round(e.price_from_minor / 100),
      tickets: e.ticket_url,
      age: e.age_limit,
      status: e.status,
      label: e.label,
      conf: e.confidence,
      seen: rel(e.last_seen ?? e.first_seen),
    };
  });

const out = {
  note: "Generated from packages/fixtures by build-world.mjs. Made-up data only. Times are minutes from the anchor.",
  anchor: DEFAULT_ANCHOR.toISOString(),
  places,
  events,
  posters: posters.map((p) => ({ id: p.id, ...p.expected, note: p.note })),
};
const file = fileURLToPath(new URL("./world.json", import.meta.url));
writeFileSync(file, JSON.stringify(out) + "\n");
console.log(`world.json: ${places.length} places, ${events.length} events, ${out.posters.length} posters`);
