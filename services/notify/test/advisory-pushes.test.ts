import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config";
import type { Tx } from "../src/db";
import { produceFavouritePlaceEvents, produceNewNearYou, rankingIdeas } from "../src/producers";
import { produceSavedPlaceAlerts } from "../src/producers/saved-place";

/**
 * Area advisories in the notify pushes (ps30 fix 1), without a database: the three pushes that choose
 * places or events (Thursday weekend ideas, "new this week", "event at your favourite place") ask the
 * shared SQL helper `private.area_hidden_at` for the day that matters. The behaviour on real rows is
 * in test/db/advisory-pushes.test.ts (needs the local database; written, run on the server).
 */

interface Call {
  text: string;
  values: unknown[];
}

function fakeTx(answer: (text: string, n: number) => unknown[]) {
  const calls: Call[] = [];
  const run = (text: string, values: unknown[]) => {
    calls.push({ text: text.replace(/\s+/g, " "), values });
    return Promise.resolve(answer(text, calls.length));
  };
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => run(strings.join("?"), values)) as unknown as { json: (x: unknown) => unknown };
  sql.json = (x: unknown) => x;
  const tx = Object.assign(sql, {
    savepoint: async (fn: (sp: typeof sql) => Promise<unknown>) => fn(sql),
    unsafe: (text: string, values: unknown[] = []) => run(text, values),
  }) as unknown as Tx;
  return { tx, calls };
}

const SATURDAY_NOON = new Date("2027-02-06T09:00:00.000Z"); // 12:00 in Nairobi
const NOW = new Date("2027-02-04T13:00:00.000Z");

describe("Thursday weekend ideas", () => {
  it("asks the area rule for Saturday noon and still sends the other ideas it is given", async () => {
    const { tx, calls } = fakeTx(() => [
      { kind: "place", id: "p1", display: { name: "Hornbill Taproom" }, flags: [] },
      { kind: "event", id: "e1", display: { title: "Salsa night" }, flags: [] },
      { kind: "place", id: "p2", display: { name: "Saffron Yard" }, flags: [] },
    ]);
    const got = await rankingIdeas.forUser(tx, "00000000-0000-4000-8000-000000000001", SATURDAY_NOON);
    expect(got.map((i) => i.title)).toEqual(["Hornbill Taproom", "Salsa night", "Saffron Yard"]);
    const q = calls[0]!;
    expect(q.text).toMatch(/not private\.area_hidden_at\(/);
    expect(q.text).toMatch(/private\.place_area\(f\.id\)/);
    expect(q.text).toMatch(/private\.event_area\(f\.id\)/);
    expect(q.values).toContain(SATURDAY_NOON.toISOString());
  });
});

describe("event at your favourite place", () => {
  it("leaves out an event whose area is hidden on the event's own day", async () => {
    const { tx, calls } = fakeTx(() => []);
    await produceFavouritePlaceEvents(tx, { cfg: DEFAULT_CONFIG, now: NOW });
    expect(calls[0]!.text).toMatch(/not private\.area_hidden_at\(private\.event_area\(e\.id\), e\.starts_at\)/);
  });
});

// The notify.alerts job runs produceSavedPlaceAlerts (src/jobs.ts), so the real path is this one.
describe("saved-place alerts (the notify.alerts path)", () => {
  it("asks the area rule for the event at its own start", async () => {
    const { tx, calls } = fakeTx(() => []);
    await produceSavedPlaceAlerts(tx, { cfg: DEFAULT_CONFIG, now: NOW });
    const events = calls.find((c) => /from public\.events e/.test(c.text) || /join public\.events e/.test(c.text))!;
    expect(events.text).toMatch(/not private\.area_hidden_at\(private\.event_area\(e\.id\), e\.starts_at\)/);
  });

  it("asks the area rule for the offer's place today and tomorrow", async () => {
    const { tx, calls } = fakeTx(() => []);
    await produceSavedPlaceAlerts(tx, { cfg: DEFAULT_CONFIG, now: NOW });
    const offers = calls.find((c) => /join public\.deals d/.test(c.text))!;
    expect(offers.text.match(/private\.area_hidden_at\(private\.place_area\(d\.place_id\)/g)).toHaveLength(2);
    expect(offers.text).toMatch(/\$2::timestamptz\)/);
    expect(offers.text).toMatch(/\$2::timestamptz \+ interval '24 hours'\)/);
    expect(offers.values).toContain(NOW.toISOString());
  });

  it("is wired into the notify.alerts job", async () => {
    const { readFileSync } = await import("node:fs");
    const jobs = readFileSync(new URL("../src/jobs.ts", import.meta.url), "utf8");
    expect(jobs).toMatch(/produceSavedPlaceAlerts/);
  });
});

describe("new this week", () => {
  it("leaves out a place whose area is hidden today or tomorrow, and still offers the others", async () => {
    const { tx, calls } = fakeTx((text) =>
      /from public\.users u/.test(text)
        ? [{ userId: "00000000-0000-4000-8000-000000000001", areaIds: ["00000000-0000-4000-8000-0000000a0001"] }]
        : [],
    );
    await produceNewNearYou(tx, { cfg: DEFAULT_CONFIG, now: NOW });
    const feed = calls.find((c) => /ranking\.feed/.test(c.text))!;
    expect(feed.text.match(/private\.area_hidden_at\(private\.place_area\(pl\.id\)/g)).toHaveLength(2);
    expect(feed.values).toContain(NOW.toISOString());
    expect(feed.values).toContain(new Date(NOW.getTime() + 24 * 3_600_000).toISOString());
  });
});
