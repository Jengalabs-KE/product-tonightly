import { describe, expect, it } from "vitest";
import type { Queryable } from "../src/db.js";
import { runTrendingHourly } from "../src/trendingJob.js";

const HOUR = new Date("2026-12-04T18:00:00Z");
const CITY = "city-nairobi";
const at = "2026-12-04T17:30:00Z";

interface Stored {
  lists: { id: string; score: number; reasons: { signal: string; count: number }[]; jumpHeld?: boolean }[];
  queue: { id: string; jumpHeld?: boolean }[];
}

/** A fake database: returns the given inputs and records what the job stores. */
function fakeDb(inputs: Record<string, unknown>): { db: Queryable; stored: Stored } {
  const stored: Stored = { lists: [], queue: [] };
  const db: Queryable = {
    async query<R>(text: string, values: unknown[] = []) {
      if (text.includes("trending_inputs")) return { rows: [{ inputs }] as R[] };
      stored.lists = JSON.parse(values[1] as string);
      stored.queue = JSON.parse(values[2] as string);
      return { rows: [{ result: { items: stored.lists.length, queued: stored.queue.length } }] as R[] };
    },
  };
  return { db, stored };
}

const obs = (id: string, signal: string, count: number) => ({ kind: "place", id, cityId: CITY, signal, count, at });

const base = {
  asOf: HOUR.toISOString(),
  windowHours: 168,
  events: {},
  previous: {},
  queued: [],
  autoPublishScore: null,
};

describe("runTrendingHourly: guards", () => {
  const observations = [obs("jumper", "save", 9), obs("jumper", "take", 6), obs("steady", "save", 9), obs("steady", "take", 6)];

  it("holds nothing when there are no 24-hour-old scores", async () => {
    const { db, stored } = fakeDb({ ...base, observations });
    await runTrendingHourly(db, HOUR);
    expect(stored.lists).toHaveLength(2);
    expect(stored.lists.some((l) => l.jumpHeld)).toBe(false);
    expect(stored.queue.some((q) => q.jumpHeld)).toBe(false);
  });

  it("holds a burst on an item whose earlier score is 0 or missing", async () => {
    const zero = fakeDb({ ...base, observations, scoresDayBefore: { "place:jumper": 0, "place:steady": 0 } });
    await runTrendingHourly(zero.db, HOUR);
    expect(zero.stored.lists.filter((l) => l.jumpHeld).map((l) => l.id).sort()).toEqual(["jumper", "steady"]);
    const missing = fakeDb({ ...base, observations, scoresDayBefore: { "place:steady": 1 } });
    await runTrendingHourly(missing.db, HOUR);
    expect(missing.stored.lists.filter((l) => l.jumpHeld).map((l) => l.id)).toContain("jumper");
  });

  it("marks only the item that jumped ten times or more", async () => {
    const first = fakeDb({ ...base, observations });
    await runTrendingHourly(first.db, HOUR);
    const score = first.stored.lists[0]!.score;
    const { db, stored } = fakeDb({
      ...base,
      observations,
      scoresDayBefore: { "place:jumper": score / 10, "place:steady": score / 9.9 },
    });
    await runTrendingHourly(db, HOUR);
    expect(stored.lists.filter((l) => l.jumpHeld).map((l) => l.id)).toEqual(["jumper"]);
    expect(stored.queue.filter((q) => q.jumpHeld).map((q) => q.id)).toEqual(["jumper"]);
  });

  it("jumpFactor is an optional input", async () => {
    const first = fakeDb({ ...base, observations });
    await runTrendingHourly(first.db, HOUR);
    const score = first.stored.lists[0]!.score;
    const { db, stored } = fakeDb({ ...base, observations, scoresDayBefore: { "place:jumper": score / 3, "place:steady": score / 2.9 }, jumpFactor: 3 });
    await runTrendingHourly(db, HOUR);
    expect(stored.lists.filter((l) => l.jumpHeld).map((l) => l.id)).toEqual(["jumper"]);
  });

  it("maxSignalShare is an optional input, and raw counts stay raw", async () => {
    const one = [obs("p", "save", 9), obs("p", "take", 1)];
    const capped = fakeDb({ ...base, observations: one });
    await runTrendingHourly(capped.db, HOUR);
    const open = fakeDb({ ...base, observations: one, maxSignalShare: 1 });
    await runTrendingHourly(open.db, HOUR);
    expect(capped.stored.lists[0]!.score).toBeLessThan(open.stored.lists[0]!.score);
    expect(capped.stored.lists[0]!.reasons).toEqual(open.stored.lists[0]!.reasons);
    expect(capped.stored.lists[0]!.reasons).toEqual([{ signal: "save", count: 9 }, { signal: "take", count: 1 }]);
  });
});

describe("runTrendingHourly: ps22 pitch, pick and the lift", () => {
  const week = [obs("big", "save", 100), obs("big", "take", 50), obs("small", "save", 10), obs("small", "take", 4)];
  const categories = {
    "place:big": { cityId: CITY, category: "drinks" },
    "place:small": { cityId: CITY, category: "drinks" },
  };

  it("passes the baseline and categories through: the score is the lift", async () => {
    const { db, stored } = fakeDb({
      ...base,
      observations: week,
      baseline: { "place:big": { save: 400, take: 200 }, "place:small": { save: 20, take: 8 } },
      baselineDays: 28,
      categories,
    });
    await runTrendingHourly(db, HOUR);
    expect(stored.lists.map((l) => l.id)).toEqual(["small", "big"]);
    expect(stored.lists[0]!.score).toBeCloseTo(37 / 21, 3);
    expect(stored.lists[1]!.score).toBeCloseTo(1, 3);
  });

  it("passes the Plan counts through: more Plans lift higher than one Plan with the same RSVPs", async () => {
    const planned = [obs("one", "save", 5), obs("one", "rsvp", 20), obs("many", "save", 5), obs("many", "rsvp", 20)];
    const { db, stored } = fakeDb({
      ...base,
      observations: planned,
      baseline: {},
      categories: {},
      plans: { "place:one": { recent: 1, baseline: 0 }, "place:many": { recent: 6, baseline: 0 } },
    });
    await runTrendingHourly(db, HOUR);
    expect(stored.lists.map((l) => l.id)).toEqual(["many", "one"]);
    // No history: (10 + min(80, 6 x 13) + 5) / 5 and (10 + 13 + 5) / 5.
    expect(stored.lists[0]!.score).toBeCloseTo(93 / 5, 3);
    expect(stored.lists[1]!.score).toBeCloseTo(28 / 5, 3);
  });

  it("still runs on the old input shape (no baseline): the biggest count leads, as before", async () => {
    const { db, stored } = fakeDb({ ...base, observations: week });
    await runTrendingHourly(db, HOUR);
    expect(stored.lists.map((l) => l.id)).toEqual(["big", "small"]);
    expect(stored.lists[0]!.score).toBeGreaterThan(100);
  });

  it("stores pitch and pick counts, but never a count under 3", async () => {
    const { db, stored } = fakeDb({
      ...base,
      observations: [obs("p", "save", 4), obs("p", "take", 2), obs("p", "pitch", 3), obs("p", "pick", 2)],
    });
    await runTrendingHourly(db, HOUR);
    expect(stored.lists[0]!.reasons).toEqual([
      { signal: "save", count: 4 },
      { signal: "pitch", count: 3 },
      { signal: "take", count: 2 },
    ]);
  });
});
