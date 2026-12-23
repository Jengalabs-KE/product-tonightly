/** pt5a: the weekly summary's rules on their own, the small-group rule first. No database. */
import { describe, expect, it } from "vitest";
import { NOTES, duration } from "../../src/modules/weekly/file";
import {
  FEWER, HELD, SMALL, SPLIT_FROM, count, fold, foldParts, median, split, wayOf, weekOf, WAYS, type Counts, type PlanFacts, type Way,
} from "../../src/modules/weekly/summary";

const START = new Date("2025-03-03T09:00:00Z");

/** A plan that is on after an hour and a half, with nothing else to it. */
const plan = (over: Partial<PlanFacts> = {}): PlanFacts => ({
  mode: "simple", shape: "pick_place", status: "locked", loop: true, iDecide: false, createdAt: START, onAt: after(90),
  people: 3, guestsJoined: 0, friendAnswered: true, friendVoted: true, hasPlace: true, bookingsAsked: 0, bookingsConfirmed: 0, ...over,
});
const after = (minutes: number) => new Date(START.getTime() + minutes * 60_000);
const stopped = (over: Partial<PlanFacts> = {}) => plan({ onAt: null, status: "gathering", friendAnswered: false, friendVoted: false, ...over });
const times = <T>(n: number, make: () => T): T[] => Array.from({ length: n }, make);

const byWay: Record<Way, () => PlanFacts> = {
  simply: () => plan(),
  full: () => plan({ mode: "open" }),
  idecide: () => plan({ iDecide: true }),
  rsvp: () => plan({ shape: "rsvp" }),
};
const byStep = {
  noFriend: () => stopped(),
  noPlace: () => stopped({ friendAnswered: true, hasPlace: false }),
  noVote: () => stopped({ friendAnswered: true }),
  notDecided: () => stopped({ friendAnswered: true, friendVoted: true }),
};
const byStanding = {
  open: () => stopped(),
  calledOff: () => stopped({ status: "cancelled" }),
  expired: () => stopped({ status: "expired" }),
};
const STEPS = ["noFriend", "noPlace", "noVote", "notDecided"] as const;
const STANDINGS = ["open", "calledOff", "expired"] as const;
const SIZE_OF = { under5: 4, from5to8: 8, from9to12: 12, from13: 40 } as const;
const SIZES = ["under5", "from5to8", "from9to12", "from13"] as const;

describe("the small-group rule", () => {
  it("shows 0 and 5 or more, and folds 1 to 4", () => {
    expect([0, 1, 2, 4, 5, 26].map(fold)).toEqual([0, FEWER, FEWER, FEWER, 5, 26]);
  });

  it("shows a list with small rows only if they could be other numbers", () => {
    // Two small ones that could be 1+4 or 2+3 are safe as they are.
    expect(foldParts([7, 3, 2], 12)).toEqual([7, FEWER, FEWER]);
    expect(foldParts([7, 0, 5], 12)).toEqual([7, 0, 5]);
    // 12 = 10 + 2: with the 10 shown, the 2 is plain. The zero is hidden too.
    expect(foldParts([10, 2, 0], 12)).toEqual([HELD, HELD, HELD]);
    expect(foldParts([9, 6, 1], 16)).toEqual([HELD, HELD, HELD]);
    // Small rows that add up to less than 5 are a small total of their own.
    expect(foldParts([10, 1, 2], 13)).toEqual([HELD, HELD, HELD]);
    // Two that can only both be 4.
    expect(foldParts([10, 4, 4], 18)).toEqual([HELD, HELD, HELD]);
  });

  it("shows no part of a total that is below 5 or itself held back, zeros included", () => {
    expect(foldParts([3, 0, 1], FEWER)).toEqual([HELD, HELD, HELD]);
    expect(foldParts([0, 0], 0)).toEqual([HELD, HELD]);
    expect(foldParts([7, 0, 3], HELD)).toEqual([HELD, HELD, HELD]);
    for (let started = 1; started < SMALL; started++) {
      const c = count(times(started, () => plan({ people: 9 })));
      expect(c.started).toBe(FEWER);
      for (const list of [c.reachedByWay, c.timeToOn, c.stoppedAt, c.stoppedHow, c.groupSizes, c.medianMinutes]) {
        expect(new Set(Object.values(list))).toEqual(new Set([HELD]));
      }
    }
    // Ten started, none stopped: a total of 0 has no breakdown either.
    expect(count(times(10, plan))).toMatchObject({ reached: 10, stopped: 0, stoppedAt: { noFriend: HELD }, stoppedHow: { open: HELD } });
  });

  it("holds back reached and stopped under 10 plans started, whatever they are", () => {
    expect(SPLIT_FROM).toBe(10);
    const week = (on: number, off: number) => count([...times(on, plan), ...times(off, stopped)]);
    for (const [on, off] of [[9, 0], [0, 9], [4, 5], [8, 1]] as const) expect(week(on, off)).toMatchObject({ started: 9, reached: HELD, stopped: HELD });
    expect(week(10, 0)).toMatchObject({ started: 10, reached: 10, stopped: 0 });
    expect(week(5, 5)).toMatchObject({ started: 10, reached: 5, stopped: 5 });
    // From 10 on, a side of 1 to 4 still holds back both.
    for (const [on, off] of [[9, 1], [6, 4], [4, 6]] as const) expect(week(on, off)).toMatchObject({ started: 10, reached: HELD, stopped: HELD });
  });

  it("holds back confirmed bookings in the same way", () => {
    const week = (asked: number, confirmed: number) => count([plan({ bookingsAsked: asked, bookingsConfirmed: confirmed })]).bookings;
    expect(week(6, 5)).toEqual({ asked: 6, confirmed: HELD });
    expect(week(9, 9)).toEqual({ asked: 9, confirmed: HELD });
    expect(week(10, 5)).toEqual({ asked: 10, confirmed: 5 });
    expect(week(10, 9)).toEqual({ asked: 10, confirmed: HELD });
    expect(week(10, 0)).toEqual({ asked: 10, confirmed: 0 });
    expect(week(3, 2)).toEqual({ asked: FEWER, confirmed: HELD });
    expect(week(0, 0)).toEqual({ asked: 0, confirmed: 0 });
    expect(split(5, 10)).toBe(5);
  });

  it("shows a typical time only where the count behind it is shown as a number", () => {
    // 9 on of 9: the count is held back, so the time is too, and does not say "fewer than 5".
    expect(count(times(9, plan)).medianMinutes).toEqual({ all: HELD, simply: HELD, full: HELD, idecide: HELD, rsvp: HELD });
    // 10 on, 9 and 1: the ways are held back, "All" is not.
    expect(count([...times(9, byWay.simply), byWay.full()])).toMatchObject({
      reached: 10, reachedByWay: { simply: HELD, full: HELD }, medianMinutes: { all: 90, simply: HELD, full: HELD },
    });
    // 6, 3 and 2: the small ones say so.
    expect(count([...times(6, byWay.simply), ...times(3, byWay.full), ...times(2, byWay.idecide)])).toMatchObject({
      reachedByWay: { simply: 6, full: FEWER, idecide: FEWER, rsvp: 0 },
      medianMinutes: { all: 90, simply: 90, full: FEWER, idecide: FEWER, rsvp: FEWER },
    });
  });

  it("shows the list of times only if none of its rows is small", () => {
    const at = (...minutes: number[]) => count(minutes.flatMap((m) => times(5, () => plan({ onAt: after(m) })))).timeToOn;
    expect(at(30, 5000)).toEqual({ under1h: 5, h1to6: 0, h6to24: 0, d1to3: 0, over3d: 5 });
    expect(new Set(Object.values(count([...times(7, plan), ...times(4, () => plan({ onAt: after(5000) }))]).timeToOn))).toEqual(new Set([HELD]));
  });

  it("shows plans with a guest only next to a shown number of guests, and from 10 plans", () => {
    const week = (plans: number, withGuest: number, each: number, people = 40) =>
      count([...times(withGuest, () => plan({ guestsJoined: each, people })), ...times(plans - withGuest, () => plan({ people }))]).guests;
    expect(week(12, 4, 1)).toEqual({ people: FEWER, plans: HELD });
    expect(week(12, 6, 1)).toEqual({ people: 6, plans: 6 });
    expect(week(9, 9, 1)).toEqual({ people: 9, plans: HELD });
    expect(week(12, 11, 1)).toEqual({ people: 11, plans: HELD });
    expect(week(12, 3, 4)).toEqual({ people: 12, plans: HELD });
    expect(week(12, 0, 0)).toEqual({ people: 0, plans: 0 });
    // Group sizes say how many guests there is room for. 12 plans under five people hold 36: with 33
    // guests nearly every plan must have some, so neither number is shown.
    expect(week(12, 12, 1, 4)).toEqual({ people: 12, plans: 12 });
    expect(week(12, 11, 3, 4)).toEqual({ people: HELD, plans: HELD });
  });

  it("gives no time for fewer than five plans: it would be one organiser's own", () => {
    expect(median([10, 20, 30, 40])).toBe(FEWER);
    expect(median([50, 10, 30, 20, 40])).toBe(30);
    expect(median([10, 20, 30, 40, 50, 61])).toBe(35);
    expect(duration(FEWER)).toBe("not shown (fewer than 5 plans)");
    expect(duration(HELD)).toBe("held back");
    expect([45, 120, 150, 1440, 4560].map(duration)).toEqual(["45 min", "2 h", "2 h 30 min", "1 day", "3 days 4 h"]);
  });

  it("tells the reader what held back means, and that it may be any number", () => {
    expect(NOTES.find((n) => n.includes('"held back" means'))).toContain("any number, 0 included");
    expect(NOTES.join(" ")).toContain("only from 10 plans started");
  });
});

/**
 * The whole answer. Every small week of a family is counted by the real `count()`, and the weeks are
 * put together by the answer a reader would see. A count of 1 to 4 is worked out when every week with
 * that answer has the same number there. Only the counts a family moves freely are judged: the others
 * are fixed by the family, not by the answer.
 */
interface MadeWeek {
  plans: PlanFacts[];
  truth: Record<string, number>;
}
type Family = () => Generator<MadeWeek>;

const seen = (c: Counts) => JSON.stringify(c);

function givenAway(family: Family): { weeks: number; bad: string[] } {
  const answers = new Map<string, { truth: Record<string, number>; fixed: Set<string>; weeks: number }>();
  let weeks = 0;
  for (const { plans, truth } of family()) {
    weeks += 1;
    const key = seen(count(plans));
    const known = answers.get(key);
    if (!known) answers.set(key, { truth, fixed: new Set(Object.keys(truth)), weeks: 1 });
    else {
      known.weeks += 1;
      for (const name of known.fixed) if (known.truth[name] !== truth[name]) known.fixed.delete(name);
    }
  }
  const bad: string[] = [];
  for (const { truth, fixed } of answers.values()) {
    const small = [...fixed].filter((name) => truth[name]! > 0 && truth[name]! < SMALL);
    if (small.length) bad.push(`${small.join(", ")} in ${JSON.stringify(truth)}`);
  }
  return { weeks, bad };
}

/** Every value each count could have, for a reader who sees the answer of this one week. */
function couldBe(family: Family, plans: PlanFacts[]): Record<string, number[]> {
  const key = seen(count(plans));
  const values: Record<string, Set<number>> = {};
  for (const week of family()) {
    if (seen(count(week.plans)) !== key) continue;
    for (const [name, n] of Object.entries(week.truth)) (values[name] ??= new Set()).add(n);
  }
  return Object.fromEntries(Object.entries(values).map(([name, set]) => [name, [...set].sort((a, b) => a - b)]));
}

function* parts(total: number, rows: number): Generator<number[]> {
  if (rows === 1) yield [total];
  else for (let n = 0; n <= total; n++) for (const rest of parts(total - n, rows - 1)) yield [n, ...rest];
}

const fill = <K extends string>(keys: readonly K[], numbers: readonly number[], make: Record<K, () => PlanFacts>) =>
  keys.flatMap((k, i) => times(numbers[i]!, make[k]));
const named = (keys: readonly string[], numbers: readonly number[]) => Object.fromEntries(keys.map((k, i) => [k, numbers[i]!]));

const ways: Family = function* () {
  for (let n = 1; n <= 14; n++) {
    for (const p of parts(n, 5)) {
      yield { plans: [...fill(WAYS, p, byWay), ...times(p[4]!, stopped)], truth: { started: n, reached: n - p[4]!, stopped: p[4]!, ...named(WAYS, p) } };
    }
  }
};
const steps: Family = function* () {
  for (let n = 1; n <= 14; n++) {
    for (const p of parts(n, 5)) {
      yield { plans: [...fill(STEPS, p, byStep), ...times(p[4]!, plan)], truth: { started: n, reached: p[4]!, stopped: n - p[4]!, ...named(STEPS, p) } };
    }
  }
};
const standings: Family = function* () {
  for (let n = 1; n <= 16; n++) {
    for (const p of parts(n, 4)) {
      yield { plans: [...fill(STANDINGS, p, byStanding), ...times(p[3]!, plan)], truth: { started: n, reached: p[3]!, stopped: n - p[3]!, ...named(STANDINGS, p) } };
    }
  }
};
const sizes: Family = function* () {
  for (let n = 1; n <= 16; n++) {
    for (const p of parts(n, 4)) yield { plans: SIZES.flatMap((s, i) => times(p[i]!, () => plan({ people: SIZE_OF[s] }))), truth: { started: n, ...named(SIZES, p) } };
  }
};
/** Any number of guests on any number of plans: the first plan takes those left over. */
const guests: Family = function* () {
  for (let n = 1; n <= 14; n++) {
    for (let withGuest = 0; withGuest <= n; withGuest++) {
      for (let people = withGuest; people <= (withGuest ? 24 : 0); people++) {
        const plans = times(n, () => plan({ people: 40 }));
        for (let i = 0; i < withGuest; i++) plans[i]!.guestsJoined = i ? 1 : people - withGuest + 1;
        yield { plans, truth: { started: n, guests: people, withGuest, withoutGuest: n - withGuest } };
      }
    }
  }
};
const bookings: Family = function* () {
  for (let asked = 0; asked <= 20; asked++) {
    for (let confirmed = 0; confirmed <= asked; confirmed++) {
      yield { plans: [plan({ bookingsAsked: asked, bookingsConfirmed: confirmed })], truth: { asked, confirmed, notConfirmed: asked - confirmed } };
    }
  }
};
const TIMES = ["under1h", "h1to6", "h6to24", "d1to3", "over3d"] as const;
/** Odd numbers of plans, so that the middle one is one plan and any time in a row will do for it. */
const allTimes: Family = function* () {
  for (const n of [11, 13, 15]) {
    for (const p of parts(n, 5)) {
      const minutes = [30, 100, 600, 2000, 6000];
      yield { plans: TIMES.flatMap((_, i) => times(p[i]!, () => plan({ onAt: after(minutes[i]!) }))), truth: named(TIMES, p) };
    }
  }
};
/** Even numbers, where the typical time is between two plans: six times, evenly spaced over two rows. */
const evenTimes: Family = function* () {
  for (const n of [10, 12]) {
    for (const p of parts(n, 6)) {
      yield {
        plans: p.flatMap((k, i) => times(k, () => plan({ onAt: after(10 + 20 * i) }))),
        truth: { under1h: p[0]! + p[1]! + p[2]!, h1to6: p[3]! + p[4]! + p[5]! },
      };
    }
  }
};
/** Three ways, each with its own typical time. Odd numbers again. */
const wayTimes: Family = function* () {
  const minutes = [30, 100, 600, 6000];
  const make = (way: Way, list: number[]) => list.flatMap((k, i) => times(k, () => ({ ...byWay[way](), onAt: after(minutes[i]!) })));
  for (const p of parts(5, 4)) {
    for (const q of parts(5, 4)) {
      for (const r of parts(5, 4)) {
        const row = (i: number) => p[i]! + q[i]! + r[i]!;
        yield {
          plans: [...make("simply", p), ...make("full", q), ...make("idecide", r)],
          truth: { under1h: row(0), h1to6: row(1), h6to24: row(2), over3d: row(3) },
        };
      }
    }
  }
};
/**
 * Guests, group sizes and where the others stopped, together. They bind each other: a plan of up to
 * four people has room for three guests, and a plan no friend answered has none.
 */
const together: Family = function* () {
  const ROOM = [3, 7, 11, 60];
  const lists: number[][] = [];
  for (const n of [5, 6]) lists.push(...parts(n, 4));
  for (const [a, b] of parts(10, 2)) lists.push([a!, b!, 0, 0], [a!, 0, 0, b!], [0, a!, 0, b!]);
  // The two weeks that read 5, "fewer than 5", "fewer than 5" of 12.
  lists.push([5, 3, 4, 0], [5, 4, 3, 0]);
  for (const list of lists) {
    const rooms = list.flatMap((k, i) => times(k, () => ROOM[i]!)).sort((x, y) => y - x);
    const n = rooms.length;
    for (const off of n < 10 ? [0] : [0, 5, n]) {
      for (let noFriend = 0; noFriend <= off; noFriend++) {
        for (const [noPlace, noVote] of off - noFriend > 4 ? [[0, off - noFriend]] : parts(off - noFriend, 2)) {
          for (let withGuest = 0; withGuest <= n - noFriend; withGuest++) {
            const most = Math.min(80, rooms.slice(0, withGuest).reduce((x, y) => x + y, 0));
            for (let people = withGuest; people <= most; people++) {
              // The roomiest plans hold the guests; the last ones are those no friend answered.
              let left = people - withGuest;
              const plans = rooms.map((room, i) => {
                const extra = i < withGuest ? Math.min(left, room - 1) : 0;
                left -= extra;
                const fromEnd = n - 1 - i;
                const make =
                  fromEnd < noFriend ? byStep.noFriend : fromEnd < noFriend + noPlace! ? byStep.noPlace : fromEnd < off ? byStep.noVote : byWay.simply;
                return { ...make(), people: room + 1, guestsJoined: i < withGuest ? 1 + extra : 0 };
              });
              yield {
                plans,
                truth: {
                  started: n, stopped: off, noFriend, noPlace: noPlace!, noVote: noVote!, under5: list[0]!, from5to8: list[1]!, from9to12: list[2]!, from13: list[3]!,
                  guests: people, withGuest, withoutGuest: n - withGuest,
                },
              };
            }
          }
        }
      }
    }
  }
};

describe("no reader can work out a count of 1 to 4 from the whole answer", () => {
  it.each<[string, Family, number]>([
    ["ways of deciding, and stopped", ways, 11_627],
    ["where the others stopped, and reached", steps, 11_627],
    ["how the stopped plans stand, and reached", standings, 4_844],
    ["group sizes", sizes, 4_844],
    ["guests, and plans with a guest", guests, 1_000],
    ["bookings asked for and confirmed", bookings, 231],
    ["the list of times and the typical time", allTimes, 1_000],
    ["the typical time between two plans", evenTimes, 1_000],
    ["the typical times of three ways", wayTimes, 1_000],
    ["guests, group sizes and no friend answered", together, 100_000],
  ])("%s", (_name, family, atLeast) => {
    const { weeks, bad } = givenAway(family);
    expect(weeks).toBeGreaterThanOrEqual(atLeast);
    expect(bad.length, `${bad.length} answers give a number away, such as ${bad.slice(0, 3).join(" | ")}`).toBe(0);
  }, 120_000);

  /** The counts of 1 to 4 in this week that the reader is left one value for. */
  const pinned = (family: Family, week: MadeWeek) => {
    const values = couldBe(family, week.plans);
    return Object.entries(week.truth).filter(([name, n]) => n > 0 && n < SMALL && values[name]!.length < 2).map(([name]) => name);
  };

  it("(a) 4 plans: one each of three ways, and one stopped", () => {
    const week = { plans: [byWay.simply(), byWay.full(), byWay.idecide(), stopped()], truth: { started: 4, reached: 3, stopped: 1, simply: 1, full: 1, idecide: 1 } };
    expect(pinned(ways, week)).toEqual([]);
  });

  it("(b) 6 plans: 5 on and 1 stopped", () => {
    const week = { plans: [...times(5, plan), stopped()], truth: { started: 6, reached: 5, stopped: 1 } };
    expect(pinned(ways, week)).toEqual([]);
    expect(couldBe(ways, week.plans).stopped).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("(c) 14 plans: 4 stopped, one at each step", () => {
    const week = { plans: [...times(10, plan), ...STEPS.map((s) => byStep[s]())], truth: { stopped: 4, noFriend: 1, noPlace: 1, noVote: 1, notDecided: 1 } };
    expect(pinned(steps, week)).toEqual([]);
  });

  it("(d) 6 plans: one with a guest", () => {
    const week = { plans: [plan({ people: 40, guestsJoined: 1 }), ...times(5, () => plan({ people: 40 }))], truth: { started: 6, guests: 1, withGuest: 1 } };
    expect(pinned(guests, week)).toEqual([]);
  });

  it("bookings: 6 asked for, 5 confirmed", () => {
    const week = { plans: [plan({ bookingsAsked: 6, bookingsConfirmed: 5 })], truth: { asked: 6, confirmed: 5, notConfirmed: 1 } };
    expect(pinned(bookings, week)).toEqual([]);
  });
});

describe("the week", () => {
  const now = new Date("2027-01-27T09:00:00Z"); // a Wednesday

  it("runs Monday to Sunday on Nairobi's clock", () => {
    const w = weekOf("2027-01-21", now)!;
    expect(w).toMatchObject({ monday: "2027-01-18", sunday: "2027-01-24" });
    expect(w.from.toISOString()).toBe("2027-01-17T21:00:00.000Z");
    expect(w.to.toISOString()).toBe("2027-01-24T21:00:00.000Z");
    expect(weekOf("2027-01-24", now)!.monday).toBe("2027-01-18");
  });

  it("is the last week that ended when none is asked for", () => {
    expect(weekOf(undefined, now)!.monday).toBe("2027-01-18");
    // Sunday 22:30 UTC is already Monday in Nairobi.
    expect(weekOf("", new Date("2027-01-31T22:30:00Z"))!.monday).toBe("2027-01-25");
  });

  it("refuses what is not a day", () => {
    for (const bad of ["2027-02-30", "27-01-18", "last week", "2027-01-18T00:00:00Z", "2027-13-01"]) expect(weekOf(bad, now), bad).toBeNull();
  });
});

describe("the way a plan was decided", () => {
  const facts = { mode: "simple", shape: "pick_place", loop: true, iDecide: false } as PlanFacts;

  it("counts each plan once", () => {
    expect(wayOf(facts)).toBe("simply");
    expect(wayOf({ ...facts, mode: "open" })).toBe("full");
    expect(wayOf({ ...facts, loop: false })).toBe("full");
    expect(wayOf({ ...facts, iDecide: true })).toBe("idecide");
    expect(wayOf({ ...facts, shape: "rsvp" })).toBe("rsvp");
  });
});
