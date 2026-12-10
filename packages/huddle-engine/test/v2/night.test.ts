// Made-up test data only. No real people, phone numbers or locations.
import { describe, expect, it } from "vitest";
import {
  alertAudience,
  answerStillComing,
  FLOW_TIMES,
  nudgeTargets,
  owesAnswer,
  reminderTimes,
  remindersDue,
  stillComingAsk,
  stillComingAt,
  whoToRemind,
  type Attendee,
  type PlanInput,
} from "../../src/v2/index.js";
import { at, HR, MIN, opt, person, pick, plan, vote } from "./helpers.js";

const people = [
  person("org"),
  person("amani"),
  person("brian"),
  person("chebet", { kind: "light_guest", reachable: false }),
  person("dalia", { kind: "light_guest", reachable: true }),
  person("eli", { kind: "named_guest", reachable: false }),
  person("faith", { in: false }),
];
const options = [opt("a"), opt("b")];
const input = (over: Partial<PlanInput> = {}): PlanInput => ({ plan: plan(), people, options, votes: [], now: at(14), ...over });

describe("T34 reminders go once, only to those who owe an answer", () => {
  it("two times: half-way and 1 hour before the cutoff; one when they are close", () => {
    expect(reminderTimes(at(13), at(17))).toEqual([{ slot: "half_time", at: at(15) }, { slot: "hour_before", at: at(16) }]);
    expect(reminderTimes(at(13), at(14, 30))).toEqual([{ slot: "half_time", at: at(13, 45) }]);
    expect(remindersDue(at(13), at(17), at(15, 30))).toEqual(["half_time"]);
    expect(remindersDue(at(13), at(17), at(17))).toEqual([]);
  });

  it("only people in, able to vote, reachable and silent; never the organiser, a named guest, an unreachable guest or someone out", () => {
    const i = input({ votes: [pick("amani", "a")] });
    expect(owesAnswer(i).map((p) => p.id)).toEqual(["org", "brian", "dalia"]);
    expect(whoToRemind(i, "half_time", new Set())).toEqual(["brian", "dalia"]);
  });

  it("each reminder goes to a person once", () => {
    const i = input();
    expect(whoToRemind(i, "half_time", new Set(["brian|half_time"]))).toEqual(["amani", "dalia"]);
    expect(whoToRemind(i, "hour_before", new Set(["brian|half_time"]))).toEqual(["amani", "brian", "dalia"]);
  });

  it("the open vote: any vote counts as an answer", () => {
    const i = input({ plan: plan({ mode: "open" }), votes: [vote("amani", "b", "pass")] });
    expect(whoToRemind(i, "half_time", new Set())).toEqual(["brian", "dalia"]);
  });

  it("after the lock nobody is reminded", () => {
    expect(whoToRemind(input({ plan: plan({ state: "locked" }) }), "half_time", new Set())).toEqual([]);
  });

  it("'Nudge N people' reaches each at most once an hour", () => {
    const i = input({ now: at(15) });
    expect(nudgeTargets(i, new Map())).toEqual(["amani", "brian", "dalia"]);
    expect(nudgeTargets(i, new Map([["amani", at(14, 30)], ["brian", at(14) - MIN]]))).toEqual(["brian", "dalia"]);
    expect(FLOW_TIMES.manualNudgeGapMs).toBe(HR);
  });
});

const crowd: Attendee[] = [
  { id: "org", kind: "member", reachable: true, attendance: "going" },
  { id: "amani", kind: "member", reachable: true, attendance: "going" },
  { id: "brian", kind: "member", reachable: true, attendance: "maybe" },
  { id: "chebet", kind: "light_guest", reachable: false, attendance: "going" },
  { id: "dalia", kind: "member", reachable: true, attendance: "cant" },
  { id: "eli", kind: "named_guest", reachable: false, attendance: "going" },
];

describe("T35 Going, Maybe, Can't and 'Still coming?'", () => {
  it("asked about 2.5 hours before the table, to reachable people Going, once; not when decided too late", () => {
    expect(stillComingAt(at(20), at(12))).toBe(at(17, 30));
    expect(stillComingAt(at(20), at(18))).toBe(at(18));
    expect(stillComingAt(at(20), at(19, 30))).toBeUndefined();
    expect(stillComingAsk(crowd)).toEqual(["org", "amani"]);
    expect(stillComingAsk(crowd.map((p) => (p.id === "amani" ? { ...p, stillComing: "yes" as const } : p)))).toEqual(["org"]);
  });

  it("a 'No' makes them Can't, drops the head count and offers the organiser a resize", () => {
    const r = answerStillComing(crowd, "amani", "no", { bookedFor: 4 });
    expect(r).toMatchObject({ attendance: "cant", headCountBefore: 4, headCountAfter: 3, offerResize: { from: 4, to: 3, send: "tell_on_arrival" } });
    const two = answerStillComing(crowd, "amani", "no", { bookedFor: 5 });
    expect(two.offerResize).toEqual({ from: 5, to: 3, send: "after_one_tap" });
  });

  it("'Late' and 'Yes' keep them Going; no table, no resize offer", () => {
    expect(answerStillComing(crowd, "amani", "late", { bookedFor: 4 })).toEqual({ attendance: "going", headCountBefore: 4, headCountAfter: 4 });
    expect(answerStillComing(crowd, "amani", "no").offerResize).toBeUndefined();
  });

  it("a head count set by hand stays; a 'No' from someone Going only offers a table one smaller", () => {
    expect(answerStillComing(crowd, "amani", "no", { headCountOverride: 8, bookedFor: 8 })).toMatchObject({ headCountAfter: 8, offerResize: { from: 8, to: 7 } });
    // Already resized once: the next drop offers one fewer again.
    expect(answerStillComing(crowd, "amani", "no", { headCountOverride: 8, bookedFor: 7 }).offerResize).toMatchObject({ from: 7, to: 6 });
    expect(answerStillComing(crowd, "amani", "late", { headCountOverride: 8, bookedFor: 6 }).offerResize).toBeUndefined();
  });
});

describe("T37 note and change alerts reach Going and Maybe only", () => {
  it("Going and Maybe, reachable, not the one who made the change; never Can't or a named guest", () => {
    expect(alertAudience(crowd, "org")).toEqual(["amani", "brian"]);
    expect(alertAudience(crowd, null)).toEqual(["org", "amani", "brian"]);
  });
});
