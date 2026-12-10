import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  DEFAULT_WEIGHTS,
  TRENDING_ROW_LIFT,
  autoPublishAllowed,
  capSignalShare,
  decay,
  liftOf,
  splitTrendRows,
  trendRowOf,
  type TrendingItem,
  type TrendingSignal,
  holdJumps,
  jumpHeld,
  keepInGrace,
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

  it("a held item never passes auto-publish, however high its score", () => {
    expect(autoPublishAllowed(999, 50, true)).toBe(false);
    expect(autoPublishAllowed(999, 50, false)).toBe(true);
  });
});

describe("scoreTrending: no single signal carries an item (max_signal_share)", () => {
  // Weight 1 for both signals and age 0, so the weighted parts are exactly the counts.
  const even = { now: NOW, weights: { save: 1, take: 1 } };
  const split = [obs("p", "save", 9, 0), obs("p", "take", 1, 0)];

  it("with a 9:1 split the larger signal gives at most 60% of the score", () => {
    const item = scoreTrending(split, even)[0]!.items[0]!;
    // The 9 is cut to 1 * 0.6 / 0.4 = 1.5, so the score is 1 + 1.5.
    expect(item.score).toBeCloseTo(2.5, 6);
    expect(1.5 / item.score).toBeCloseTo(0.6, 6);
  });

  it("raw counts and reasons stay raw", () => {
    const item = scoreTrending(split, even)[0]!.items[0]!;
    expect(item.reasons).toEqual([{ signal: "save", count: 9 }, { signal: "take", count: 1 }]);
    expect(item.total).toBe(10);
  });

  it("a share of 1 or more means no cap", () => {
    expect(scoreTrending(split, { ...even, maxSignalShare: 1 })[0]!.items[0]!.score).toBeCloseTo(10, 6);
    expect(scoreTrending(split, { ...even, maxSignalShare: 5 })[0]!.items[0]!.score).toBeCloseTo(10, 6);
  });

  it("the share is a setting; a smaller share cuts harder", () => {
    // 0.5: the 9 is cut to 1.
    expect(scoreTrending(split, { ...even, maxSignalShare: 0.5 })[0]!.items[0]!.score).toBeCloseTo(2, 6);
  });

  it("a split already inside the share is not touched", () => {
    const items = [obs("q", "save", 6, 0), obs("q", "take", 4, 0)];
    expect(scoreTrending(items, even)[0]!.items[0]!.score).toBeCloseTo(10, 6);
  });

  it("a bad share falls back to the default", () => {
    expect(scoreTrending(split, { ...even, maxSignalShare: 0 })[0]!.items[0]!.score).toBeCloseTo(2.5, 6);
    expect(scoreTrending(split, { ...even, maxSignalShare: Number.NaN })[0]!.items[0]!.score).toBeCloseTo(2.5, 6);
  });

  it("no signal ever gives more than the share of the score (default 0.6)", () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: 0.001, max: 1000, noNaN: true }), { minLength: 2, maxLength: 6 }), (parts) => {
        const total = capSignalShare(parts);
        const sorted = [...parts].sort((a, b) => b - a);
        const rest = sorted.slice(1).reduce((s, x) => s + x, 0);
        // What the largest signal kept is the total less the others; the others are never touched.
        return (total - rest) / total <= 0.6 + 1e-9 && total <= sorted[0]! + rest + 1e-9;
      }),
    );
  });

  it("a signal on its own has no rest to stand on, so it scores nothing", () => {
    expect(capSignalShare([10])).toBe(0);
    expect(capSignalShare([])).toBe(0);
  });
});

describe("keepInGrace: an entry that fell below the guards keeps its place for a while", () => {
  it("is kept after 2 hours below the guards, and is not after 3", () => {
    expect(keepInGrace({ belowSince: hoursAgo(2), now: NOW })).toBe(true);
    expect(keepInGrace({ belowSince: hoursAgo(2.99), now: NOW })).toBe(true);
    expect(keepInGrace({ belowSince: hoursAgo(3), now: NOW })).toBe(false);
    expect(keepInGrace({ belowSince: hoursAgo(4), now: NOW })).toBe(false);
  });

  it("grace_hours is a setting", () => {
    expect(keepInGrace({ belowSince: hoursAgo(4), now: NOW }, 6)).toBe(true);
    expect(keepInGrace({ belowSince: hoursAgo(1), now: NOW }, 0)).toBe(false);
  });

  it("a sold out item is never kept", () => {
    expect(keepInGrace({ belowSince: hoursAgo(0), now: NOW, state: "sold_out" })).toBe(false);
  });

  it("a cancelled item is never kept", () => {
    expect(keepInGrace({ belowSince: hoursAgo(0), now: NOW, state: "cancelled" })).toBe(false);
  });

  it("an ended item is never kept", () => {
    expect(keepInGrace({ belowSince: hoursAgo(0), now: NOW, state: "ended" })).toBe(false);
  });

  it("with no stamp, or one that is not a date, it is not kept", () => {
    expect(keepInGrace({ belowSince: null, now: NOW })).toBe(false);
    expect(keepInGrace({ belowSince: undefined, now: NOW })).toBe(false);
    expect(keepInGrace({ belowSince: "not a date", now: NOW })).toBe(false);
  });

  it("a stamp in the future (clock skew) counts as just fell", () => {
    expect(keepInGrace({ belowSince: hoursAgo(-1), now: NOW })).toBe(true);
  });
});

describe("jump hold: a ten-times jump waits for a person", () => {
  it("is held at 10 times the score 24 hours before, and not at 9.9 times", () => {
    expect(jumpHeld(100, 10)).toBe(true);
    expect(jumpHeld(41, 3)).toBe(true);
    expect(jumpHeld(99, 10)).toBe(false);
    expect(jumpHeld(9.9, 1)).toBe(false);
    expect(jumpHeld(10, 1)).toBe(true);
  });

  it("jump_factor is a setting", () => {
    expect(jumpHeld(30, 10, 3)).toBe(true);
    expect(jumpHeld(29, 10, 3)).toBe(false);
  });

  it("with no earlier score above 0, a burst is a jump from nothing and is held", () => {
    expect(jumpHeld(500, 0)).toBe(true);
    expect(jumpHeld(500, -1)).toBe(true);
    expect(jumpHeld(500, null)).toBe(true);
    expect(jumpHeld(500, undefined)).toBe(true);
    expect(jumpHeld(500, Number.NaN)).toBe(true);
  });

  it("a score of 0 or not a number is never held", () => {
    expect(jumpHeld(0, 0)).toBe(false);
    expect(jumpHeld(Number.NaN, 5)).toBe(false);
  });

  const lists = scoreTrending(
    [obs("jumper", "save", 9, 0), obs("jumper", "take", 6, 0), obs("steady", "save", 9, 0), obs("steady", "take", 6, 0)],
    { now: NOW, weights: { save: 1, take: 1 } },
  );
  const score = lists[0]!.items[0]!.score;

  it("marks the item whose score is ten times its score yesterday", () => {
    const held = holdJumps(lists, new Map([["place:jumper", score / 10], ["place:steady", score / 9.9]]));
    expect([...held]).toEqual(["place:jumper"]);
  });

  it("with no 24-hour data at all (input absent) nothing is held", () => {
    expect(holdJumps(lists, undefined).size).toBe(0);
  });

  it("an item missing from the 24-hour scores, or at 0, is held as a jump from nothing", () => {
    expect([...holdJumps(lists, new Map([["place:steady", score / 2]]))]).toEqual(["place:jumper"]);
    expect([...holdJumps(lists, new Map([["place:jumper", 0], ["place:steady", score / 2]]))]).toEqual(["place:jumper"]);
    expect(holdJumps(lists, new Map()).size).toBe(2);
  });

  it("a held item cannot auto-publish even with the rule on", () => {
    const held = holdJumps(lists, new Map([["place:jumper", score / 10], ["place:steady", score / 2]]));
    const it = lists[0]!.items.find((i) => i.id === "jumper")!;
    expect(autoPublishAllowed(it.score, 1, held.has("place:jumper"))).toBe(false);
    expect(autoPublishAllowed(it.score, 1, held.has("place:steady"))).toBe(true);
  });
});

describe("ps22: pitch and pick signals", () => {
  it("weighs a pitch 2 and a pick 3, and words them for the admin", () => {
    expect(DEFAULT_WEIGHTS.pitch).toBe(2);
    expect(DEFAULT_WEIGHTS.pick).toBe(3);
    expect(reasonWords([{ signal: "pick", count: 4 }, { signal: "pitch", count: 3 }])).toBe("4 plan picks, 3 plan pitches");
    expect(reasonWords([{ signal: "pick", count: 1 }])).toBe("1 plan pick");
  });

  it("scores pitches and picks with their weights", () => {
    const item = scoreTrending([obs("p", "save", 3, 0), obs("p", "pitch", 3, 0), obs("p", "pick", 3, 0)], { now: NOW, maxSignalShare: 1 })[0]!.items[0]!;
    // save 3 x 2 + pitch 3 x 2 + pick 3 x 3.
    expect(item.score).toBeCloseTo(21, 6);
    expect(item.reasons).toEqual([{ signal: "pick", count: 3 }, { signal: "pitch", count: 3 }, { signal: "save", count: 3 }]);
  });

  it("still ignores a signal it does not know", () => {
    const odd = { ...obs("p", "save", 9, 0), signal: "booking" as TrendingSignal };
    const lists = scoreTrending([obs("p", "save", 3, 0), obs("p", "take", 2, 0), odd], { now: NOW });
    expect(lists[0]!.items[0]!.reasons.map((r) => r.signal)).toEqual(["save", "take"]);
    expect(lists[0]!.items[0]!.total).toBe(5);
  });

  it("one Plan's pitch, pick and RSVPs alone cannot put an item on the list", () => {
    const onePlan = [obs("p", "pitch", 1, 1), obs("p", "pick", 1, 1), obs("p", "rsvp", 6, 1)];
    // Eight counts over three signals, six people: but all three come from a Plan, so one kind.
    expect(scoreTrending(onePlan, { now: NOW, people: new Map([["place:p", 6]]) })).toEqual([]);
    // A real second kind (saves by others) lets it in.
    expect(scoreTrending([...onePlan, obs("p", "save", 2, 1)], { now: NOW })[0]!.items).toHaveLength(1);
  });

  it("pitch, pick and RSVP share one cap: together they give at most 60% of a score", () => {
    // Plan part: RSVP 5 x 4 + pick 1 x 3 + pitch 1 x 2 = 25; save 1 x 2 = 2. Cut to 2 x 0.6 / 0.4 = 3.
    const item = scoreTrending([obs("p", "rsvp", 5, 0), obs("p", "pick", 1, 0), obs("p", "pitch", 1, 0), obs("p", "save", 1, 0)], { now: NOW })[0]!.items[0]!;
    expect(item.score).toBeCloseTo(5, 6);
  });

  it("a pitch or pick count under 3 is not in the reasons, but still counts", () => {
    const item = scoreTrending([obs("p", "save", 4, 0), obs("p", "take", 2, 0), obs("p", "pitch", 2, 0), obs("p", "pick", 2, 0)], { now: NOW })[0]!.items[0]!;
    expect(item.reasons.map((r) => r.signal)).toEqual(["save", "take"]);
    expect(item.total).toBe(10);
    const three = scoreTrending([obs("q", "save", 4, 0), obs("q", "take", 2, 0), obs("q", "pitch", 3, 0), obs("q", "pick", 3, 0)], { now: NOW })[0]!.items[0]!;
    expect(three.reasons.map((r) => r.signal).sort()).toEqual(["pick", "pitch", "save", "take"]);
  });
});

describe("ps22: one score from the rise (lift)", () => {
  const drinks = (...ids: string[]) => new Map(ids.map((id) => [`place:${id}`, { cityId: NBO, category: "drinks" }]));
  // Big venue: 28 days of 400 saves and 200 Takes (normal 350 a week), and the same this week.
  // Small bar: 28 days of 20 saves and 8 Takes (normal 16 a week), and double that this week.
  const week = [obs("big", "save", 100, 2), obs("big", "take", 50, 2), obs("small", "save", 10, 2), obs("small", "take", 4, 2)];
  const baseline = new Map<string, Partial<Record<TrendingSignal, number>>>([
    ["place:big", { save: 400, take: 200 }],
    ["place:small", { save: 20, take: 8 }],
  ]);

  it("a big venue at its normal level scores below a small place that doubled", () => {
    const [list] = scoreTrending(week, { now: NOW, baseline, categories: drinks("big", "small") });
    expect(list!.items.map((i) => i.id)).toEqual(["small", "big"]);
    const big = list!.items.find((i) => i.id === "big")!;
    const small = list!.items.find((i) => i.id === "small")!;
    expect(big.lift).toBeCloseTo(1, 3);
    // Uncapped: recent 20 + 12 = 32; normal (40 + 24) / 4 = 16; (32 + 5) / (16 + 5). (Capped it was 35 / 20.)
    expect(small.lift).toBeCloseTo(37 / 21, 3);
    expect(big.score).toBe(big.lift);
    // The decayed sum is kept as the tie-break, and the big venue still has more of it.
    expect(big.heat!).toBeGreaterThan(small.heat!);
    // Without baseline data the biggest raw count wins, as before.
    expect(scoreTrending(week, { now: NOW })[0]!.items.map((i) => i.id)).toEqual(["big", "small"]);
  });

  describe("the lift sees a rise in the biggest signal (uncapped levels)", () => {
    // Weights: save 2, Take 3. One week's normal is a quarter of the 28-day history.
    const history = (h: Partial<Record<TrendingSignal, number>>) => new Map([["place:x", h], ["place:flat", { save: 160, take: 16 }]]);
    const flat = [obs("flat", "save", 40, 2), obs("flat", "take", 4, 2)];

    it("dominant signal doubled, the rest flat: lift well above 1, in the trending row", () => {
      // History 160 saves + 16 Takes: normal (320 + 48) / 4 = 92. This week 80 saves + 4 Takes: 160 + 12 = 172.
      const items = scoreTrending([obs("x", "save", 80, 2), obs("x", "take", 4, 2), ...flat], { now: NOW, baseline: history({ save: 160, take: 16 }) })[0]!.items;
      const x = items.find((i) => i.id === "x")!;
      expect(x.lift).toBeCloseTo(177 / 97, 3);
      expect(trendRowOf(x)).toBe("trending");
      expect(items[0]!.id).toBe("x");
    });

    it("single-kind history: doubled saves and 2 new Takes rank above a flat place, in the trending row", () => {
      // History 160 saves only: normal 320 / 4 = 80. This week 80 saves + 2 Takes: 160 + 6 = 166.
      const items = scoreTrending([obs("x", "save", 80, 2), obs("x", "take", 2, 2), ...flat], { now: NOW, baseline: history({ save: 160 }) })[0]!.items;
      const x = items.find((i) => i.id === "x")!;
      const f = items.find((i) => i.id === "flat")!;
      expect(x.lift).toBeCloseTo(171 / 85, 3);
      expect(f.lift).toBeCloseTo(1, 3);
      expect(items.map((i) => i.id)).toEqual(["x", "flat"]);
      expect(trendRowOf(x)).toBe("trending");
    });

    it("flat stays flat: one dominant signal at its usual weekly counts has lift 1 and is reliable", () => {
      const items = scoreTrending([obs("x", "save", 40, 2), obs("x", "take", 4, 2)], { now: NOW, baseline: history({ save: 160, take: 16 }) })[0]!.items;
      const x = items.find((i) => i.id === "x")!;
      expect(x.lift).toBeCloseTo(1, 6);
      expect(trendRowOf(x)).toBe("reliable");
    });
  });

  describe("one Plan cannot carry an item (the Plan part is bounded per Plan in the lift)", () => {
    // One Plan of 8: 8 RSVPs (32), 1 pick (3), 1 pitch (2) = 37 weighted, plus one save (2).
    const onePlan = (id: string) => [obs(id, "rsvp", 8, 2), obs(id, "pick", 1, 2), obs(id, "pitch", 1, 2), obs(id, "save", 1, 2)];

    it("one Plan of 8 + 1 save stays Reliable and ranks below a place that truly doubled", () => {
      // Quiet place: history 20 saves + 4 Takes, normal (40 + 12) / 4 = 13.
      // Doubled place: history 80 saves + 16 Takes, normal (160 + 48) / 4 = 52; this week 40 + 8: 80 + 24 = 104.
      const base = new Map<string, Partial<Record<TrendingSignal, number>>>([
        ["place:quiet", { save: 20, take: 4 }],
        ["place:doubled", { save: 80, take: 16 }],
      ]);
      const items = scoreTrending([...onePlan("quiet"), obs("doubled", "save", 40, 2), obs("doubled", "take", 8, 2)], { now: NOW, baseline: base })[0]!.items;
      const quiet = items.find((i) => i.id === "quiet")!;
      const doubled = items.find((i) => i.id === "doubled")!;
      // rest 2; Plan part 37 bounded to 13 for its one Plan; recent 15; (15 + 5) / (13 + 5).
      expect(quiet.lift).toBeCloseTo(20 / 18, 3);
      expect(trendRowOf(quiet)).toBe("reliable");
      expect(doubled.lift).toBeCloseTo(109 / 57, 3);
      expect(items.map((i) => i.id)).toEqual(["doubled", "quiet"]);
    });

    it("one Plan cannot top New and rising", () => {
      // No history, empty category: Plan part bounded to 13, recent 2 + 13 = 15, (15 + 5) / 5 = 4 (unbounded 8.8).
      // The busy new place: 10 saves + 5 Takes + 10 link-outs = 20 + 15 + 10 = 45; (45 + 5) / 5 = 10.
      const items = scoreTrending([...onePlan("planned"), obs("busy", "save", 10, 2), obs("busy", "take", 5, 2), obs("busy", "link_out", 10, 2)], { now: NOW, baseline: new Map() })[0]!.items;
      const planned = items.find((i) => i.id === "planned")!;
      expect(planned.hasHistory).toBe(false);
      expect(planned.lift).toBeCloseTo(4, 3);
      expect(items.find((i) => i.id === "busy")!.lift).toBeCloseTo(10, 3);
      expect(items.map((i) => i.id)).toEqual(["busy", "planned"]);
    });

    // A Plan-heavy place. Its 28 days: 80 saves, 16 Takes, and 20 Plans (100 RSVPs, 20 picks, 20 pitches).
    // Normal: rest (160 + 48) / 4 = 52; Plan part min(500, 20 x 13 = 260) / 4 = 65; together 117.
    const heavyHistory: Partial<Record<TrendingSignal, number>> = { save: 80, take: 16, rsvp: 100, pick: 20, pitch: 20 };
    const heavyWeek = (id: string, plans: number, saves = 20, takes = 4) => [
      obs(id, "save", saves, 2), obs(id, "take", takes, 2), obs(id, "rsvp", plans * 5, 2), obs(id, "pick", plans, 2), obs(id, "pitch", plans, 2),
    ];

    it("a real rise in Plans shows, while one big Plan at a quiet place does not trend", () => {
      const base = new Map<string, Partial<Record<TrendingSignal, number>>>([
        ["place:rise", heavyHistory],
        ["place:flat", heavyHistory],
        ["place:quiet", { save: 20, take: 4 }],
      ]);
      const plans = new Map([
        ["place:rise", { recent: 10, baseline: 20 }],
        ["place:flat", { recent: 5, baseline: 20 }],
        ["place:quiet", { recent: 1, baseline: 0 }],
      ]);
      const items = scoreTrending([...heavyWeek("rise", 10), ...heavyWeek("flat", 5), ...onePlan("quiet")], { now: NOW, baseline: base, plans })[0]!.items;
      const by = (id: string) => items.find((i) => i.id === id)!;
      // Plans doubled, saves and Takes flat: recent 52 + 130 = 182.
      expect(by("rise").lift).toBeCloseTo(187 / 122, 3);
      expect(trendRowOf(by("rise"))).toBe("trending");
      expect(by("flat").lift).toBeCloseTo(1, 6);
      expect(trendRowOf(by("flat"))).toBe("reliable");
      expect(by("quiet").lift).toBeCloseTo(20 / 18, 3);
      expect(trendRowOf(by("quiet"))).toBe("reliable");
      expect(items[0]!.id).toBe("rise");
    });

    it("everything doubled at a Plan-heavy place ranks above a smaller rise without Plans", () => {
      const base = new Map<string, Partial<Record<TrendingSignal, number>>>([
        ["place:heavy", heavyHistory],
        ["place:other", { save: 80, take: 16 }],
      ]);
      const week = [...heavyWeek("heavy", 10, 40, 8), obs("other", "save", 32, 2), obs("other", "take", 6, 2)];
      const items = scoreTrending(week, { now: NOW, baseline: base })[0]!.items;
      // No Plan counts given: the picks stand for them. Recent 104 + 130 = 234.
      expect(items[0]!.id).toBe("heavy");
      expect(items[0]!.lift).toBeCloseTo(239 / 122, 3);
    });

    it("many RSVPs on one Plan are one Plan's worth, however the picks read", () => {
      const week = [obs("x", "rsvp", 40, 2), obs("x", "save", 20, 2)];
      const base = new Map([["place:x", { save: 4, rsvp: 8 }]]);
      const one = scoreTrending(week, { now: NOW, baseline: base, plans: new Map([["place:x", { recent: 1, baseline: 1 }]]) })[0]!.items[0]!;
      // Recent 40 + 13; normal (8 + 13) / 4.
      expect(one.lift).toBeCloseTo(58 / 10.25, 3);
      const eight = scoreTrending(week, { now: NOW, baseline: base, plans: new Map([["place:x", { recent: 8, baseline: 1 }]]) })[0]!.items[0]!;
      expect(eight.lift).toBeCloseTo((40 + 8 * 13 + 5) / 10.25, 3);
    });
  });

  it("without baseline inputs the scores and items are unchanged", () => {
    const plain = scoreTrending(week, { now: NOW });
    expect(plain[0]!.items.every((i) => i.lift === undefined && i.hasHistory === undefined && i.heat === undefined)).toBe(true);
    const withBase = scoreTrending(week, { now: NOW, baseline });
    expect(withBase[0]!.items.map((i) => i.heat).sort()).toEqual(plain[0]!.items.map((i) => i.score).sort());
  });

  it("an item under the floors never trends, however large its lift", () => {
    // No history, an empty category: a big lift, but only three counts.
    expect(scoreTrending([obs("tiny", "save", 2, 0), obs("tiny", "take", 1, 0)], { now: NOW, baseline: new Map() })).toEqual([]);
    // One kind alone, with a quiet past.
    expect(scoreTrending([obs("loud", "buzz_mention", 500, 0)], { now: NOW, baseline: new Map([["place:loud", { buzz_mention: 1 }]]) })).toEqual([]);
    // Too few people.
    const busy = [obs("few", "save", 30, 0), obs("few", "take", 30, 0)];
    expect(scoreTrending(busy, { now: NOW, baseline: new Map(), people: new Map([["place:few", 2]]) })).toEqual([]);
  });

  it("no history, an empty category and a zero baseline give finite scores, never NaN", () => {
    const items = [obs("new", "save", 5, 0), obs("new", "take", 2, 0), obs("zero", "save", 5, 0), obs("zero", "take", 2, 0)];
    const base = new Map<string, Partial<Record<TrendingSignal, number>>>([["place:zero", { save: 0, take: 0 }]]);
    const [list] = scoreTrending(items, { now: NOW, baseline: base, categories: new Map() });
    for (const it of list!.items) {
      expect(Number.isFinite(it.score)).toBe(true);
      expect(Number.isFinite(it.lift!)).toBe(true);
      expect(it.hasHistory).toBe(false);
    }
    // Recent, uncapped: saves 5 x 2 = 10, plus Takes 2 x 3 = 6, is 16; normal 0: (16 + 5) / 5. (Capped it was 20 / 5.)
    expect(list!.items[0]!.lift).toBeCloseTo(21 / 5, 3);
    expect(liftOf(0, 0)).toBe(1);
    expect(liftOf(Number.NaN, Number.NaN)).toBe(1);
    expect(liftOf(10, Number.POSITIVE_INFINITY)).toBe(3);
    expect(Number.isFinite(liftOf(10, 0, 0))).toBe(true);
  });

  it("an item with no history is compared with its category's normal level", () => {
    const items = [...week, obs("opened", "save", 10, 2), obs("opened", "take", 4, 2)];
    const [list] = scoreTrending(items, { now: NOW, baseline, categories: drinks("big", "small", "opened") });
    const opened = list!.items.find((i) => i.id === "opened")!;
    // Category normal: mean of 350 and 16 is 183. Recent 32. (Capped: 35 / (182.5 + 5).)
    expect(opened.hasHistory).toBe(false);
    expect(opened.lift).toBeCloseTo(37 / (183 + 5), 3);
    // In a category of its own it is measured against nothing (normal 0).
    const alone = scoreTrending(items, { now: NOW, baseline, categories: new Map([...drinks("big", "small"), ["place:opened", { cityId: NBO, category: "food" }]]) });
    expect(alone[0]!.items.find((i) => i.id === "opened")!.lift).toBeCloseTo(37 / 5, 3);
  });

  it("events with no history behave as new", () => {
    const [list] = scoreTrending([obs("gig", "rsvp", 5, 1, "event"), obs("gig", "save", 3, 1, "event")], { now: NOW, baseline: new Map() }, new Map([["gig", onTonight]]));
    expect(list!.items[0]!.hasHistory).toBe(false);
    expect(trendRowOf(list!.items[0]!)).toBe("new_rising");
  });

  it("every score is finite for any counts and baselines", () => {
    fc.assert(fc.property(
      fc.array(fc.record({ id: fc.constantFrom("a", "b", "c"), n: fc.integer({ min: -3, max: 50 }), b: fc.integer({ min: -3, max: 500 }) })),
      (rows) => {
        const base = new Map(rows.map((r) => [`place:${r.id}`, { save: r.b, take: r.b }]));
        const lists = scoreTrending(rows.flatMap((r) => [obs(r.id, "save", r.n, 1), obs(r.id, "take", r.n, 1)]), { now: NOW, baseline: base, categories: drinks("a", "b", "c") });
        return lists.every((l) => l.items.every((it) => Number.isFinite(it.score) && it.score > 0));
      },
    ));
  });
});

describe("ps22: the three rows (T22)", () => {
  const item = (id: string, lift: number | undefined, hasHistory: boolean | undefined): TrendingItem => ({
    kind: "place", id, cityId: NBO, score: lift ?? 1, rank: 1, reasons: [], total: 5, last24h: 0, isNew: false, lift, hasHistory,
  });

  it("puts each item in exactly one row, with the 1.2 edge in Trending", () => {
    expect(TRENDING_ROW_LIFT).toBe(1.2);
    const items = [item("edge", 1.2, true), item("under", 1.199, true), item("up", 3, true), item("new", 0.5, false), item("newup", 4, false), item("old", undefined, undefined)];
    const rows = splitTrendRows(items);
    expect(rows.trending.map((i) => i.id)).toEqual(["edge", "up", "old"]);
    expect(rows.reliable.map((i) => i.id)).toEqual(["under"]);
    expect(rows.new_rising.map((i) => i.id)).toEqual(["new", "newup"]);
  });

  it("every scored item lands in one row and only one", () => {
    const week = [obs("a", "save", 10, 2), obs("a", "take", 4, 2), obs("b", "save", 10, 2), obs("b", "take", 4, 2), obs("c", "save", 10, 2), obs("c", "take", 4, 2)];
    const baseline = new Map<string, Partial<Record<TrendingSignal, number>>>([["place:a", { save: 400, take: 200 }], ["place:b", { save: 20, take: 8 }]]);
    const items = scoreTrending(week, { now: NOW, baseline })[0]!.items;
    const rows = splitTrendRows(items);
    const ids = [...rows.trending, ...rows.new_rising, ...rows.reliable].map((i) => i.id).sort();
    expect(ids).toEqual(["a", "b", "c"]);
    expect(rows.reliable.map((i) => i.id)).toEqual(["a"]);
    expect(rows.trending.map((i) => i.id)).toEqual(["b"]);
    expect(rows.new_rising.map((i) => i.id)).toEqual(["c"]);
  });
});
