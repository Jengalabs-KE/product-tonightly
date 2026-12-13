import { describe, expect, it } from "vitest";
import {
  decide,
  defaultDeadline,
  effectiveDeadline,
  extendDeadline,
  lockEarly,
  lockStatus,
  nudgeTimes,
  replan,
  resolveQuickRevote,
  turnout,
  whoToNudge,
} from "../src/index.js";
import { H, M, T0, input, member, pitch, place, plan, vote } from "./fixtures.js";

const ids = ["a", "b", "c", "d"];
const pool = ["x", "y", "z"].map((p) => pitch(p, "a"));

describe("deadline and lock", () => {
  it("default deadline is the earlier of 2h before start or 3h after creation", () => {
    const p = plan(ids, { createdAt: T0 - 6 * H });
    expect(defaultDeadline(p)).toBe(T0 - 3 * H); // creation + 3h is earlier
    const late = plan(ids, { createdAt: T0 - 3 * H });
    expect(defaultDeadline(late)).toBe(late.suggestedWindow.start - 2 * H);
  });

  it("locks as soon as everyone in has voted on every place", () => {
    const votes = ids.flatMap((m) => ["x", "y", "z"].map((p) => vote(m, p, "yes")));
    expect(lockStatus(plan(ids), pool, votes, T0 - 5 * H)).toEqual({ action: "lock", reason: "all_voted" });
  });

  it("stays open before the deadline; organiser can lock early only with quorum", () => {
    const p = plan(ids);
    const some = ["a", "b"].flatMap((m) => ["x", "y", "z"].map((pl) => vote(m, pl, "yes")));
    expect(lockStatus(p, pool, some, T0 - 5 * H)).toMatchObject({ action: "open", canLockEarly: true });
    expect(lockEarly(p, "a", pool, some)).toEqual({ action: "lock", reason: "organiser_early" });
    expect(() => lockEarly(p, "b", pool, some)).toThrow();
    expect(() => lockEarly(p, "a", pool, [vote("a", "x", "yes")])).toThrow();
  });

  it("quorum: half of in members on at least 3 places (or all, if fewer)", () => {
    const p = plan(ids);
    const twoPlaces = [pitch("x", "a"), pitch("y", "a")];
    const votes = ["a", "b"].flatMap((m) => [vote(m, "x", "yes"), vote(m, "y", "no")]);
    expect(turnout(p, twoPlaces, votes).quorum).toBe(true);
    expect(turnout(p, pool, votes).quorum).toBe(false); // 3 places now needed
  });

  it("deadline without quorum extends once by 30 minutes, then locks for the organiser to confirm", () => {
    const p = plan(ids);
    const d = effectiveDeadline(p);
    const first = lockStatus(p, pool, [vote("a", "x", "yes")], d + 1);
    expect(first).toEqual({ action: "extend", newDeadline: d + 30 * M });
    const ext = extendDeadline(p);
    expect(() => extendDeadline(ext)).toThrow();
    expect(lockStatus(ext, pool, [], d + 10 * M)).toMatchObject({ action: "open" });
    expect(lockStatus(ext, pool, [], d + 31 * M)).toEqual({ action: "lock_needs_confirm", reason: "no_quorum_after_extension" });
  });

  it("deadline with quorum locks", () => {
    const p = plan(ids);
    const votes = ["a", "b"].flatMap((m) => ["x", "y", "z"].map((pl) => vote(m, pl, "fine")));
    expect(lockStatus(p, pool, votes, effectiveDeadline(p))).toEqual({ action: "lock", reason: "deadline_quorum" });
  });

  it("only one person votes in a group of two: no quorum until after the extension", () => {
    const p = plan(["a", "b"]);
    const votes = ["x", "y", "z"].map((pl) => vote("a", pl, "yes"));
    expect(turnout(p, pool, votes).quorum).toBe(false);
    const solo = plan(["a"]);
    expect(turnout(solo, pool, votes).quorum).toBe(true);
  });

  it("deadline with no pitches at all never locks: it waits for a place", () => {
    const p = extendDeadline(plan(ids));
    expect(lockStatus(p, [], [], effectiveDeadline(p) + 1)).toEqual({ action: "wait_for_place", reason: "no_pitches" });
  });

  it("nudges at 50% and 85% of the way to the deadline, listing what each member still owes", () => {
    const p = plan(ids, { createdAt: T0 - 6 * H, answers: { a: { kind: "works" } } });
    const [n1, n2] = nudgeTimes(p);
    expect(n1).toBe(T0 - 6 * H + 0.5 * 3 * H);
    expect(n2).toBe(T0 - 6 * H + 0.85 * 3 * H);
    const who = whoToNudge(p, pool, ["x", "y", "z"].map((pl) => vote("a", pl, "yes")));
    expect(who.find((w) => w.memberId === "a")).toBeUndefined();
    expect(who.find((w) => w.memberId === "b")?.missing).toEqual(["answer_time", "pitch", "vote"]);
  });
});

describe("re-plan when full", () => {
  const members = [member("a"), member("b"), member("c")];
  const places = [
    place("x", { bookability: "instant" }),
    place("y", { bookability: "instant" }),
    place("w", { bookability: "walkin_queue" }),
  ];
  const votes = [vote("a", "x", "love"), vote("b", "x", "yes"), vote("c", "x", "yes"), vote("a", "y", "yes"), vote("b", "y", "yes"), vote("c", "y", "fine")];
  const decision = input(members, places, votes);
  const result = decide(decision);

  it("1. offers another time at the same place inside the window", () => {
    const w = decision.plan.suggestedWindow;
    const r = replan({ decision, result, fullPlaceId: "x", venueOfferedTimes: [w.start + H, w.end + H] });
    expect(r).toEqual({ kind: "other_time", placeId: "x", times: [w.start + H] });
  });

  it("2. otherwise the runner-up if it scored at least 85% and is likely to book", () => {
    expect(result.winner?.placeId).toBe("x");
    const r = replan({ decision, result, fullPlaceId: "x" });
    expect(r.kind).toBe("runner_up");
    if (r.kind === "runner_up") expect(r.place.placeId).toBe("y");
  });

  it("3. otherwise up to 3 similar places for a 10-minute quick re-vote", () => {
    const weak = decide(input(members, [place("x"), place("y", { bookability: "unknown" })], votes));
    const similar = [place("s1"), place("s2"), place("s3"), place("s4"), place("bad", { opening: [] })];
    const r = replan({ decision: input(members, [place("x"), place("y", { bookability: "unknown" })], votes), result: weak, fullPlaceId: "x", similarPlaces: similar });
    expect(r.kind).toBe("quick_revote");
    if (r.kind === "quick_revote") {
      expect(r.options).toHaveLength(3);
      expect(r.minutes).toBe(10);
      expect(r.options.map((o) => o.placeId)).not.toContain("bad");
    }
  });

  it("4. otherwise walk-in places", () => {
    const onlyWalkIn = input(members, [place("x"), place("w", { bookability: "walkin_queue" })], [vote("a", "x", "love"), vote("b", "w", "no"), vote("c", "w", "fine")]);
    const r = replan({ decision: onlyWalkIn, result: decide(onlyWalkIn), fullPlaceId: "x" });
    expect(r.kind).toBe("walk_in");
    if (r.kind === "walk_in") expect(r.options.map((o) => o.placeId)).toEqual(["w"]);
  });

  it("quick re-vote: most Yes wins; with no answers the top option needs the organiser's tap", () => {
    const opts = decide(input(members, [place("s1"), place("s2")], [])).ranking;
    expect(resolveQuickRevote(opts, [])).toEqual({ placeId: opts[0]!.placeId, needsOrganiserTap: true });
    const pick = resolveQuickRevote(opts, [
      { memberId: "a", placeId: "s2", yes: true },
      { memberId: "b", placeId: "s2", yes: true },
      { memberId: "c", placeId: "s1", yes: true },
    ]);
    expect(pick).toEqual({ placeId: "s2", needsOrganiserTap: false });
  });
});
