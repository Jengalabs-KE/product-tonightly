// Made-up test data only. No real people, phone numbers or locations.
import { describe, expect, it } from "vitest";
import {
  canActInFlow,
  canReject,
  checkPitchUntil,
  cutoffOf,
  organiserDecides,
  phaseOf,
  simplyDecide,
  voteResult,
  type PlanInput,
} from "../../src/v2/index.js";
import { at, MIN, opt, person, pick, plan, vote } from "./helpers.js";

const people = [person("org", { name: "Wanjiku" }), person("amani"), person("brian")];
const options = [opt("a", 0.6), opt("b", 0.7), opt("c", 0.5)];

function input(over: Partial<PlanInput> = {}): PlanInput {
  return { plan: plan(), people, options, votes: [], now: at(13, 30), ...over };
}

describe("R1 join and pitch, then the vote", () => {
  const open = plan({ mode: "open" });
  const until = at(14);

  it("the organiser's time must be in the future and before the cutoff, on an open vote", () => {
    expect(checkPitchUntil(open, until, at(13, 30))).toBeUndefined();
    expect(checkPitchUntil(open, at(13), at(13, 30))).toBe("in_the_past");
    expect(checkPitchUntil(open, cutoffOf(open)! + MIN, at(13, 30))).toBe("after_cutoff");
    expect(checkPitchUntil(plan(), until, at(13, 30))).toBe("not_open_vote");
  });

  it("while it runs nobody votes; people still add places; it closes at the organiser's time", () => {
    const amani = people[1]!;
    expect(phaseOf(open, at(13, 59), until)).toBe("join_pitch");
    expect(canActInFlow(open, amani, { kind: "vote", placeId: "a", value: "in" }, { now: at(13, 59), pitchUntil: until })).toEqual({ ok: false, reason: "join_pitch_open" });
    expect(canActInFlow(open, amani, { kind: "suggest" }, { now: at(13, 59), pitchUntil: until })).toEqual({ ok: true });
    expect(phaseOf(open, until, until)).toBe("vote");
    expect(canActInFlow(open, amani, { kind: "vote", placeId: "a", value: "in" }, { now: until, pitchUntil: until })).toEqual({ ok: true });
    expect(canActInFlow(open, amani, { kind: "suggest" }, { now: until, pitchUntil: until })).toEqual({ ok: false, reason: "pitching_closed" });
    // The organiser can still add one.
    expect(canActInFlow(open, people[0], { kind: "suggest" }, { now: until, pitchUntil: until })).toEqual({ ok: true });
  });

  it("no result while people are joining and pitching", () => {
    const r = voteResult(input({ plan: open, now: at(13, 50) }), { pitchUntil: until });
    expect(r).toMatchObject({ ready: false, because: "join_pitch", next: { kind: "wait_for_pitches", until } });
  });
});

describe("R2 the vote decides only when all have voted or the time ends", () => {
  it("Simple mode: 2 of 3 picked, before the cutoff: a leader, no result", () => {
    const r = voteResult(input({ votes: [pick("amani", "b"), pick("brian", "b")] }));
    expect(r.ready).toBe(false);
    expect(r.because).toBe("waiting");
    expect(r.decision.placeId).toBe("b");
    expect(r.proposal).toBeUndefined();
    expect(r.next.kind).toBe("wait_for_votes");
  });

  it("everyone in picked: it decides", () => {
    const r = voteResult(input({ votes: [pick("org", "a"), pick("amani", "b"), pick("brian", "b")] }));
    expect(r).toMatchObject({ ready: true, because: "all_voted", next: { kind: "organiser_confirm", placeId: "b" } });
  });

  it("the time ends with one pick: it decides", () => {
    const p = plan();
    const r = voteResult(input({ votes: [pick("amani", "c")], now: cutoffOf(p)! }));
    expect(r).toMatchObject({ ready: true, because: "time_ended" });
    expect(r.proposal?.placeId).toBe("c");
  });

  it("open vote: a vote on every place by everyone in is 'all voted'; a missing one is not", () => {
    const p = plan({ mode: "open" });
    const all = people.flatMap((x) => options.map((o) => vote(x.id, o.placeId, o.placeId === "a" ? "in" : "pass")));
    expect(voteResult(input({ plan: p, votes: all })).ready).toBe(true);
    expect(voteResult(input({ plan: p, votes: all.slice(1) })).ready).toBe(false);
  });
});

describe("R4 every result has a winner, a reason and a runner-up", () => {
  it("Simple mode", () => {
    const r = voteResult(input({ votes: [pick("org", "a"), pick("amani", "b"), pick("brian", "b")] }));
    expect(r.proposal).toMatchObject({ placeId: "b", reason: "Place B won. 2 of 3 picked it.", winner: { placeId: "b" }, runnerUp: { placeId: "a" } });
  });

  it("open vote, when the guard stopped every other place (found by the simulation)", () => {
    const p = plan({ mode: "open" });
    const votes = [vote("org", "a", "in"), vote("amani", "a", "in"), vote("brian", "a", "pass"), vote("org", "b", "pass"), vote("amani", "b", "pass"), vote("brian", "b", "in"),
      vote("org", "c", "pass"), vote("amani", "c", "pass"), vote("brian", "c", "pass")];
    const r = voteResult(input({ plan: p, votes }));
    expect(r.proposal?.placeId).toBe("a");
    expect(r.proposal?.runnerUp).toBeDefined();
  });
});

describe("R3 Simply decide: a reject brings the second best", () => {
  const base = { planId: "p", organiserId: "org", people, options };

  it("someone turns down the leader: the second best comes up, with its reason", () => {
    const votes = [pick("amani", "b"), pick("brian", "b"), pick("org", "a")];
    const s = simplyDecide({ ...base, votes, rejects: [{ personId: "brian", placeId: "b", at: at(13) }] });
    expect(s.status).toBe("decided");
    expect(s.secondBest).toBe(true);
    expect(s.proposal?.placeId).toBe("a");
    expect(s.proposal?.reason).toBe("Place B was turned down, so Place A, the next best, comes up. Place A won. 1 of 3 picked it.");
    expect(s.proposal?.runnerUp?.placeId).toBe("c");
    expect(s.next).toEqual({ kind: "organiser_confirm", who: "organiser", placeId: "a" });
  });

  it("every option turned down: not a dead end; Plansy offers new options, or open the vote or just pick", () => {
    const rejects = options.map((o, i) => ({ personId: "amani", placeId: o.placeId, at: at(13, i) }));
    const s = simplyDecide({ ...base, votes: [], rejects });
    expect(s.status).toBe("no_second_best");
    expect(s.rejected).toEqual(["a", "b", "c"]);
    expect(s.next).toEqual({ kind: "offer_new_options", who: "organiser", also: ["open_vote", "just_pick"] });
  });

  it("only people who are in can reject; a named guest or someone out is ignored", () => {
    const more = [...people, person("dee", { kind: "named_guest" }), person("eli", { in: false })];
    const s = simplyDecide({ ...base, people: more, votes: [pick("amani", "b")], rejects: [{ personId: "dee", placeId: "b", at: at(13) }, { personId: "eli", placeId: "b", at: at(13) }] });
    expect(s.proposal?.placeId).toBe("b");
    expect(s.secondBest).toBe(false);
    expect(canReject(plan(), more[3], "b", options)).toEqual({ ok: false, reason: "named_guest" });
    expect(canReject(plan(), more[4], "b", options)).toEqual({ ok: false, reason: "not_in" });
    expect(canReject(plan({ mode: "open" }), people[1], "b", options)).toEqual({ ok: false, reason: "not_simple" });
  });
});

describe("R5 only the organiser confirms, books or overrides", () => {
  const p = plan({ coOrganiserId: "brian" });
  const proposal = voteResult(input({ votes: [pick("org", "a"), pick("amani", "b"), pick("brian", "b")] })).proposal!;

  it("a member cannot confirm, override or book", () => {
    expect(organiserDecides(p, "amani", { kind: "confirm", proposal, ready: true })).toEqual({ ok: false, reason: "not_organiser" });
    expect(organiserDecides(p, "amani", { kind: "override", placeId: "a", options })).toEqual({ ok: false, reason: "not_organiser" });
    expect(organiserDecides({ ...p, state: "locked" }, "amani", { kind: "book" })).toEqual({ ok: false, reason: "not_organiser" });
  });

  it("the organiser confirms a ready result, overrides to a place that breaks no limit, and books once decided", () => {
    expect(organiserDecides(p, "org", { kind: "confirm", proposal, ready: true })).toEqual({ ok: true, placeId: "b" });
    expect(organiserDecides(p, "org", { kind: "confirm", proposal, ready: false })).toEqual({ ok: false, reason: "not_ready" });
    expect(organiserDecides(p, "org", { kind: "override", placeId: "c", options })).toEqual({ ok: true, placeId: "c" });
    expect(organiserDecides(p, "org", { kind: "override", placeId: "c", options: [opt("c", 0.5, { breaksLimit: true })] })).toEqual({ ok: false, reason: "breaks_limit" });
    expect(organiserDecides(p, "org", { kind: "book" })).toEqual({ ok: false, reason: "not_decided" });
    expect(organiserDecides({ ...p, state: "locked" }, "org", { kind: "book" })).toEqual({ ok: true });
  });

  it("the co-organiser the organiser made stands in for them", () => {
    expect(organiserDecides(p, "brian", { kind: "confirm", proposal, ready: true })).toEqual({ ok: true, placeId: "b" });
  });
});

