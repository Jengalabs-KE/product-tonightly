import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  autoPublishAllowed,
  decay,
  queueEntries,
  reasonWords,
  scoreTrending,
  trendingFeed,
  type TrendingEntry,
  type TrendingEventFacts,
  type TrendingObservation,
} from "../src/trending.js";

const NOW = new Date("2026-12-04T18:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const NBO = "city-nairobi";
const MSA = "city-mombasa";

function obs(id: string, signal: TrendingObservation["signal"], count: number, ageH: number, kind: "place" | "event" = "place", cityId = NBO): TrendingObservation {
  return { kind, id, cityId, signal, count, at: hoursAgo(ageH) };
}

const onTonight: TrendingEventFacts = { startsAt: "2026-12-04T20:00:00Z", endsAt: "2026-12-05T02:00:00Z" };

describe("decay", () => {
  it("halves after one half-life and keeps fresh signals whole", () => {
    expect(decay(0, 24)).toBe(1);
    expect(decay(24, 24)).toBeCloseTo(0.5);
    expect(decay(48, 24)).toBeCloseTo(0.25);
  });
  it("never grows with age", () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 500, noNaN: true }), fc.double({ min: 0, max: 500, noNaN: true }), (a, b) => {
      const [lo, hi] = a < b ? [a, b] : [b, a];
      return decay(hi, 24) <= decay(lo, 24);
    }));
  });
});

describe("scoreTrending: score order", () => {
  it("ranks the item with more recent real signals higher", () => {
    const lists = scoreTrending(
      [
        obs("busy", "save", 10, 2), obs("busy", "take", 4, 3),
        obs("quiet", "save", 3, 2), obs("quiet", "take", 2, 3),
      ],
      { now: NOW },
    );
    expect(lists).toHaveLength(1);
    expect(lists[0]!.items.map((i) => i.id)).toEqual(["busy", "quiet"]);
    expect(lists[0]!.items.map((i) => i.rank)).toEqual([1, 2]);
  });

  it("old signals decay: the same counts a week ago lose to fewer counts today", () => {
    const lists = scoreTrending(
      [
        obs("last-week", "save", 20, 150), obs("last-week", "take", 10, 150),
        obs("today", "save", 4, 1), obs("today", "take", 2, 1),
      ],
      { now: NOW },
    );
    expect(lists[0]!.items[0]!.id).toBe("today");
    expect(lists[0]!.items[1]!.id).toBe("last-week");
  });

  it("drops signals older than the window entirely", () => {
    const lists = scoreTrending([obs("old", "save", 50, 200), obs("old", "take", 50, 200)], { now: NOW });
    expect(lists).toEqual([]);
  });

  it("keeps separate lists for events and places, by city", () => {
    const lists = scoreTrending(
      [
        obs("p1", "save", 5, 1), obs("p1", "take", 2, 1),
        obs("e1", "rsvp", 5, 1, "event"), obs("e1", "link_out", 3, 1, "event"),
        obs("p2", "save", 5, 1, "place", MSA), obs("p2", "take", 2, 1, "place", MSA),
      ],
      { now: NOW },
      new Map([["e1", onTonight]]),
    );
    expect(lists.map((l) => `${l.cityId}/${l.kind}`)).toEqual([`${NBO}/event`, `${NBO}/place`, `${MSA}/place`].sort());
  });

  it("weights an RSVP above a link-out", () => {
    const lists = scoreTrending(
      [
        obs("a", "rsvp", 5, 1, "event"), obs("a", "save", 1, 1, "event"),
        obs("b", "link_out", 5, 1, "event"), obs("b", "save", 1, 1, "event"),
      ],
      { now: NOW },
      new Map([["a", onTonight], ["b", onTonight]]),
    );
    expect(lists[0]!.items.map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("caps each list at the limit", () => {
    const many = Array.from({ length: 30 }, (_, i) => [obs(`p${i}`, "save", 5 + i, 1), obs(`p${i}`, "take", 1, 1)]).flat();
    const lists = scoreTrending(many, { now: NOW, limit: 10 });
    expect(lists[0]!.items).toHaveLength(10);
    expect(lists[0]!.items[0]!.id).toBe("p29");
  });

  it("gives the reasons as raw counts, largest first", () => {
    const [list] = scoreTrending([obs("p", "save", 3, 1), obs("p", "take", 7, 2), obs("p", "save", 2, 30)], { now: NOW });
    expect(list!.items[0]!.reasons).toEqual([{ signal: "take", count: 7 }, { signal: "save", count: 5 }]);
    expect(list!.items[0]!.total).toBe(12);
    expect(list!.items[0]!.last24h).toBe(10);
  });
});

describe("scoreTrending: cold start and real counts only", () => {
  it("no activity gives no lists (the feed shows nothing)", () => {
    expect(scoreTrending([], { now: NOW })).toEqual([]);
  });

  it("too little activity does not trend", () => {
    expect(scoreTrending([obs("p", "save", 2, 1), obs("p", "take", 1, 1)], { now: NOW })).toEqual([]);
  });

  it("one channel alone cannot push an item onto the list", () => {
    expect(scoreTrending([obs("p", "buzz_mention", 500, 1)], { now: NOW })).toEqual([]);
  });

  it("one account alone cannot push an item onto the list, however often it acts (finding 7)", () => {
    // Seven days of link taps and a save: enough counts and two signals, but one person.
    const own = [obs("mine", "link_out", 7, 1), obs("mine", "save", 1, 1), obs("ours", "link_out", 7, 1), obs("ours", "save", 1, 1)];
    const people = new Map([["place:mine", 1], ["place:ours", 3]]);
    const lists = scoreTrending(own, { now: NOW, people });
    expect(lists[0]!.items.map((i) => i.id)).toEqual(["ours"]);
    // An item the database gave no people count for does not trend either.
    expect(scoreTrending(own, { now: NOW, people: new Map() })).toEqual([]);
    // The least number of people is a setting.
    expect(scoreTrending(own, { now: NOW, people, minPeople: 1 })[0]!.items).toHaveLength(2);
    expect(scoreTrending(own, { now: NOW, people, minPeople: 4 })).toEqual([]);
    // Without people counts (older inputs) the count rules alone decide, as before.
    expect(scoreTrending(own, { now: NOW })[0]!.items).toHaveLength(2);
  });

  it("ignores zero, negative and non-numeric counts", () => {
    const bad = [obs("p", "save", 0, 1), obs("p", "take", -9, 1), { ...obs("p", "save", 1, 1), count: Number.NaN }];
    expect(scoreTrending(bad, { now: NOW })).toEqual([]);
  });

  it("an event over already never trends, and one with unknown dates does not either", () => {
    const signals = [obs("over", "rsvp", 20, 1, "event"), obs("over", "save", 5, 1, "event"), obs("unknown", "rsvp", 20, 1, "event"), obs("unknown", "save", 5, 1, "event")];
    const lists = scoreTrending(signals, { now: NOW }, new Map([["over", { startsAt: "2026-12-03T20:00:00Z", endsAt: "2026-12-04T01:00:00Z" }]]));
    expect(lists).toEqual([]);
  });

  it("new_source counts only for events", () => {
    expect(scoreTrending([obs("p", "new_source", 10, 1), obs("p", "save", 1, 1)], { now: NOW })).toEqual([]);
  });

  it("every score comes from its counts: no counts, no score", () => {
    fc.assert(fc.property(fc.array(fc.record({ id: fc.constantFrom("a", "b", "c"), n: fc.integer({ min: -3, max: 30 }), age: fc.integer({ min: 0, max: 300 }) })), (rows) => {
      const lists = scoreTrending(rows.flatMap((r) => [obs(r.id, "save", r.n, r.age), obs(r.id, "take", r.n, r.age)]), { now: NOW });
      return lists.every((l) => l.items.every((it) => it.total >= 5 && it.score > 0));
    }));
  });
});

describe("queueEntries: new and rising items enter the admin queue with reasons", () => {
  const facts = new Map([["fresh", { ...onTonight, firstSeenAt: hoursAgo(10) }], ["e2", onTonight]]);
  const lists = scoreTrending(
    [
      obs("fresh", "new_source", 3, 1, "event"), obs("fresh", "rsvp", 6, 1, "event"),
      obs("e2", "rsvp", 4, 1, "event"), obs("e2", "save", 2, 1, "event"),
      obs("p-steady", "save", 10, 1), obs("p-steady", "take", 2, 1),
      obs("p-up", "save", 8, 1), obs("p-up", "take", 1, 1),
    ],
    { now: NOW },
    facts,
  );
  const score = (id: string) => lists.flatMap((l) => l.items).find((i) => i.id === id)!.score;

  it("a newly found event enters with why new_event and its counts", () => {
    const q = queueEntries(lists, new Map());
    const fresh = q.find((e) => e.id === "fresh")!;
    expect(fresh.why).toBe("new_event");
    expect(fresh.reasonText).toContain("6 RSVPs");
    expect(fresh.reasonText).toContain("3 new listing sources");
  });

  it("an item new to the list enters; one that holds its place does not", () => {
    const prev = new Map([["place:p-steady", { rank: 1, score: score("p-steady") }]]);
    const q = queueEntries(lists, prev);
    expect(q.map((e) => e.id).sort()).toEqual(["e2", "fresh", "p-up"]);
    expect(q.find((e) => e.id === "p-up")!.why).toBe("entered");
  });

  it("a climber enters as rising, with where it came from", () => {
    const prev = new Map([
      ["place:p-steady", { rank: 1, score: score("p-steady") }],
      ["place:p-up", { rank: 9, score: score("p-up") }],
      ["event:fresh", { rank: 1, score: score("fresh") }],
      ["event:e2", { rank: 2, score: score("e2") / 3 }],
    ]);
    const q = queueEntries(lists, prev);
    expect(q.find((e) => e.id === "p-up")).toMatchObject({ why: "rising" });
    expect(q.find((e) => e.id === "p-up")!.reasonText).toMatch(/^Up from #9 to #2 · /);
    expect(q.find((e) => e.id === "e2")).toMatchObject({ why: "rising" });
    expect(q.find((e) => e.id === "e2")!.reasonText).toMatch(/^Score up 200% at #2/);
    expect(q.find((e) => e.id === "fresh")).toBeUndefined();
  });

  it("an item already in the queue is not queued twice", () => {
    const q = queueEntries(lists, new Map(), { alreadyQueued: new Set(["event:fresh"]) });
    expect(q.find((e) => e.id === "fresh")).toBeUndefined();
  });

  it("a cold start queues nothing", () => {
    expect(queueEntries(scoreTrending([], { now: NOW }), new Map())).toEqual([]);
  });

  it("words reasons in plain English, singular and plural", () => {
    expect(reasonWords([{ signal: "rsvp", count: 1 }, { signal: "take", count: 2 }])).toBe("1 RSVP, 2 Takes");
  });
});

describe("trendingFeed and publishing", () => {
  const e = (id: string, rank: number, status: TrendingEntry["status"], over: Partial<TrendingEntry> = {}): TrendingEntry => ({
    kind: "place", id, cityId: NBO, rank, status, publishedAt: status === "published" ? "2026-12-04T17:00:00Z" : null, ...over,
  });

  it("shows only published items, best rank first", () => {
    const feed = trendingFeed([e("w", 1, "waiting"), e("b", 3, "published"), e("a", 2, "published"), e("r", 1, "rejected")], NBO, "place");
    expect(feed.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("a published item shows; before publish the feed is empty", () => {
    const waiting = [e("p", 1, "waiting")];
    expect(trendingFeed(waiting, NBO, "place")).toEqual([]);
    const published = [{ ...waiting[0]!, status: "published" as const, publishedAt: "2026-12-04T18:00:00Z" }];
    expect(trendingFeed(published, NBO, "place").map((x) => x.id)).toEqual(["p"]);
  });

  it("keeps cities and kinds apart", () => {
    const all = [e("p", 1, "published"), e("m", 1, "published", { cityId: MSA }), e("ev", 1, "published", { kind: "event" })];
    expect(trendingFeed(all, NBO, "place").map((x) => x.id)).toEqual(["p"]);
    expect(trendingFeed(all, NBO, "event").map((x) => x.id)).toEqual(["ev"]);
  });

  it("auto-publish is off unless a threshold is set and reached", () => {
    expect(autoPublishAllowed(999, null)).toBe(false);
    expect(autoPublishAllowed(999, undefined)).toBe(false);
    expect(autoPublishAllowed(999, 0)).toBe(false);
    expect(autoPublishAllowed(10, 50)).toBe(false);
    expect(autoPublishAllowed(50, 50)).toBe(true);
  });
});
