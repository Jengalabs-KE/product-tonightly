import { describe, expect, it } from "vitest";
import {
  canStartQuickRepick,
  decideOpen,
  decideSimple,
  headCountChange,
  helperCandidates,
  k16RepickCloseAt,
  nextAfterDecline,
  quickRepick,
  repickEligibility,
  swapWhy,
  type AskContext,
} from "../../src/v2/index.js";
import { at, opt, person, pick, plan, vote } from "./helpers.js";

const people = [person("org", { name: "Wanjiku" }), person("amani"), person("brian"), person("chebet")];

describe("Re-pick after a decline: the runner-up, with why", () => {
  it("the venue says no: the next place that passed step 1, whatever its score", () => {
    const d = decideOpen({
      planId: "p",
      organiserId: "org",
      people,
      options: [opt("a"), opt("b", 0.1), opt("c", 0.9), opt("x", 1, { breaksLimit: true })],
      votes: [vote("amani", "a"), vote("brian", "a"), vote("chebet", "b")],
    });
    expect(d.placeId).toBe("a");
    const next = nextAfterDecline(d, ["a"]);
    expect(next.placeId).toBe("b");
    expect(next.why.code).toBe("next_after_decline");
    expect(next.why.line).toBe("Place A said no. Next up is the runner-up, Place B (1 In).");
    const after = nextAfterDecline(d, ["a", "b"]);
    expect(after.placeId).toBe("c");
    const none = nextAfterDecline(d, ["a", "b", "c"]);
    expect(none.placeId).toBeUndefined();
    expect(none.why.line.length).toBeGreaterThan(0);
  });

  it("Simple mode: the runner-up by picks", () => {
    const d = decideSimple({ planId: "p", organiserId: "org", people, options: [opt("a"), opt("b"), opt("c")], votes: [pick("amani", "c"), pick("brian", "c"), pick("chebet", "b")] });
    expect(nextAfterDecline(d, ["c"]).why.line).toBe("Place C said no. Next up is the runner-up, Place B (1 picked it).");
  });

  it("swap after a request", () => {
    expect(swapWhy("b")).toEqual({ placeId: "b", lockReason: "repick_swap", why: { code: "repick_swap", line: "Changed after a request." } });
  });
});

describe("Ask for another place (eligibility and K16)", () => {
  const locked = plan({ state: "locked", lockedAt: at(15, 15), lockReason: "deadline", lockedPlaceId: "a" });
  const ctx = (over: Partial<AskContext> = {}): AskContext => ({
    plan: locked,
    person: people[1],
    now: at(16),
    tableConfirmed: false,
    asks: [],
    winnerPlaceId: "a",
    votes: [pick("amani", "b")],
    ...over,
  });

  it("someone whose pick lost may ask once, from the lock until K16", () => {
    expect(repickEligibility(ctx())).toMatchObject({ eligible: true, ground: "pick_lost", closeAt: at(18, 30) });
  });

  it("false after K16, both with and without a confirmed table", () => {
    expect(repickEligibility(ctx({ now: at(18, 30) }))).toEqual({ eligible: false, reason: "too_late" });
    expect(repickEligibility(ctx({ now: at(18, 29) })).eligible).toBe(true);
    expect(repickEligibility(ctx({ now: at(17), tableConfirmed: true }))).toEqual({ eligible: false, reason: "too_late" });
    expect(repickEligibility(ctx({ now: at(16, 59), tableConfirmed: true })).eligible).toBe(true);
    expect(k16RepickCloseAt(at(20), { tableConfirmed: true })).toBe(at(17));
  });

  it("refused: before the lock, on shape D, for the organiser, with no ground, twice, past two per plan, asks off", () => {
    expect(repickEligibility(ctx({ plan: { ...locked, state: "open" } }))).toEqual({ eligible: false, reason: "not_locked" });
    expect(repickEligibility(ctx({ plan: { ...locked, shape: "rsvp" } }))).toEqual({ eligible: false, reason: "rsvp_plan" });
    expect(repickEligibility(ctx({ person: people[0] }))).toEqual({ eligible: false, reason: "organiser" });
    expect(repickEligibility(ctx({ votes: [pick("amani", "a")] }))).toEqual({ eligible: false, reason: "no_ground" });
    expect(repickEligibility(ctx({ asks: [{ personId: "amani", at: at(15, 30) }] }))).toEqual({ eligible: false, reason: "already_asked" });
    expect(repickEligibility(ctx({ asks: [{ personId: "brian", at: at(15, 30) }, { personId: "chebet", at: at(15, 40) }] }))).toEqual({
      eligible: false,
      reason: "plan_limit",
    });
    expect(repickEligibility(ctx({ plan: { ...locked, repickAsksOn: false } }))).toEqual({ eligible: false, reason: "asks_off" });
  });

  it("other grounds: passed on the winner, suggestions lost, In overridden, late joiner (free)", () => {
    expect(repickEligibility(ctx({ votes: [vote("amani", "a", "pass")] }))).toMatchObject({ ground: "passed_on_winner" });
    expect(repickEligibility(ctx({ votes: [], suggested: ["c"] }))).toMatchObject({ ground: "suggestions_lost" });
    expect(repickEligibility(ctx({ plan: { ...locked, lockReason: "organiser_pick" }, votes: [vote("amani", "b")] }))).toMatchObject({ ground: "in_overridden" });
    const full = [{ personId: "brian", at: at(15, 30) }, { personId: "chebet", at: at(15, 40) }];
    expect(repickEligibility(ctx({ votes: [], lateJoinerLimit: true, asks: full }))).toMatchObject({ eligible: true, ground: "late_limit", free: true });
  });
});

describe("Quick re-pick", () => {
  const locked = plan({ state: "locked", lockedAt: at(15, 15), lockedPlaceId: "a" });
  const places = [opt("a"), opt("b"), opt("c")];
  const close = at(18, 30);
  const base = { plan: locked, people, currentPlaceId: "a", places, startedAt: at(16), closeAt: close };

  it("most In wins (In / Maybe / Pass, as in the open vote), with the counts in the line", () => {
    const r = quickRepick({ ...base, now: at(16, 25), votes: [vote("amani", "b", "in", "repick"), vote("brian", "b", "in", "repick"), vote("chebet", "a", "in", "repick")] });
    expect(r).toMatchObject({ status: "done", placeId: "b", changed: true });
    expect(r.why.line).toBe("Quick re-pick: Place B 2, Place A 1, Place C 0.");
  });

  it("a tie keeps the current place, and it ends at K18", () => {
    const r = quickRepick({ ...base, now: at(16, 5), votes: [vote("amani", "b", "in", "repick"), vote("brian", "a", "in", "repick")] });
    expect(r).toMatchObject({ status: "running", placeId: "a", changed: false, endsAt: at(16, 20) });
    expect(r.why.code).toBe("repick_tie_keep");
    const late = quickRepick({ ...base, now: at(17), votes: [vote("amani", "b", "in", "repick", at(16, 21))] });
    expect(late).toMatchObject({ placeId: "a", changed: false }); // the vote came after K18
  });

  it("once per plan, at most 3 places, needs another reachable person or gives a line to post", () => {
    expect(canStartQuickRepick(locked, people, "org", places, at(16), close)).toEqual({ ok: true, endsAt: at(16, 20), postLine: false });
    expect(canStartQuickRepick({ ...locked, quickRepickUsed: true }, people, "org", places, at(16), close)).toEqual({ ok: false, reason: "used" });
    expect(canStartQuickRepick(locked, people, "org", [...places, opt("d")], at(16), close)).toEqual({ ok: false, reason: "too_many_places" });
    const alone = people.map((p) => (p.id === "org" ? p : { ...p, reachable: false }));
    expect(canStartQuickRepick(locked, alone, "org", places, at(16), close)).toMatchObject({ ok: true, postLine: true });
    expect(canStartQuickRepick(locked, people, "org", places, close, close)).toEqual({ ok: false, reason: "too_late" });
  });
});

describe("Helper and head count", () => {
  it("the helper choice returns only reachable members who are in, oldest first", () => {
    const list = [
      person("org"),
      person("late", { joinedAt: at(11) }),
      person("early", { joinedAt: at(8) }),
      person("quiet", { reachable: false }),
      person("gus", { kind: "light_guest", reachable: true }),
      person("out", { in: false }),
    ];
    expect(helperCandidates(plan(), list).map((p) => p.id)).toEqual(["early", "late"]);
    expect(helperCandidates(plan({ coOrganiserId: "early" }), list).map((p) => p.id)).toEqual(["late"]);
  });

  it("a change of 1 is never sent; 2 or more after one tap; a hold auto-confirms only within 1", () => {
    expect(headCountChange(6, 6)).toEqual({ send: "nothing", holdMayAutoConfirm: true });
    expect(headCountChange(6, 5)).toEqual({ send: "tell_on_arrival", holdMayAutoConfirm: true });
    expect(headCountChange(6, 8)).toEqual({ send: "after_one_tap", holdMayAutoConfirm: false });
  });
});
