/** plan/12 section 4, rows 21 to 30. */
import { expect, it } from "vitest";
import {
  K,
  askLapsesAt,
  canStartQuickRepick,
  checkSetup,
  decideOpen,
  decideSimple,
  justPick,
  k13WalkInAt,
  k24InsideDeskHours,
  k6InsideSendingWindow,
  k7HoldConfirmBy,
  quickRepick,
  repickEligibility,
  swapWhy,
  type AskContext,
  type PlanInput,
} from "./harness/engine.js";
import { row } from "./harness/rows.js";
import { PlanWalk } from "./harness/walk.js";
import { A, B, C, at, crew, pick, places, plan, repickVote, vote, HOUR, MIN } from "./harness/world.js";
import { scenarioLateJoiner } from "./harness/fixtures.js";

row(21, () => {
  it("K13: walk-in places show 2 hours before the table, or at a later lock", () => {
    expect(k13WalkInAt(at("20:00"), at("17:45"))).toBe(at("18:00"));
    expect(k13WalkInAt(at("20:00"), at("19:05"))).toBe(at("19:05"));
  });

  it("walk: no table at K13; 'We're going anyway' (T8 as a walk-in); the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).fire("K2").go("T4");
    w.arm("K13", at("18:00")).fire("K13").go("T7").go("T8").to(at("20:00")).go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(22, () => {
  it("K20: 'Did you go?' at 10:00 next morning; K22 expires the plan 48 hours after the table", () => {
    expect(K.K20.nextMorningLocalMin).toBe(10 * 60);
    expect(K.K22.afterTableMs).toBe(48 * HOUR);
  });

  it("walk: no check-in at the table time; 'Yes, we went' next morning (T11)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T8");
    w.arm("K20-checkin", at("20:00")).arm("K20-didyougo", at("10:00", 1)).arm("K22", at("20:00") + 48 * HOUR);
    w.fire("K20-checkin").fire("K20-didyougo").go("T11").cancel("K22");
    expect(w.end().state).toBe("happened");
  });

  it("walk: nobody answers at all; K22 expires the plan (T17)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2");
    w.arm("K20-didyougo", at("10:00", 1)).arm("K22", at("20:00") + 48 * HOUR).fire("K20-didyougo").fire("K22").go("T17");
    expect(w.end().state).toBe("expired");
  });
});

row(23, () => {
  const lockedPlan = (extra = {}) =>
    plan({ state: "locked", lockedAt: at("17:45"), lockReason: "deadline", lockedPlaceId: A, ...extra });
  const picks = [pick("sc-wanjiru", A, 1), pick("sc-brian", B, 2), pick("sc-sam", A, 3), pick("sc-akinyi", C, 4), pick("sc-musa", C, 5)];
  const ctx = (personId: string, extra: Partial<AskContext> = {}): AskContext => ({
    plan: lockedPlan(),
    person: crew().find((p) => p.id === personId),
    now: at("18:00"),
    tableConfirmed: false,
    asks: [],
    winnerPlaceId: A,
    votes: picks,
    ...extra,
  });

  it("someone whose pick lost may ask, from the lock until K16 (90 minutes before the table)", () => {
    expect(repickEligibility(ctx("sc-brian"))).toEqual({ eligible: true, ground: "pick_lost", free: false, closeAt: at("18:30") });
    expect(repickEligibility(ctx("sc-brian", { now: at("18:30") }))).toEqual({ eligible: false, reason: "too_late" });
    expect(repickEligibility(ctx("sc-sam"))).toEqual({ eligible: false, reason: "no_ground" });
    expect(repickEligibility(ctx("sc-wanjiru"))).toEqual({ eligible: false, reason: "organiser" });
  });

  it("one ask per person, two per plan; the organiser can turn asks off", () => {
    expect(repickEligibility(ctx("sc-brian", { asks: [{ personId: "sc-brian", at: at("17:50") }] }))).toEqual({ eligible: false, reason: "already_asked" });
    const two = [{ personId: "sc-brian", at: at("17:50") }, { personId: "sc-akinyi", at: at("17:55") }];
    expect(repickEligibility(ctx("sc-musa", { asks: two }))).toEqual({ eligible: false, reason: "plan_limit" });
    expect(repickEligibility(ctx("sc-brian", { plan: lockedPlan({ repickAsksOn: false }) }))).toEqual({ eligible: false, reason: "asks_off" });
  });

  it("K16 is 3 hours before a confirmed table, and never after a deposit is marked paid", () => {
    expect(repickEligibility(ctx("sc-brian", { tableConfirmed: true }))).toEqual({ eligible: false, reason: "too_late" });
    expect(repickEligibility(ctx("sc-brian", { depositPaidAt: at("17:50") }))).toEqual({ eligible: false, reason: "too_late" });
  });

  it("K17: an ask lapses 30 minutes after it, or at K16 if sooner", () => {
    expect(askLapsesAt({ personId: "sc-brian", at: at("17:50") }, at("18:30"))).toBe(at("18:20"));
    expect(askLapsesAt({ personId: "sc-brian", at: at("18:10") }, at("18:30"))).toBe(at("18:30"));
  });

  it("quick re-pick: a tie keeps the current place; most In changes it; it ends at K18", () => {
    const base = {
      plan: lockedPlan(),
      people: crew(),
      currentPlaceId: A,
      places: places(3),
      startedAt: at("18:00"),
      closeAt: at("18:30"),
    };
    const tie = quickRepick({ ...base, votes: [repickVote("sc-brian", B, "in", at("18:05")), repickVote("sc-sam", A, "in", at("18:06"))], now: at("18:20") });
    expect(tie).toMatchObject({ status: "done", endsAt: at("18:20"), placeId: A, changed: false, why: { code: "repick_tie_keep" } });
    const moved = quickRepick({
      ...base,
      votes: [
        repickVote("sc-brian", B, "in", at("18:05")),
        repickVote("sc-akinyi", B, "in", at("18:06")),
        repickVote("sc-sam", A, "in", at("18:07")),
        // After K18: not counted.
        repickVote("sc-musa", A, "in", at("18:25")),
        repickVote("sc-wanjiru", A, "in", at("18:26")),
      ],
      now: at("18:30"),
    });
    expect(moved).toMatchObject({ placeId: B, changed: true, why: { code: "repick_vote" } });
    expect(moved.why.line).toBe("Quick re-pick: Baobab Terrace 2, Kito Grill 1, Jacaranda Kitchen 0.");
  });

  it("quick re-pick runs once, with at most 3 places; with nobody else reachable the organiser posts a line", () => {
    const p = lockedPlan();
    expect(canStartQuickRepick(p, crew(), "sc-wanjiru", places(3), at("18:00"), at("18:30"))).toEqual({ ok: true, endsAt: at("18:20"), postLine: false });
    expect(canStartQuickRepick({ ...p, quickRepickUsed: true }, crew(), "sc-wanjiru", places(3), at("18:00"), at("18:30"))).toEqual({ ok: false, reason: "used" });
    expect(canStartQuickRepick(p, crew(), "sc-wanjiru", places(4), at("18:00"), at("18:30"))).toEqual({ ok: false, reason: "too_many_places" });
    expect(canStartQuickRepick(p, crew(), "sc-brian", places(3), at("18:00"), at("18:30"))).toEqual({ ok: false, reason: "not_allowed" });
    const alone = crew("mixed-reach", { out: ["sc-zuri", "sc-guest-lena"] });
    expect(canStartQuickRepick({ ...p, organiserId: "sc-otieno" }, alone, "sc-otieno", places(2), at("18:00"), at("18:30"))).toMatchObject({ ok: true, postLine: true });
  });

  it("swap gives a new lock with reason repick_swap", () => {
    expect(swapWhy(B)).toEqual({ placeId: B, lockReason: "repick_swap", why: { code: "repick_swap", line: "Changed after a request." } });
  });

  it("walk: ask (T18), quick re-pick ends (T21), booked, the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).fire("K2").go("T4");
    w.to(at("18:00")).go("T18").arm("K17", at("18:30")).cancel("K17").arm("K18", at("18:20")).fire("K18").go("T21");
    w.go("T7").go("T8").to(at("20:00")).go("T11");
    expect(w.end().state).toBe("happened");
  });

  it("walk: an ask nobody answers lapses at K17 (T19)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T18").arm("K17", at("16:30")).fire("K17").go("T19");
    w.go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(24, () => {
  const input = (): PlanInput => ({
    plan: plan({ mode: "open" }),
    people: crew(),
    options: places(3),
    votes: [vote("sc-brian", A, "in", 1), vote("sc-sam", A, "in", 2), vote("sc-akinyi", A, "in", 3), vote("sc-musa", B, "in", 4)],
    now: at("17:00"),
  });

  it("against the vote, 'Just pick' asks first and the card shows the vote", () => {
    const res = justPick(input(), "sc-wanjiru", B);
    expect(res).toMatchObject({
      ok: true,
      placeId: B,
      lockReason: "organiser_pick",
      askFirst: "The group is leaning to Kito Grill (3 In). Pick Baobab Terrace anyway?",
      why: { line: "Wanjiru picked this. The vote had Kito Grill ahead, 3 to 1." },
    });
  });

  it("only the organiser or co-organiser may just pick", () => {
    expect(justPick(input(), "sc-brian", B)).toEqual({ ok: false, reason: "not_allowed" });
    const withHelper = { ...input(), plan: plan({ mode: "open", coOrganiserId: "sc-sam" }) };
    expect(justPick(withHelper, "sc-sam", B)).toMatchObject({ ok: true });
  });

  it("someone whose In was overridden may then ask for another place", () => {
    const res = repickEligibility({
      plan: plan({ mode: "open", state: "locked", lockedAt: at("17:00"), lockReason: "organiser_pick", lockedPlaceId: B }),
      person: crew()[1],
      now: at("17:10"),
      tableConfirmed: false,
      asks: [],
      winnerPlaceId: B,
      votes: input().votes,
    });
    expect(res).toMatchObject({ eligible: true, ground: "in_overridden" });
  });

  it("walk: T2 against the vote, booked, the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).to(at("17:00")).go("T2").cancel("K2");
    w.go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(25, () => {
  it("before the lock: the list is re-checked; a place the joiner's limit rules out cannot win", () => {
    const votes = [pick("sc-wanjiru", A, 1), pick("sc-brian", A, 2), pick("sc-sam", A, 3), pick("sc-akinyi", B, 4)];
    const before = decideSimple({ planId: "p25", organiserId: "sc-wanjiru", people: crew(), options: places(3), votes });
    expect(before.placeId).toBe(A);
    const joiner = scenarioLateJoiner(at("17:00"), "member");
    const rechecked = places(3).map((o) => (o.placeId === A ? { ...o, breaksLimit: true } : o));
    const after = decideSimple({ planId: "p25", organiserId: "sc-wanjiru", people: [...crew(), joiner], options: rechecked, votes });
    expect(after.placeId).toBe(B);
    expect(after.removed).toEqual([{ placeId: A, reason: "limit" }]);
  });

  it("after the lock: a free ask, outside the two per plan", () => {
    const joiner = scenarioLateJoiner(at("18:00"), "member");
    const res = repickEligibility({
      plan: plan({ state: "locked", lockedAt: at("17:45"), lockReason: "deadline", lockedPlaceId: A }),
      person: joiner,
      now: at("18:05"),
      tableConfirmed: false,
      asks: [{ personId: "sc-brian", at: at("17:50") }, { personId: "sc-musa", at: at("17:55") }],
      winnerPlaceId: A,
      votes: [],
      lateJoinerLimit: true,
    });
    expect(res).toEqual({ eligible: true, ground: "late_limit", free: true, closeAt: at("18:30") });
  });

  it("walk: the free ask is answered with a swap (T20)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).fire("K2").go("T4");
    w.to(at("18:05")).go("T18").go("T20").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(26, () => {
  it("one budget cap removes 4 of 6 places: 2 are left and a winner exists", () => {
    const capped = places(6).map((o, i) => (i >= 2 ? { ...o, breaksLimit: true } : o));
    const d = decideOpen({ planId: "p26", organiserId: "sc-wanjiru", people: crew(), options: capped, votes: [vote("sc-brian", B, "in", 1)] });
    expect(d.status).toBe("decided");
    expect(d.placeId).toBe(B);
    expect(d.removed).toHaveLength(4);
  });

  it("when the limits empty the list it says so; the list is never empty unseen", () => {
    const all = places(6).map((o) => ({ ...o, breaksLimit: true }));
    const d = decideOpen({ planId: "p26", organiserId: "sc-wanjiru", people: crew(), options: all, votes: [] });
    expect(d.status).toBe("nothing_passes");
    expect(d.why.line).not.toBe("");
  });

  // Pending, not checked today: "The person is asked; the organiser sees a count" ("One limit is hiding 5 places").
  it.todo("the person is asked and the organiser sees the count 'One limit is hiding 5 places' (G6 screen, G1 line)");

  it("walk: open vote, K2 lock on what is left, the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).fire("K2").go("T4").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(27, () => {
  it("set-up check (not the swap rule): the open vote holds 6 places; a 7th is refused at set-up", () => {
    expect(checkSetup({ mode: "open", shape: "pick_place" }, places(6))).toEqual([]);
    expect(checkSetup({ mode: "open", shape: "pick_place" }, places(6, { extra: true }))).toContain("too_many_options");
    expect(checkSetup({ mode: "simple", shape: "pick_place" }, places(4))).toContain("too_many_options");
  });

  // The row's behaviour is the swap rule of 1.5 (a 7th place replaces the lowest concierge pick with no In,
  // else the suggester's oldest, else the organiser is asked). Nothing here checks it: it waits for G3 and G5.
  it.todo("the swap rule of 1.5: a 7th place replaces the lowest concierge pick with no In, else the suggester's oldest, else the organiser is asked (G3, G5)");

  it("walk: the vote closes suggestions at K3, then locks at K2 and the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K3", at("17:00")).to(at("16:40")).fire("K3");
    w.arm("K2", at("17:45")).fire("K2").go("T4").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(28, () => {
  it("K6: the agent sends only 09:00 to 21:00 and never inside 2 hours of the table", () => {
    expect(k6InsideSendingWindow(at("17:00"), at("20:00"), 180)).toBe(true);
    expect(k6InsideSendingWindow(at("18:30"), at("20:00"), 180)).toBe(false);
    expect(k6InsideSendingWindow(at("08:30"), at("20:00"), 180)).toBe(false);
    expect(k6InsideSendingWindow(at("21:30"), at("20:00", 1), 180)).toBe(false);
  });

  it("K24: while the desk stands in, only inside Thursday to Sunday 10:00 to 21:00", () => {
    expect(k24InsideDeskHours(at("10:30"), 180)).toBe(true);
    expect(k6InsideSendingWindow(at("09:30"), at("20:00"), 180, { deskStandsIn: true })).toBe(false);
    // Monday 1 Feb 2027: the desk is closed all day.
    expect(k6InsideSendingWindow(at("12:00", -4), at("20:00", -4), 180)).toBe(true);
    expect(k6InsideSendingWindow(at("12:00", -4), at("20:00", -4), 180, { deskStandsIn: true })).toBe(false);
  });

  it("walk: rung 5, the organiser's own message (self route) inside 2 hours of the table: no K12 is armed, the venue says yes", () => {
    const w = new PlanWalk("pick_place", at("18:30")).go("T1").go("T2").go("T7");
    // K12: none inside 2 hours of the table, so a tap at 18:30 for a 20:00 table arms nothing.
    expect(at("20:00") - w.now()).toBeLessThan(K.K12.noneWithinTableMs);
    expect(w.pendingTimers()).toEqual([]);
    w.go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(29, () => {
  it("K7: a hold is offered only when its confirm-by is inside K6", () => {
    expect(k7HoldConfirmBy(at("17:30"), at("20:00"), 180)).toBe(at("17:50"));
    expect(k7HoldConfirmBy(at("15:00"), at("20:00"), 180)).toBe(at("15:20"));
    expect(k7HoldConfirmBy(at("18:50"), at("20:00"), 180)).toBeUndefined();
  });

  it("K15: a release goes out within 5 minutes", () => {
    expect(K.K15.withinMs).toBe(5 * MIN);
  });

  it("walk: hold (T22), the plan locks elsewhere, the hold is released (T23), the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T22").arm("K7", at("17:50")).arm("K2", at("17:45"));
    w.fire("K2").go("T4").cancel("K7").go("T23", "locked").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(30, () => {
  it("walk: booked, the venue cancels (T25), walk-ins, 'We're going anyway', the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).fire("K2").go("T4").go("T7").go("T8");
    expect(w.state).toBe("booked");
    w.to(at("18:40")).go("T25");
    expect(w.state).toBe("locked");
    w.go("T7").go("T8").to(at("20:00")).go("T11");
    expect(w.end().steps).toContain("T25");
  });
});
