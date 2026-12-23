/**
 * An event in a search answer carries its exact spot, so the map can pin it. An event with no spot
 * carries none. Made-up events, in a rolled-back transaction.
 */
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "../../scripts/db.js";
import { AT, inTx, ranking } from "./setup.js";

let db: pg.Client;
beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db?.end();
});

const here = { lat: -1.2676, lng: 36.8108 };
/** In every made-up name, so a search by name finds these and nothing else. */
const WORD = "Zzspot";

async function event(name: string, spot: { lat: number; lng: number } | null): Promise<string> {
  return (await db.query<{ id: string }>(
    `insert into public.events (title, category, starts_at, ends_at, city_id, venue_text, venue_location, listing_status, status, confidence, last_checked)
     values ($1, 'events', $2::timestamptz + interval '1 hour', $2::timestamptz + interval '4 hours',
             (select id from public.cities where slug = 'nairobi'), 'Made-up Hall',
             case when $3::float8 is not null then extensions.st_setsrid(extensions.st_makepoint($4, $3), 4326)::extensions.geography end,
             'live', 'scheduled', 0.9, $2::timestamptz - interval '1 day')
     returning id`,
    [`${WORD} ${name}`, AT, spot?.lat ?? null, spot?.lng ?? null])).rows[0]!.id;
}

describe("search: where an event is", () => {
  it("gives the event's spot, and none for an event without one", async () => {
    await inTx(db, async () => {
      const spot = { lat: -1.2641, lng: 36.8032 };
      const placed = await event("Quiz", spot);
      const unplaced = await event("Poetry", null);
      const res = await ranking(db).search(null, { q: WORD, kinds: ["event"], at: AT, ...here });
      const display = new Map(res.results.map((r) => [r.id, r.display as { lat?: number; lng?: number }]));
      expect(display.get(placed)!.lat).toBeCloseTo(spot.lat, 5);
      expect(display.get(placed)!.lng).toBeCloseTo(spot.lng, 5);
      expect(display.get(unplaced)).toBeDefined();
      expect(display.get(unplaced)!.lat).toBeUndefined();
      expect(display.get(unplaced)!.lng).toBeUndefined();
    });
  });
});
