/** plan/12 section 4, rows 1 to 10. */
import { expect, it } from "vitest";
import {
  canAct,
  checkSetup,
  confirmLeader,
  decideOpen,
  decidePlan,
  decideSimple,
  decideSlot,
  headCount,
  headCountChange,
  justPick,
  k14StillOnAt,
  k3SuggestionsClose,
  lockStep,
  nextAfterDecline,
  type Option,
  type PlanInput,
} from "./harness/engine.js";
import { row } from "./harness/rows.js";
import { PlanWalk } from "./harness/walk.js";
import { A, B, C, D, at, crew, pick, places, plan, vote, HOUR, MIN } from "./harness/world.js";
import { scenarioLateJoiner } from "./harness/fixtures.js";

row(1, () => {
  it("Simple mode: K5 met raises 'Lock on X now?', never a lock", () => {
    const p = plan();
    const input: PlanInput = {
      plan: p,
      people: crew(),
      options: places(3),
      votes: [pick("sc-wanjiru", A, at("16:10")), pick("sc-brian", A, at("16:20")), pick("sc-sam", A, at("16:30"))],
      now: at("16:31"),
    };
    expect(lockStep(input)).toEqual({ action: "prompt", prompt: "early_agree", placeId: A });
  });

  it("Simple mode: one pick (the organiser's) raises no prompt", () => {
    const input: PlanInput = { plan: plan(), people: crew(), options: places(3), votes: [pick("sc-wanjiru", A, at("16:05"))], now: at("16:06") };
    expect(lockStep(input)).toEqual({ action: "none" });
  });

  it("Simple mode: everyone in has picked and the number in equals the head count: a prompt, not a lock", () => {
    const votes = [
      pick("sc-wanjiru", A, at("16:05")),
      pick("sc-brian", A, at("16:06")),
      pick("sc-sam", B, at("16:07")),
      pick("sc-akinyi", B, at("16:08")),
      pick("sc-musa", C, at("16:09")),
    ];
    const input: PlanInput = { plan: plan(), people: crew(), options: places(3), votes, now: at("16:10") };
    expect(lockStep(input)).toEqual({ action: "prompt", prompt: "everyone_voted", placeId: A });
    // The organiser set a head count of 6: one more is expected, so no prompt yet.
    expect(lockStep({ ...input, plan: plan({ headCountOverride: 6 }) })).toEqual({ action: "none" });
  });

  it("Open vote: K5 met after 2 hours with a small group In and nobody passing", () => {
    // Made on Thursday at 16:00 for Friday 20:00: the cutoff is Friday 12:00 (K1).
    const p = plan({ mode: "open", createdAt: at("16:00", -1), sharedAt: at("16:00", -1) });
    const votes = [vote("sc-wanjiru", A, "in", at("16:05", -1)), vote("sc-brian", A, "in", at("16:10", -1))];
    const base: PlanInput = { plan: p, people: crew(), options: places(3), votes, now: at("16:30", -1) };
    expect(lockStep(base).action).toBe("none");
    // 2 In of 5 is not more than half; 2 hours since sharing meets K5.
    expect(lockStep({ ...base, now: at("18:00", -1) })).toMatchObject({ action: "prompt", prompt: "early_agree" });
  });

  it("walk: open, T3 lock prompt answered, booked, the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K1", at("17:30")).arm("K2", at("17:45"));
    w.to(at("16:31")).go("T3").cancel("K1").cancel("K2");
    w.go("T7").go("T8").to(at("20:00")).go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(2, () => {
  it("open vote: a place added before K3 joins the list; earlier votes stay; the leader holds", () => {
    const people = crew();
    const votes = [vote("sc-brian", A, "in", at("16:10")), vote("sc-sam", A, "in", at("16:12")), vote("sc-akinyi", B, "pass", at("16:14"))];
    const before = decideOpen({ planId: "p2", organiserId: "sc-wanjiru", people, options: places(3), votes });
    const after = decideOpen({ planId: "p2", organiserId: "sc-wanjiru", people, options: places(4), votes });
    expect(before.placeId).toBe(A);
    expect(after.placeId).toBe(A);
    expect(after.ranking.find((t) => t.placeId === A)!.in).toBe(2);
    expect(after.ranking.some((t) => t.placeId === D)).toBe(true);
    // A new place changes the leader only when votes change it.
    const moved = decideOpen({
      planId: "p2",
      organiserId: "sc-wanjiru",
      people,
      options: places(4),
      votes: [...votes, vote("sc-musa", D, "in", at("16:20")), vote("sc-akinyi", D, "in", at("16:21")), vote("sc-wanjiru", D, "in", at("16:22"))],
    });
    expect(moved.placeId).toBe(D);
  });

  it("suggestions close at K3 (30 minutes before K1; at K1 when K1 is under 45 minutes away)", () => {
    expect(k3SuggestionsClose(at("16:00"), at("17:30"))).toBe(at("17:00"));
    expect(k3SuggestionsClose(at("18:30"), at("18:50"))).toBe(at("18:50"));
  });

  it("members suggest in the open vote; Simple mode refuses unless 'Suggest another' is on", () => {
    const [, brian] = crew();
    expect(canAct(plan({ mode: "open" }), brian, { kind: "suggest" })).toEqual({ ok: true });
    expect(canAct(plan(), brian, { kind: "suggest" })).toEqual({ ok: false, reason: "suggest_off" });
    expect(canAct(plan({ suggestAnotherOn: true }), brian, { kind: "suggest" })).toEqual({ ok: true });
  });

  it("walk: open vote with a late suggestion, locked at K2, cancelled the next day", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K3", at("17:00")).arm("K2", at("17:45"));
    w.to(at("16:45")).fire("K3").fire("K2").go("T4").go("T12");
    expect(w.end().state).toBe("cancelled");
  });
});

row(3, () => {
  const slots = [
    { id: "s19", start: at("19:00") },
    { id: "s20", start: at("20:00") },
    { id: "s21", start: at("21:00") },
  ];

  it("shape B: the slot most people say works wins; a tie goes to the earlier slot", () => {
    const people = crew();
    const tie = decideSlot(
      slots,
      [
        { personId: "sc-wanjiru", slotId: "s21" },
        { personId: "sc-brian", slotId: "s21" },
        { personId: "sc-sam", slotId: "s20" },
        { personId: "sc-akinyi", slotId: "s20" },
        { personId: "sc-musa", slotId: "s19" },
      ],
      people,
      180,
    );
    expect(tie.slotId).toBe("s20");
    expect(tie.why.code).toBe("slot_tie_earlier");
    expect(tie.why.line).toBe("A tie, 2 each. The 20:00 slot won because it is earlier.");
  });

  it("shapes B and C run only under 'More options' (the open vote)", () => {
    expect(checkSetup({ mode: "simple", shape: "pick_time" }, places(1), slots)).toContain("shape_needs_more_options");
    expect(checkSetup({ mode: "open", shape: "pick_time" }, places(1), slots)).toEqual([]);
    expect(checkSetup({ mode: "open", shape: "pick_both" }, places(3), slots)).toEqual([]);
  });

  it("shape C decides the place and the slot in one round", () => {
    const d = decidePlan({
      plan: plan({ mode: "open", shape: "pick_both" }),
      people: crew(),
      options: places(3),
      votes: [vote("sc-brian", B, "in", at("16:10")), vote("sc-sam", B, "in", at("16:11"))],
      slots,
      slotAnswers: [{ personId: "sc-brian", slotId: "s21" }],
      now: at("16:30"),
    });
    expect(d.place.placeId).toBe(B);
    expect(d.slot?.slotId).toBe("s21");
  });

  it("walk: the time moves (T13 keeps the state), then the night happens", () => {
    const w = new PlanWalk("pick_time", at("16:00")).go("T1").arm("K2", at("17:45"));
    w.go("T13").fire("K2").go("T4").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(4, () => {
  it("Simple mode: a tie goes to the organiser's pick", () => {
    const d = decideSimple({
      planId: "p4",
      organiserId: "sc-wanjiru",
      people: crew(),
      options: places(3),
      votes: [pick("sc-wanjiru", B, at("16:05")), pick("sc-brian", A, at("16:06")), pick("sc-sam", A, at("16:07")), pick("sc-akinyi", B, at("16:08"))],
    });
    expect(d.placeId).toBe(B);
    expect(d.why.code).toBe("tie_organiser_pick");
    expect(d.why.line).toBe("A tie, 2 each. Wanjiru's pick, Baobab Terrace, stands.");
  });

  it("Simple mode: the organiser picked neither: the better fit score wins", () => {
    const d = decideSimple({
      planId: "p4",
      organiserId: "sc-wanjiru",
      people: crew(),
      options: places(3),
      votes: [
        pick("sc-wanjiru", C, at("16:05")),
        pick("sc-brian", A, at("16:06")),
        pick("sc-sam", A, at("16:07")),
        pick("sc-akinyi", B, at("16:08")),
        pick("sc-musa", B, at("16:09")),
      ],
    });
    expect(d.placeId).toBe(A);
    expect(d.why.code).toBe("tie_fit");
  });

  it("open vote: fewest Pass, then the shorter trip, then the fit score", () => {
    const people = crew();
    const base = { planId: "p4", organiserId: "sc-wanjiru", people };
    const fewestPass = decideOpen({
      ...base,
      options: places(2),
      votes: [
        vote("sc-brian", A, "in", 1), vote("sc-sam", A, "in", 2), vote("sc-akinyi", A, "pass", 3),
        vote("sc-brian", B, "in", 4), vote("sc-sam", B, "in", 5),
      ],
    });
    expect(fewestPass.placeId).toBe(B);
    expect(fewestPass.why.line).toBe("2 In each. Baobab Terrace won because fewer people passed.");

    const trip: Option[] = places(2).map((o) => ({
      ...o,
      travelMinutes: o.placeId === A ? { "sc-wanjiru": 40, "sc-brian": 10, "sc-sam": 15 } : { "sc-wanjiru": 25, "sc-brian": 20, "sc-sam": 20 },
    }));
    const tied = [vote("sc-brian", A, "in", 1), vote("sc-brian", B, "in", 2)];
    const shorter = decideOpen({ ...base, options: trip, votes: tied });
    expect(shorter.placeId).toBe(B);
    expect(shorter.why.code).toBe("shorter_trip");

    const fit = decideOpen({ ...base, options: places(2), votes: tied });
    expect(fit.placeId).toBe(A);
    expect(fit.why.code).toBe("fit_score");
  });

  it("open vote: a full tie asks the organiser before K2 and flips a seeded coin at K2", () => {
    const options = places(2).map((o) => ({ ...o, fit: 0.7 }));
    const votes = [vote("sc-brian", A, "in", 1), vote("sc-brian", B, "in", 2)];
    const input = { planId: "p4-coin", organiserId: "sc-wanjiru", people: crew(), options, votes };
    expect(decideOpen(input)).toMatchObject({ status: "needs_organiser", why: { code: "organiser_tiebreak" } });
    const flip1 = decideOpen({ ...input, atLockConfirm: true });
    const flip2 = decideOpen({ ...input, atLockConfirm: true });
    expect(flip1.status).toBe("decided");
    expect(flip1.why.code).toBe("coin_flip");
    expect(flip1.placeId).toBe(flip2.placeId);
  });

  it("the guard: the most In loses when more than half who voted on it passed", () => {
    const d = decideOpen({
      planId: "p4",
      organiserId: "sc-wanjiru",
      people: crew(),
      options: places(2),
      votes: [
        vote("sc-wanjiru", A, "in", 1), vote("sc-brian", A, "in", 2),
        vote("sc-sam", A, "pass", 3), vote("sc-akinyi", A, "pass", 4), vote("sc-musa", A, "pass", 5),
        vote("sc-sam", B, "in", 6),
      ],
    });
    expect(d.placeId).toBe(B);
    expect(d.why.code).toBe("guard");
    expect(d.why.line).toBe("Kito Grill had the most In, but more than half of those who voted on it passed. Baobab Terrace won.");
  });

  it("walk: tie settled at K2, then the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K1", at("17:30")).arm("K2", at("17:45"));
    w.fire("K1").fire("K2").go("T4").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(5, () => {
  it("Simple mode: nobody picked: the first option stands; prompt at K1; lock at K2 as default_pick", () => {
    const input: PlanInput = { plan: plan(), people: crew(), options: places(3), votes: [], now: at("17:00") };
    const d = decidePlan(input).place;
    expect(d.status).toBe("needs_organiser");
    expect(d.placeId).toBe(A);
    expect(d.why.code).toBe("no_picks_default");
    expect(lockStep(input)).toEqual({ action: "none" });
    expect(lockStep({ ...input, now: at("17:30") })).toEqual({ action: "prompt", prompt: "cutoff", placeId: A });
    expect(lockStep({ ...input, now: at("17:45") })).toEqual({ action: "lock", reason: "default_pick", placeId: A });
  });

  it("open vote: nobody voted: the fit score chooses and the organiser confirms it", () => {
    const d = decideOpen({ planId: "p5", organiserId: "sc-wanjiru", people: crew(), options: places(3), votes: [] });
    expect(d.placeId).toBe(A);
    expect(confirmLeader(d, "Wanjiru", "deadline")?.why.line).toBe(
      "Nobody voted, so this is Plansy's best fit for the group. Wanjiru confirmed it.",
    );
  });

  it("walk: K1 prompt unanswered, K2 locks, the plan expires at K22 with no word", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K1", at("17:30")).arm("K2", at("17:45"));
    w.fire("K1").fire("K2").go("T4").arm("K22", at("20:00") + 48 * HOUR).fire("K22").go("T17");
    expect(w.end().state).toBe("expired");
  });
});

row(6, () => {
  it("only the organiser picked: their choice stands; the K2 lock reason is default_pick", () => {
    const input: PlanInput = { plan: plan(), people: crew(), options: places(3), votes: [pick("sc-wanjiru", B, at("16:05"))], now: at("17:45") };
    const d = decidePlan(input).place;
    expect(d.status).toBe("decided");
    expect(d.placeId).toBe(B);
    expect(lockStep(input)).toEqual({ action: "lock", reason: "default_pick", placeId: B });
  });

  it("they can book at once: Just pick locks now, reason organiser_pick", () => {
    const input: PlanInput = { plan: plan(), people: crew(), options: places(3), votes: [pick("sc-wanjiru", B, at("16:05"))], now: at("16:06") };
    const res = justPick(input, "sc-wanjiru", B);
    expect(res).toMatchObject({ ok: true, placeId: B, lockReason: "organiser_pick" });
    if (res.ok) expect(res.askFirst).toBeUndefined();
  });

  // Finding for G1 or G3 (README, "Findings for builders"): the row says the lone pick is "shown as their pick".
  it.fails("the decided line says whose pick it was (G1 or G6 owns it; the engine's line is only '1 of 5 picked it')", () => {
    const input: PlanInput = { plan: plan(), people: crew(), options: places(3), votes: [pick("sc-wanjiru", B, at("16:05"))], now: at("17:45") };
    expect(decidePlan(input).place.why.line).toMatch(/Wanjiru|organiser/i);
  });

  it("walk: Just pick, book at once, the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
    w.to(at("16:06")).go("T2").cancel("K2").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(7, () => {
  it("walk: a member forks the plan (T14); each plan ends on its own", () => {
    const first = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
    first.to(at("16:40")).go("T14");
    const second = new PlanWalk("pick_place", at("16:40")).go("T1").arm("K2", at("18:25"));
    second.to(at("17:00")).go("T2").cancel("K2").go("T7").go("T8").to(at("20:00")).go("T11");
    first.fire("K2").go("T4").to(at("20:00")).go("T11");
    expect(first.end().state).toBe("happened");
    expect(second.end().state).toBe("happened");
  });
});

row(8, () => {
  it("the vote stays closed to a late joiner; one tap in; a change of 1 is told on arrival", () => {
    const locked = plan({ state: "locked", lockedAt: at("17:45"), lockReason: "deadline", lockedPlaceId: A });
    const late = scenarioLateJoiner(at("18:10"), "member");
    const people = [...crew(), late];
    expect(canAct(locked, late, { kind: "pick", placeId: B })).toEqual({ ok: false, reason: "not_open" });
    expect(headCount(locked, crew())).toBe(5);
    expect(headCount(locked, people)).toBe(6);
    expect(headCountChange(5, 6)).toEqual({ send: "tell_on_arrival", holdMayAutoConfirm: true });
  });

  it("walk: locked, booked, a late joiner (no transition), the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
    w.fire("K2").go("T4").go("T7").go("T8").to(at("18:10")).to(at("20:00")).go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(9, () => {
  it("the head-count rule: a drop of 1 is never sent; 2 or more goes after one tap", () => {
    expect(headCountChange(6, 5).send).toBe("tell_on_arrival");
    expect(headCountChange(6, 4)).toEqual({ send: "after_one_tap", holdMayAutoConfirm: false });
    expect(headCountChange(6, 6).send).toBe("nothing");
  });

  it("walk: under 2 left, the organiser cancels (T12); K14 does not apply to a table confirmed after 17:00", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
    w.fire("K2").go("T4").go("T7").to(at("17:50")).go("T8");
    // 1.6: K14 is skipped when the confirm came later than 3 hours before the table, so none is armed.
    expect(k14StillOnAt(at("20:00"), w.now())).toBeUndefined();
    w.to(at("18:30")).go("T12");
    expect(w.end().state).toBe("cancelled");
  });

  it("walk: a table confirmed early gets its K14 at the engine's time; it fires (Still on) before the cancel", () => {
    const w = new PlanWalk("pick_place", at("10:00")).go("T1").go("T2").go("T7").go("T8");
    const k14 = k14StillOnAt(at("20:00"), w.now());
    expect(k14).toBe(at("17:00"));
    w.arm("K14", k14!).fire("K14");
    expect(w.now()).toBe(at("17:00"));
    w.to(at("18:30")).go("T12");
    expect(w.end().state).toBe("cancelled");
  });
});

row(10, () => {
  const decision = () =>
    decideSimple({
      planId: "p10",
      organiserId: "sc-wanjiru",
      people: crew(),
      options: places(3),
      votes: [pick("sc-wanjiru", A, 1), pick("sc-brian", A, 2), pick("sc-sam", A, 3), pick("sc-akinyi", B, 4), pick("sc-musa", B, 5)],
    });

  it("the venue says no: the next place, one tap, with the reason", () => {
    const next = nextAfterDecline(decision(), [A]);
    expect(next.placeId).toBe(B);
    expect(next.why.line).toBe("Kito Grill said no. Next up is the runner-up, Baobab Terrace (2 picked it).");
    expect(nextAfterDecline(decision(), [A, B]).placeId).toBe(C);
  });

  it("no place left: walk-ins and new options come next", () => {
    const none = nextAfterDecline(decision(), [A, B, C]);
    expect(none.placeId).toBeUndefined();
    expect(none.why.line).toContain("walk-in places and new options come next");
  });

  it("walk: agent route no (T9a) then self route no (T9b), then the third place says yes", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
    w.fire("K2").go("T4").go("T7").arm("K11", at("17:46") + 45 * MIN).to(at("18:00")).cancel("K11").go("T9a");
    w.go("T7").go("T9b").go("T7").go("T8").go("T11");
    expect(w.end().steps.filter((s) => s === "T7")).toHaveLength(3);
  });

});

