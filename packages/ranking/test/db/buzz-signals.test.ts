import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeDiscoverySignals } from "../../src/buzzSignals.js";
import { connect } from "../../scripts/db.js";

// B46 step 3: discovery's ticket, press and poster signals land in ranking.buzz_observations with their
// source. Self-contained (made-up sources, place and event, rolled back); it does not need the fixture world.

const pid = (n: string) => `00000000-0000-4000-8000-${n.padStart(12, "0")}`;
const PLACE = pid("b46701");
const EVENT = pid("b46801");
const TIX = pid("b46502");
const PRESS = pid("b46505");
const POSTERS = pid("b46506");
const PAUSED = pid("b46503");
const NOW = new Date(Date.now() - 60_000);
const opts = { fingerprintKey: "test-fingerprint-key-not-real", now: new Date() };

let db: pg.Client;

/** Always rolled back. Not ./setup.js: that loads the fixture world, which this test does not need. */
async function inTx(fn: () => Promise<void>) {
  await db.query("begin");
  try {
    await fn();
  } finally {
    await db.query("rollback");
  }
}
beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});

async function world() {
  await db.query(
    `insert into public.sources (id, key, type, name, url_or_handle, licence_class) values
       ($1, 'b46w_tix', 'site', 'Tickets (test)', 'b46w-tix', 'public_page'),
       ($2, 'b46w_press', 'feed', 'City guide (test)', 'b46w-press', 'public_page'),
       ($3, 'b46w_posters', 'partner', 'Poster queue (test)', 'b46w-posters', 'public_page'),
       ($4, 'b46w_paused', 'site', 'Paused (test)', 'b46w-paused', 'public_page')`,
    [TIX, PRESS, POSTERS, PAUSED],
  );
  await db.query("update public.sources set paused = true where id = $1", [PAUSED]);
  await db.query(
    `insert into public.places (id, name, category, location, listing_status, source_ids)
     values ($1, 'Test Buzz Writer', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}')`,
    [PLACE],
  );
  await db.query(
    `insert into public.events (id, place_id, title, category, starts_at, ends_at, status, listing_status)
     values ($1, $2, 'Test Writer Night', 'nightlife', now() + interval '2 days', now() + interval '54 hours', 'scheduled', 'live')`,
    [EVENT, PLACE],
  );
}

const rows = async () =>
  (await db.query<{ family: string; channel: string; source: string; voice_key: string; voices: number; mentions: number; ticket_signal: string | null; url: string | null; is_paid: boolean }>(
    `select o.family, o.channel, s.name as source, o.voice_key, o.voices, o.mentions, o.ticket_signal, o.url, o.is_paid
       from ranking.buzz_observations o join public.sources s on s.id = o.source_id
      where o.item_id in ($1, $2) order by o.family, o.channel, o.is_paid`, [PLACE, EVENT])).rows;

describe("discovery buzz writer against the database", () => {
  it("writes ticket, press and poster rows with their source, and repeats safely", async () => {
    await inTx(async () => {
      await world();
      const signals = [
        { type: "ticket" as const, eventId: EVENT, sourceId: TIX, signal: "few_left" as const, url: "https://tickets.example.test/e/1?utm=x", observedAt: NOW },
        { type: "press" as const, kind: "place" as const, itemId: PLACE, sourceId: PRESS, outlet: "cityguide.example", url: "https://cityguide.example/best", observedAt: NOW },
        { type: "press" as const, kind: "place" as const, itemId: PLACE, sourceId: PRESS, outlet: "www.cityguide.example", observedAt: NOW },
        { type: "poster" as const, kind: "event" as const, itemId: EVENT, sourceId: POSTERS, people: 4, observedAt: NOW },
        { type: "poster" as const, kind: "event" as const, itemId: EVENT, sourceId: PAUSED, people: 9, observedAt: NOW },
      ];
      const first = await writeDiscoverySignals(db, signals, opts);
      // The two press rows are one outlet on one day: one row. The paused source is skipped.
      expect(first).toEqual({ written: 3, skipped: 2, rejected: [] });
      const got = await rows();
      expect(got.map((r) => [r.family, r.channel, r.source, r.voices, r.mentions, r.ticket_signal, r.url])).toEqual([
        ["press", "mention", "City guide (test)", 1, 1, null, "https://cityguide.example/best"],
        ["ticketing", "ticket_signal", "Tickets (test)", 1, 0, "few_left", "https://tickets.example.test/e/1"],
        ["whatsapp", "poster", "Poster queue (test)", 4, 0, null, null],
      ]);
      expect(got.find((r) => r.family === "press")!.voice_key).toMatch(/^[0-9a-f]{32}$/);

      const again = await writeDiscoverySignals(db, signals, opts);
      expect(again.written).toBe(3);
      expect(await rows()).toEqual(got);

      // One row under the press source, so a purge or pause of that source reaches it.
      expect((await db.query("select count(*)::int as n from ranking.buzz_observations where source_id = $1", [PRESS])).rows[0]).toEqual({ n: 1 });
    });
  });

  it("feeds the hourly job: a ticket signal becomes Selling fast with its seller's name", async () => {
    await inTx(async () => {
      await world();
      await writeDiscoverySignals(db, [{ type: "ticket", eventId: EVENT, sourceId: TIX, signal: "tier_sold_out", observedAt: NOW }], opts);
      await db.query("select ranking.refresh_buzz(now())");
      const b = (await db.query<{ label: string; ticket: { source: string; signal: string } }>(
        "select label, ticket from ranking.buzz where kind = 'event' and id = $1", [EVENT])).rows[0];
      expect(b?.label).toBe("selling_fast");
      expect(b?.ticket).toMatchObject({ source: "Tickets (test)", signal: "tier_sold_out" });
    });
  });
});
