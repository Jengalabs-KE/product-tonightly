import { describe, expect, it } from "vitest";
import {
  creditLink,
  isSocialHost,
  outletFingerprint,
  toObservation,
  writeDiscoverySignals,
  type DiscoverySignal,
} from "../src/buzzSignals.js";
import type { Queryable } from "../src/db.js";

// Made-up ids and sites only.
const NOW = new Date("2027-02-05T16:00:00Z");
const KEY = "test-fingerprint-key-not-real";
const EVENT = "00000000-0000-4000-8000-000000008001";
const PLACE = "00000000-0000-4000-8000-000000000701";
const TIX = "00000000-0000-4000-8000-000000005002";
const PRESS = "00000000-0000-4000-8000-000000005005";
const POSTERS = "00000000-0000-4000-8000-000000005006";
const opts = { fingerprintKey: KEY, now: NOW };

function fakeDb(answer = (rows: unknown[]) => ({ written: rows.length, skipped: 0 })) {
  const calls: unknown[][] = [];
  const db: Queryable = {
    async query<R>(text: string, values?: unknown[]) {
      expect(text).toBe("select ranking.record_buzz($1::jsonb) as r");
      const rows = JSON.parse(String(values?.[0])) as unknown[];
      calls.push(rows);
      return { rows: [{ r: answer(rows) }] as R[] };
    },
  };
  return { db, calls };
}

describe("toObservation: ticket, press and poster signals keep their source", () => {
  it("a ticket signal is an event row on the ticketing family, keyed by the signal", () => {
    const row = toObservation({ type: "ticket", eventId: EVENT, sourceId: TIX, signal: "few_left", url: "https://tickets.example.test/e/1?ref=abc#top", observedAt: "2027-02-05T15:20:00Z" }, opts);
    expect(row).toEqual({
      kind: "event", item_id: EVENT, source_id: TIX, family: "ticketing", channel: "ticket_signal", voice_key: "few_left",
      voices: 1, mentions: 0, ticket_signal: "few_left", is_paid: false,
      url: "https://tickets.example.test/e/1", observed_at: "2027-02-05T15:20:00.000Z",
    });
  });

  it("a press piece is one mention, its outlet stored only as a keyed fingerprint", () => {
    const row = toObservation({ type: "press", kind: "place", itemId: PLACE, sourceId: PRESS, outlet: "www.CityGuide.example", url: "https://cityguide.example/best-bars", observedAt: NOW }, opts);
    expect(row).toMatchObject({ kind: "place", item_id: PLACE, source_id: PRESS, family: "press", channel: "mention", mentions: 1, voices: 1, is_paid: false });
    expect(row.voice_key).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(row)).not.toMatch(/cityguide\.example".*voice|CityGuide/);
    // The same outlet, however it is written, is the same voice; another key gives another fingerprint.
    expect(outletFingerprint("https://cityguide.example/other", KEY)).toBe(row.voice_key);
    expect(outletFingerprint("cityguide.example", "another-test-key-16")).not.toBe(row.voice_key);
  });

  it("a sponsored piece is marked paid (counts low, never as a mention)", () => {
    const row = toObservation({ type: "press", kind: "event", itemId: EVENT, sourceId: PRESS, outlet: "blog.example", isPaid: true, observedAt: NOW }, opts);
    expect(row.is_paid).toBe(true);
  });

  it("a forwarded poster is a count of people, with no number, name or link", () => {
    const extra = { phone: "+254700000000", name: "Someone" } as unknown as object;
    const row = toObservation({ type: "poster", kind: "event", itemId: EVENT, sourceId: POSTERS, people: 6, observedAt: NOW, ...extra }, opts);
    expect(row).toEqual({
      kind: "event", item_id: EVENT, source_id: POSTERS, family: "whatsapp", channel: "poster", voice_key: "*",
      voices: 6, mentions: 0, ticket_signal: null, is_paid: false, url: null, observed_at: NOW.toISOString(),
    });
    expect(JSON.stringify(row)).not.toMatch(/254|Someone|phone|name/);
  });

  it.each<[string, DiscoverySignal | Record<string, unknown>, RegExp]>([
    ["an Instagram link", { type: "press", kind: "place", itemId: PLACE, sourceId: PRESS, outlet: "blog.example", url: "https://www.instagram.com/p/abc", observedAt: NOW }, /instagram\.com/],
    ["a Facebook link", { type: "ticket", eventId: EVENT, sourceId: TIX, signal: "few_left", url: "https://m.facebook.com/events/1", observedAt: NOW }, /facebook\.com/],
    ["a TikTok outlet", { type: "press", kind: "place", itemId: PLACE, sourceId: PRESS, outlet: "tiktok.com", observedAt: NOW }, /not a press outlet/],
    ["an Instagram family row", { type: "instagram", kind: "place", itemId: PLACE, sourceId: PRESS, observedAt: NOW }, /only ticket, press and poster/],
    ["a link with a login", { type: "press", kind: "place", itemId: PLACE, sourceId: PRESS, outlet: "blog.example", url: "https://user:pw@blog.example/x", observedAt: NOW }, /login/],
    ["a javascript link", { type: "press", kind: "place", itemId: PLACE, sourceId: PRESS, outlet: "blog.example", url: "javascript:alert(1)", observedAt: NOW }, /http or https/],
    ["a bad id", { type: "ticket", eventId: "e1", sourceId: TIX, signal: "few_left", observedAt: NOW }, /eventId is not an id/],
    ["an unknown ticket signal", { type: "ticket", eventId: EVENT, sourceId: TIX, signal: "hot", observedAt: NOW }, /unknown ticket signal/],
    ["a time in the future", { type: "ticket", eventId: EVENT, sourceId: TIX, signal: "few_left", observedAt: "2027-02-05T17:00:00Z" }, /future/],
    ["no people on a poster", { type: "poster", kind: "event", itemId: EVENT, sourceId: POSTERS, people: 0, observedAt: NOW }, /people/],
    ["a short key", { type: "press", kind: "place", itemId: PLACE, sourceId: PRESS, outlet: "blog.example", observedAt: NOW, _key: true }, /fingerprint key/],
  ])("refuses %s", (_what, s, reason) => {
    const o = "_key" in s ? { fingerprintKey: "short", now: NOW } : opts;
    expect(() => toObservation(s as DiscoverySignal, o)).toThrow(reason);
  });

  it("knows the social sites by their subdomains too", () => {
    expect(isSocialHost("business.facebook.com")).toBe(true);
    expect(isSocialHost("vm.tiktok.com")).toBe(true);
    expect(isSocialHost("notinstagram.com")).toBe(false);
    expect(creditLink(undefined)).toBeNull();
  });
});

describe("writeDiscoverySignals", () => {
  it("sends good rows to record_buzz in batches and reports the bad ones by index", async () => {
    const { db, calls } = fakeDb();
    const signals: DiscoverySignal[] = [
      { type: "ticket", eventId: EVENT, sourceId: TIX, signal: "tier_sold_out", observedAt: NOW },
      { type: "press", kind: "place", itemId: PLACE, sourceId: PRESS, outlet: "a.example", observedAt: NOW, url: "https://instagram.com/p/1" },
      { type: "press", kind: "place", itemId: PLACE, sourceId: PRESS, outlet: "a.example", observedAt: NOW },
      { type: "poster", kind: "event", itemId: EVENT, sourceId: POSTERS, people: 3, observedAt: NOW },
    ];
    const res = await writeDiscoverySignals(db, signals, { ...opts, batchSize: 2 });
    expect(res).toEqual({ written: 3, skipped: 0, rejected: [{ index: 1, reason: "links to instagram.com are not taken from discovery" }] });
    expect(calls.map((c) => c.length)).toEqual([2, 1]);
    expect((calls.flat() as { source_id: string }[]).map((r) => r.source_id)).toEqual([TIX, PRESS, POSTERS]);
  });

  it("adds up what the database skipped and makes no call when nothing is left", async () => {
    const { db, calls } = fakeDb((rows) => ({ written: rows.length - 1, skipped: 1 }));
    expect(await writeDiscoverySignals(db, [{ type: "poster", kind: "event", itemId: EVENT, sourceId: POSTERS, people: 2, observedAt: NOW }], opts))
      .toEqual({ written: 0, skipped: 1, rejected: [] });
    const empty = fakeDb();
    expect(await writeDiscoverySignals(empty.db, [], opts)).toEqual({ written: 0, skipped: 0, rejected: [] });
    expect(empty.calls).toHaveLength(0);
    expect(calls).toHaveLength(1);
  });
});
