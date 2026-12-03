/** plan/12 section 4, rows 31 to 45. */
import { expect, it } from "vitest";
import {
  K,
  applyStep1,
  canAct,
  cutoffOf,
  decideOpen,
  decideSimple,
  headCount,
  headCountChange,
  k14StillOnAt,
  k2LockAt,
  k8LatestCutoffWithHold,
  lockStep,
  nextAfterDecline,
  repickEligibility,
  rsvpByOf,
  stateAtShare,
} from "./harness/engine.js";
import { row } from "./harness/rows.js";
import { HoldRegister, IllegalStep, PlanWalk } from "./harness/walk.js";
import { A, B, C, at, cant, crew, pick, places, plan, vote, HOUR, MIN } from "./harness/world.js";
import { scenarioLateJoiner } from "./harness/fixtures.js";

row(31, () => {
  it("a wrong number moves to the next place that passes step 1", () => {
    const d = decideSimple({
      planId: "p31",
      organiserId: "sc-wanjiru",
      people: crew(),
      options: places(3),
      votes: [pick("sc-wanjiru", A, 1), pick("sc-brian", A, 2), pick("sc-sam", B, 3)],
    });
    expect(nextAfterDecline(d, [A]).placeId).toBe(B);
  });

  it("walk: self route, 'Wrong number' (T9b), the next place says yes", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T9b").go("T7").go("T8").go("T11");
    expect(w.end().steps.filter((s) => s === "T9b")).toHaveLength(1);
  });
});

row(32, () => {
  it("K11: no reply 45 minutes after the first send; the organiser may wait 30 more once", () => {
    expect(K.K11).toMatchObject({ afterFirstSendMs: 45 * MIN, waitMoreMs: 30 * MIN });
  });

  it("walk: hold asked (T22), no answer at K11, carry on without a hold (T23 released)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").to(at("16:05")).go("T22").arm("K11", at("16:50")).arm("K7", at("17:50"));
    w.fire("K11").cancel("K7").go("T23", "open").arm("K2", at("17:45")).fire("K2").go("T4").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(33, () => {
  it("'We can hold until 5pm': the cutoff moves to 4:40pm (K8, 20 minutes before)", () => {
    expect(k8LatestCutoffWithHold(at("17:00"))).toBe(at("16:40"));
    expect(cutoffOf(plan(), at("17:00"))).toBe(at("16:40"));
    // An earlier cutoff the organiser set stays.
    expect(cutoffOf(plan({ cutoffOverride: at("16:15") }), at("17:00"))).toBe(at("16:15"));
  });

  it("walk: hold, cutoff moved, the plan locks on the held place, the hold confirms (T23 to booked)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22").arm("K7", at("17:00")).arm("K2", k2LockAt(at("16:40")));
    w.fire("K2").go("T4").cancel("K7").go("T23", "booked").to(at("20:00")).go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(34, () => {
  it("walk: one active attempt per plan; a second Book is refused while one runs", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7");
    expect(() => w.go("T7")).toThrow(IllegalStep);
    w.go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("walk: agent attempt, 'Take over yourself? Yes' withdraws it first, self route, the venue says yes", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7");
    // Book is still refused while the agent's attempt runs; the take-over is the only way in.
    expect(() => w.go("T7")).toThrow(IllegalStep);
    w.go("T7t");
    expect(w.withdrawn).toBe(1);
    expect(() => w.go("T7")).toThrow(IllegalStep);
    w.go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("walk: a take-over with no attempt running is refused", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2");
    expect(() => w.go("T7t")).toThrow(IllegalStep);
  });
});

row(35, () => {
  it("walk: the venue asks for a deposit; the organiser pays the venue directly and it is booked", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("walk: or the organiser picks the next place instead (T9a, then a new attempt)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T9a").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(36, () => {
  // The walk's register is the oracle's copy of the rule; the product rule waits for G2 (schema) and G8 (agent).
  it("walk: a fork and the first plan both end; the second plan cannot hold while the first does", () => {
    const holds = new HoldRegister();
    const night = "sc-crew:2027-02-05";
    const first = new PlanWalk("pick_place", at("16:00"), { holds, crewNight: night, planId: "first" }).go("T1").go("T22").arm("K7", at("17:50"));
    first.to(at("16:30")).go("T14");
    const second = new PlanWalk("pick_place", at("16:30"), { holds, crewNight: night, planId: "second" }).go("T1");
    expect(() => second.go("T22")).toThrow(/Only one plan per crew per night/);
    second.go("T2").go("T7").go("T8").go("T11");
    first.go("T2").cancel("K7").go("T23", "booked").go("T11");
    expect(first.end().state).toBe("happened");
    expect(second.end().state).toBe("happened");
    expect(second.steps.map((s) => s.t)).not.toContain("T22");
  });

  it("walk: once the first plan releases its hold, the second may ask", () => {
    const holds = new HoldRegister();
    const night = "sc-crew:2027-02-05";
    const first = new PlanWalk("pick_place", at("16:00"), { holds, crewNight: night, planId: "first" }).go("T1").go("T22").go("T23", "open");
    const second = new PlanWalk("pick_place", at("16:30"), { holds, crewNight: night, planId: "second" }).go("T1");
    expect(() => second.go("T22")).not.toThrow();
    expect(first.state).toBe("open");
  });
});

row(37, () => {
  it("walk: the organiser can't make it; the role passes; the table stays and the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T8").go("T16");
    expect(w.state).toBe("booked");
    w.go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("walk: the organiser deletes their account the day before and nobody accepts in 24 hours: the table is cancelled before the night", () => {
    const w = new PlanWalk("pick_place", at("10:00", -1)).go("T1").go("T2").go("T7").go("T8").arm("handover-24h", at("10:00", -1) + 24 * HOUR);
    expect(at("10:00", -1) + 24 * HOUR).toBeLessThan(at("20:00"));
    w.fire("handover-24h").go("T12");
    expect(w.end().state).toBe("cancelled");
  });

  // Spec gap for the G0 owner (docs/product/04, 1.4): a deletion on the day of the table (Friday 10:00
  // for 20:00) gives a 24-hour hand-over that ends on Saturday 10:00, after the night. Which wins:
  // the 24 hours, or the table time? Until it is answered the test cannot be written.
  it.todo("G0 owner: when the 24-hour hand-over would outlast the table, does the hand-over end at the table?");
});

row(38, () => {
  it("K21: a confirmed booking completes 3 hours after the table; K22 expires the plan after 48 hours", () => {
    expect(K.K21.afterTableMs).toBe(3 * HOUR);
    expect(K.K22.afterTableMs).toBe(48 * HOUR);
  });

  for (const route of ["hold", "confirmed", "unanswered self route"] as const) {
    it(`walk: a plan with a ${route} expires at K22 with no timer left`, () => {
      const w = new PlanWalk("pick_place", at("16:00")).go("T1");
      if (route === "hold") {
        w.go("T22").arm("K7", at("17:50")).go("T2").fire("K7").go("T23", "locked");
      } else {
        w.go("T2").go("T7");
        if (route === "confirmed") w.go("T8").arm("K21", at("23:00")).fire("K21");
      }
      w.arm("K22", at("20:00") + 48 * HOUR).fire("K22").go("T17");
      expect(w.end().state).toBe("expired");
    });
  }
});

row(39, () => {
  it("walk: booked, the venue reports a no-show, nobody checks in; the plan expires", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T8");
    w.arm("K22", at("20:00") + 48 * HOUR).to(at("21:00")).fire("K22").go("T17");
    expect(w.end().state).toBe("expired");
  });
});

row(40, () => {
  it("K12: first check 45 minutes after the tap, the second 2 hours later or 3 hours before the table; none inside 2 hours", () => {
    expect(K.K12).toMatchObject({
      firstAfterMs: 45 * MIN,
      secondAfterFirstMs: 2 * HOUR,
      secondBeforeTableMs: 3 * HOUR,
      noneWithinTableMs: 2 * HOUR,
    });
  });

  it("walk: nobody answers 'Did they say yes?'; the plan stays in booking; 'We're here' ends it", () => {
    const w = new PlanWalk("pick_place", at("13:00")).go("T1").go("T2").to(at("13:10")).go("T7");
    w.arm("K12-first", at("13:55")).arm("K12-second", at("15:55")).fire("K12-first").fire("K12-second");
    expect(w.state).toBe("booking");
    w.to(at("20:00")).go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("walk: or K22 expires it", () => {
    const w = new PlanWalk("pick_place", at("13:00")).go("T1").go("T2").go("T7").arm("K22", at("20:00") + 48 * HOUR).fire("K22").go("T17");
    expect(w.end().state).toBe("expired");
  });
});

row(41, () => {
  it("a hold confirms with no new tap only within 1 of the count on the hold sheet", () => {
    expect(headCountChange(6, 7).holdMayAutoConfirm).toBe(true);
    expect(headCountChange(6, 8).holdMayAutoConfirm).toBe(false);
    expect(headCountChange(6, 4).holdMayAutoConfirm).toBe(false);
  });

  it("walk: the organiser is away at K7: the hold is released", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22").arm("K7", at("17:50")).arm("K2", at("17:45"));
    w.fire("K2").go("T4").fire("K7").go("T23", "locked").go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("walk: a deposit was paid: at K7 it confirms at the sheet's count", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22").arm("K7", at("17:50")).arm("K2", at("17:45"));
    w.fire("K2").go("T4").fire("K7").go("T23", "booked").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(42, () => {
  const people = () => crew("mixed-reach");

  it("a guest's Can't on the organiser's place does not remove it; the organiser sees it", () => {
    const res = applyStep1(places(3), [cant("sc-guest-tom", A, "guest", at("16:10"))], people());
    expect(res.inList.map((o) => o.placeId)).toEqual([A, B, C]);
    expect(res.counts.get(A)).toEqual({ member: 0, guest: 1 });
    const d = decideOpen({
      planId: "p42",
      organiserId: "sc-otieno",
      people: people(),
      options: places(3),
      votes: [vote("sc-otieno", A, "in", 1)],
      cants: [cant("sc-guest-tom", A, "guest", at("16:10"))],
    });
    expect(d.placeId).toBe(A);
    expect(d.ranking.find((t) => t.placeId === A)!.guestCants).toBe(1);
  });

  it("Remove takes it off; a member's Can't removes; the organiser's Keep shows on the card", () => {
    expect(applyStep1(places(3), [cant("sc-guest-tom", A, "guest", 1)], people(), { [A]: "remove" }).removed).toEqual([{ placeId: A, reason: "cant" }]);
    expect(applyStep1(places(3), [cant("sc-zuri", B, "member", 1)], people()).removed).toEqual([{ placeId: B, reason: "cant" }]);
    const kept = decideOpen({
      planId: "p42",
      organiserId: "sc-otieno",
      people: people(),
      options: places(3),
      votes: [vote("sc-otieno", B, "in", 1)],
      cants: [cant("sc-zuri", B, "member", 2)],
      overrides: { [B]: "keep" },
    });
    expect(kept.placeId).toBe(B);
    expect(kept.why.line).toContain("Otieno kept this place although 1 person said they can't.");
  });

  it("Can'ts never take the list below 2; past that, a note to the organiser", () => {
    const res = applyStep1(places(2), [cant("sc-zuri", A, "member", 1)], people());
    expect(res.inList).toHaveLength(2);
    expect(res.organiserNotes).toHaveLength(1);
  });

  it("Can't is one per person, and not in Simple mode", () => {
    const tom = people().find((p) => p.id === "sc-guest-tom");
    const open = plan({ mode: "open", organiserId: "sc-otieno" });
    expect(canAct(open, tom, { kind: "cant", placeId: A }, { cants: [cant("sc-guest-tom", B, "guest", 1)] })).toEqual({ ok: false, reason: "cant_used" });
    expect(canAct(plan({ organiserId: "sc-otieno" }), tom, { kind: "cant", placeId: A })).toEqual({ ok: false, reason: "simple_mode" });
  });

  it("walk: Keep, the vote locks on the place, the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).fire("K2").go("T4").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(43, () => {
  it("a visitor who has not joined can do nothing on the plan", () => {
    expect(canAct(plan(), undefined, { kind: "pick", placeId: A })).toEqual({ ok: false, reason: "not_in" });
  });

  it("walk: a stranger joins and is removed (no transition); the plan goes on", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).to(at("16:30")).fire("K2").go("T4").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(44, () => {
  it("shape D is locked at share and refuses votes, Can't and re-pick asks", () => {
    expect(stateAtShare("rsvp")).toEqual({ state: "locked", lockReason: "organiser_pick" });
    const d = plan({ shape: "rsvp", state: "locked", lockReason: "organiser_pick", lockedAt: at("16:00"), lockedPlaceId: A });
    const [, brian] = crew();
    expect(canAct(d, brian, { kind: "pick", placeId: A })).toEqual({ ok: false, reason: "rsvp_plan" });
    expect(cutoffOf(d)).toBeUndefined();
    expect(lockStep({ plan: d, people: crew(), options: places(1), votes: [], now: at("19:00") })).toEqual({ action: "none" });
    expect(
      repickEligibility({ plan: d, person: brian, now: at("17:00"), tableConfirmed: false, asks: [], winnerPlaceId: A, votes: [] }),
    ).toEqual({ eligible: false, reason: "rsvp_plan" });
  });

  it("K4: 20:00 two days before for a plan 3 or more days ahead; otherwise as K1", () => {
    const ahead = plan({ shape: "rsvp", tableTime: at("20:00", 3) });
    expect(rsvpByOf(ahead)).toBe(at("20:00", 1));
    expect(rsvpByOf(plan({ shape: "rsvp" }))).toBe(at("17:30"));
  });

  it("a friend who taps after RSVP by is in, by the late-joiner rule", () => {
    const d = plan({ shape: "rsvp", state: "locked", tableTime: at("20:00", 3) });
    const late = scenarioLateJoiner(at("21:00", 1));
    expect(headCount(d, [...crew(), late])).toBe(6);
    expect(headCountChange(5, 6).send).toBe("tell_on_arrival");
  });

  it("walk: locked at share, hold at once (T22), K4 prompt, the hold confirms", () => {
    const w = new PlanWalk("rsvp", at("16:00")).go("T1");
    expect(w.state).toBe("locked");
    w.go("T22").arm("K4", at("20:00", 1)).arm("K7", at("20:20", 1)).fire("K4").fire("K7").go("T23", "booked");
    w.to(at("20:00", 3)).go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(45, () => {
  it("K14: the still-on check is 3 hours before a confirmed table", () => {
    expect(k14StillOnAt(at("20:00"), at("16:30"))).toBe(at("17:00"));
  });

  it("K14 is skipped when the confirm came later than that, or after an own tap in the 3 hours before", () => {
    expect(k14StillOnAt(at("20:00"), at("17:50"))).toBeUndefined();
    expect(k14StillOnAt(at("20:00"), at("12:00"), at("15:00"))).toBeUndefined();
    expect(k14StillOnAt(at("20:00"), at("12:00"), at("13:30"))).toBe(at("17:00"));
  });

  it("the release rule's numbers: fewer than 2 in, checked 2 hours before the table", () => {
    expect(K.K14).toMatchObject({ releaseUnderIn: 2, releaseCheckBeforeTableMs: 2 * HOUR });
  });

  it("walk: K14 unanswered, released (T25), walk-ins at K13, the night happens", () => {
    const w = new PlanWalk("pick_place", at("12:00")).go("T1").go("T2").go("T7").go("T8").arm("K14", at("17:00"));
    w.fire("K14").arm("K14-release", at("18:00")).fire("K14-release").go("T25");
    w.arm("K13", at("18:00")).fire("K13").go("T7").go("T8").to(at("20:00")).go("T11");
    expect(w.end().state).toBe("happened");
  });
});
