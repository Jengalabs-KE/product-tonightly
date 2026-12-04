/** plan/12 section 4, rows 11 to 20. */
import { expect, it } from "vitest";
import {
  K,
  canAct,
  cutoffOf,
  decideOpen,
  decideSimple,
  decidedInChat,
  headCount,
  helperCandidates,
  justPick,
  k1Cutoff,
  k2LockAt,
  k9HelperAskAt,
  k9NextHelperAt,
  lockStep,
  voters,
  type PlanInput,
} from "./harness/engine.js";
import { row } from "./harness/rows.js";
import { GO_ANYWAY_QUESTION, limitsLine, tooFewGate } from "../../apps/api/src/modules/plans/limits-line.js";
import { IllegalStep, PlanWalk } from "./harness/walk.js";
import { A, B, at, crew, pick, places, plan, vote } from "./harness/world.js";

row(11, () => {
  it("K9 asks a helper at the times of the plan/12 1.6 worked table", () => {
    // Made 1:00pm: K1 3:00pm, K2 3:15pm; the automatic lock's "book it?" prompt goes unanswered.
    const at1300 = plan({ createdAt: at("13:00") });
    const k1a = cutoffOf(at1300)!;
    expect(k1a).toBe(at("15:00"));
    expect(k9HelperAskAt(k2LockAt(k1a), k1a, at1300.tableTime)).toBe(at("16:15"));
    // Made 4:00pm: K2 5:45pm; the table is under 3 hours away, so 30 minutes.
    const at1600 = plan();
    const k1b = cutoffOf(at1600)!;
    expect(k9HelperAskAt(k2LockAt(k1b), k1b, at1600.tableTime)).toBe(at("18:15"));
    // Made 6:30pm: not run (under 90 minutes would remain; K13 covers it).
    const at1830 = plan({ createdAt: at("18:30") });
    const k1c = cutoffOf(at1830)!;
    expect(k1c).toBe(at("18:50"));
    expect(k9HelperAskAt(k2LockAt(k1c), k1c, at1830.tableTime)).toBeUndefined();
    // The next helper 30 minutes after the first.
    expect(k9NextHelperAt(at("16:15"))).toBe(at("16:45"));
  });

  it("K9 never runs before K1, even when the prompt came early", () => {
    const p = plan({ createdAt: at("13:00") });
    expect(k9HelperAskAt(at("13:10"), cutoffOf(p)!, p.tableTime)).toBe(at("15:00"));
  });

  it("only reachable members are asked, oldest first; never guests, the organiser or the co-organiser", () => {
    const people = crew("mixed-reach");
    const p = plan({ organiserId: "sc-otieno" });
    expect(helperCandidates(p, people).map((x) => x.id)).toEqual(["sc-zuri"]);
    expect(helperCandidates({ ...p, coOrganiserId: "sc-zuri" }, people)).toEqual([]);
  });

  it("walk: the organiser is silent, a helper is added (T16) and books", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
    w.fire("K2").go("T4").arm("K9", at("18:15")).fire("K9").go("T16").go("T7").go("T8").to(at("20:00")).go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(12, () => {
  it("'We decided in the chat' locks with reason outside and says so", () => {
    expect(decidedInChat(B)).toEqual({ placeId: B, lockReason: "outside", why: { code: "outside", line: "Decided in the group chat." } });
  });

  it("walk: T5, then the booking sheet opens (T7)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
    w.to(at("16:20")).go("T5").cancel("K2").go("T7").go("T8").go("T11");
    expect(w.end().steps).toContain("T5");
  });
});

row(13, () => {
  for (const from of ["locked", "booking", "booked"] as const) {
    it(`walk: cancel from ${from} ends cancelled with no timer left`, () => {
      const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
      w.fire("K2").go("T4");
      if (from !== "locked") w.go("T7");
      if (from === "booked") w.go("T8");
      expect(w.state).toBe(from);
      w.arm("K13", at("18:00")).cancel("K13").go("T12");
      expect(w.end().state).toBe("cancelled");
    });
  }

  it("walk: an ended plan cannot be cancelled", () => {
    const w = new PlanWalk("rsvp", at("16:00")).go("T1").go("T11");
    expect(() => w.go("T12")).toThrow(IllegalStep);
  });
});

row(14, () => {
  it("moving to Saturday gives the new day's cutoff (evening plan made a day ahead: 12:00 on the day)", () => {
    const moved = plan({ tableTime: at("20:00", 1) });
    expect(cutoffOf(moved)).toBe(at("12:00", 1));
  });

  it("walk: moved (T13) while booked keeps the state; the night happens on the new day", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45"));
    w.fire("K2").go("T4").go("T7").go("T8").to(at("17:50")).go("T13");
    expect(w.state).toBe("booked");
    w.to(at("20:00", 1)).go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(15, () => {
  it("K23: the weekly prompt is 18:00 the day before the crew's usual day", () => {
    expect(K.K23).toMatchObject({ localMin: 18 * 60, daysBefore: 1 });
  });

  it("walk: 'Repeat this plan' is offered only on a past plan (T15)", () => {
    const live = new PlanWalk("pick_place", at("16:00")).go("T1");
    expect(() => live.go("T15")).toThrow(IllegalStep);
    const past = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T11").go("T15");
    expect(past.end().state).toBe("happened");
    const next = new PlanWalk("pick_place", at("18:00", 6)).go("T1").go("T2").go("T11");
    expect(next.end().state).toBe("happened");
  });
});

row(16, () => {
  it("names the organiser adds count for the head count and cannot vote", () => {
    const people = crew("whatsapp-only");
    const p = plan({ organiserId: "sc-neema" });
    expect(headCount(p, people)).toBe(4);
    expect(voters(people).map((x) => x.id)).toEqual(["sc-neema"]);
    expect(canAct(p, people[1], { kind: "pick", placeId: A })).toEqual({ ok: false, reason: "named_guest" });
    // The group said 6 in the chat: the organiser sets the head count by hand.
    expect(headCount({ ...p, headCountOverride: 6 }, people)).toBe(6);
  });

  it("the organiser's own pick decides when nobody else taps", () => {
    const d = decideSimple({
      planId: "p16",
      organiserId: "sc-neema",
      people: crew("whatsapp-only"),
      options: places(2),
      votes: [pick("sc-neema", B, at("16:05"))],
    });
    expect(d.placeId).toBe(B);
  });

  it("walk: open, the organiser just picks, the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").go("T2").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(17, () => {
  it("a light guest's one tap is the RSVP and the pick, and counts", () => {
    const people = crew("mixed-reach");
    const tom = people.find((x) => x.id === "sc-guest-tom")!;
    const p = plan({ organiserId: "sc-otieno" });
    expect(canAct(p, tom, { kind: "pick", placeId: B })).toEqual({ ok: true });
    const d = decideSimple({
      planId: "p17",
      organiserId: "sc-otieno",
      people,
      options: places(2),
      votes: [pick("sc-guest-tom", B, at("16:10")), pick("sc-guest-lena", B, at("16:11")), pick("sc-otieno", A, at("16:12"))],
    });
    expect(d.placeId).toBe(B);
    expect(d.why.line).toBe("Baobab Terrace won. 2 of 4 picked it.");
  });

  it("walk: guests join, K2 locks, the night happens", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K2", at("17:45")).fire("K2").go("T4").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(18, () => {
  const everyonePasses = (now: number): PlanInput => ({
    plan: plan({ mode: "open" }),
    people: crew(),
    options: places(2),
    votes: crew().flatMap((p, i) => [vote(p.id, A, "pass", at("16:10") + i), vote(p.id, B, "pass", at("16:20") + i)]),
    now,
  });

  it("everyone passed on everything: nothing passes; Plansy offers 2 new places", () => {
    const d = decideOpen({ planId: "p18", organiserId: "sc-wanjiru", people: crew(), options: places(2), votes: everyonePasses(0).votes });
    expect(d.status).toBe("nothing_passes");
    expect(d.why.code).toBe("everyone_passed");
    expect(d.placeId).toBeUndefined();
  });

  it("the timer never locks on its own: a prompt at K1, and still a prompt at K2", () => {
    expect(lockStep(everyonePasses(at("17:00")))).toEqual({ action: "none" });
    expect(lockStep(everyonePasses(at("17:30")))).toEqual({ action: "prompt", prompt: "cutoff" });
    expect(lockStep(everyonePasses(at("17:50")))).toEqual({ action: "prompt", prompt: "cutoff" });
  });

  it("'Just pick' still works", () => {
    expect(justPick(everyonePasses(at("17:31")), "sc-wanjiru", B)).toMatchObject({ ok: true, placeId: B, lockReason: "organiser_pick" });
  });

  it("walk: K1 prompt, the organiser just picks (T2)", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K1", at("17:30")).fire("K1").go("T2").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(19, () => {
  const blocked = () => places(3).map((o) => ({ ...o, breaksLimit: true }));

  it("every place breaks a shared limit: nothing passes in Simple mode and the open vote", () => {
    const simple = decideSimple({ planId: "p19", organiserId: "sc-wanjiru", people: crew(), options: blocked(), votes: [] });
    expect(simple.status).toBe("nothing_passes");
    expect(simple.removed.map((x) => x.reason)).toEqual(["limit", "limit", "limit"]);
    const open = decideOpen({ planId: "p19", organiserId: "sc-wanjiru", people: crew(), options: blocked(), votes: [] });
    expect(open.status).toBe("nothing_passes");
  });

  it("a place that breaks a limit can never be picked, not even by the organiser", () => {
    const input: PlanInput = { plan: plan(), people: crew(), options: blocked(), votes: [], now: at("16:30") };
    expect(justPick(input, "sc-wanjiru", A)).toEqual({ ok: false, reason: "breaks_limit" });
    expect(lockStep({ ...input, now: at("17:50") })).toEqual({ action: "prompt", prompt: "cutoff" });
  });

  // 04 says Tilly "says which shared setting to loosen". The engine's line does not; the API's
  // `limitsLine` (G3, `apps/api/src/modules/plans/limits-line.ts`) is the organiser's line.
  it("the engine's own line does not name a setting; the API's line does", () => {
    const d = decideSimple({ planId: "p19", organiserId: "sc-wanjiru", people: crew(), options: blocked(), votes: [] });
    expect(d.why.line).not.toMatch(/loosen/i);
    expect(limitsLine([["budget"], ["budget"], ["budget"]])).toMatch(/loosen the shared budget/i);
  });

  it("the line names the shared setting that rules out the most places, at most two, and no person", () => {
    // Budget rules out all three places, the time one: the budget is named first.
    const line = limitsLine([["budget"], ["budget"], ["budget", "hours"]]);
    expect(line).toBe("Every place is ruled out by the shared budget and the time. Loosen the shared budget or the time, or add new places.");
    expect(limitsLine([["hours"], ["capacity"], ["hours", "capacity"]])).toMatch(/the time and the group size|the group size and the time/);
    expect(line).not.toMatch(/sc-|wanjiru|brian|sam|akinyi|musa/i);
  });

  it("allergy, diet, faith, age and 'not tonight' are never named: if they are all that is left, the line only says to add places", () => {
    const line = limitsLine([["diet"], ["allergy", "age"], ["not_tonight"]]);
    expect(line).not.toMatch(/diet|allergy|halal|faith|age|tonight|loosen/i);
    expect(line).toMatch(/add new places/i);
    // A private need beside a shared setting: only the setting is named.
    expect(limitsLine([["diet", "budget"], ["allergy", "budget"]])).toBe(
      "Every place is ruled out by the shared budget. Loosen the shared budget, or add new places.",
    );
  });

  it("walk: the organiser loosens the setting, then just picks", () => {
    const w = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K1", at("17:30")).fire("K1").go("T2").go("T7").go("T8").go("T11");
    expect(w.end().state).toBe("happened");
  });
});

row(20, () => {
  it("fewer than 2 in at K1 is visible to the engine as the head count", () => {
    const people = crew("five-friends", { out: ["sc-brian", "sc-sam", "sc-akinyi", "sc-musa"] });
    expect(headCount(plan(), people)).toBe(1);
    expect(k1Cutoff(plan())).toBe(at("17:30"));
  });

  const alone = (now: number) => ({
    plan: plan(),
    people: crew("five-friends", { out: ["sc-brian", "sc-sam", "sc-akinyi", "sc-musa"] }),
    options: places(3),
    votes: [pick("sc-wanjiru", A, at("16:05"))],
    now,
  });

  // The engine is unchanged (G1): it raises the plain cutoff prompt at K1 and a default_pick lock at
  // K2. The API puts `tooFewGate` (G3, limits-line.ts) in front of it, so these two are what the
  // API does with the engine's step (decision D3, answered 4 Dec: wait for the organiser).
  const gate = (input: PlanInput, trigger: "deadline" | "lock_confirm", asked: boolean) =>
    tooFewGate({ headCount: headCount(input.plan, input.people), now: input.now, cutoff: cutoffOf(input.plan), trigger, asked });

  it("at K1 with fewer than 2 in, the prompt is the too-few question, not the plain cutoff prompt", () => {
    const input = alone(at("17:30"));
    expect(lockStep(input)).toMatchObject({ action: "prompt", prompt: "cutoff" });
    expect(gate(input, "deadline", false)).toEqual({ action: "ask", question: "Go anyway, move or cancel?" });
    expect(GO_ANYWAY_QUESTION).toBe("Go anyway, move or cancel?");
  });

  it("at K2 with only the organiser in, the plan does not lock on its own: it waits for the organiser", () => {
    const input = alone(at("17:45"));
    // The engine would lock as default_pick; the API never applies that lock here.
    expect(lockStep(input)).toMatchObject({ action: "lock", reason: "default_pick" });
    expect(gate(input, "lock_confirm", true)).toEqual({ action: "wait" });
    // Long after K2 it still waits.
    expect(gate(alone(at("19:30")), "lock_confirm", true)).toEqual({ action: "wait" });
  });

  it("a K1 question that never went out is asked once at the next look, then it waits", () => {
    expect(gate(alone(at("17:45")), "lock_confirm", false)).toEqual({ action: "ask", question: "Go anyway, move or cancel?" });
    expect(gate(alone(at("17:50")), "lock_confirm", true)).toEqual({ action: "wait" });
  });

  it("the gate stays out of the way: before K1, with 2 in, or with a head count the organiser typed", () => {
    expect(gate(alone(at("17:00")), "deadline", false)).toBeUndefined();
    const two = { ...alone(at("17:45")), people: crew("five-friends", { out: ["sc-sam", "sc-akinyi", "sc-musa"] }) };
    expect(headCount(two.plan, two.people)).toBe(2);
    expect(gate(two, "lock_confirm", false)).toBeUndefined();
    // Row 16: people who answer in WhatsApp are counted by hand, so the organiser alone is not "too few".
    const typed = alone(at("17:45"));
    const withHead = { ...typed, plan: { ...typed.plan, headCountOverride: 4 } };
    expect(gate(withHead, "lock_confirm", false)).toBeUndefined();
    // Shape D has no cutoff, so nothing here applies.
    expect(tooFewGate({ headCount: 1, now: at("17:45"), cutoff: undefined, trigger: "deadline", asked: false })).toBeUndefined();
  });

  it("go anyway: the organiser's 'Just pick' after K2 locks as their own pick, not as the engine's default_pick", () => {
    expect(justPick(alone(at("17:50")), "sc-wanjiru", A)).toMatchObject({ ok: true, placeId: A, lockReason: "organiser_pick" });
  });

  it("walk: go anyway, move, or cancel are all legal from open at K1", () => {
    const go = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K1", at("17:30")).fire("K1").go("T2").go("T11");
    expect(go.end().state).toBe("happened");
    const move = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K1", at("17:30")).fire("K1").go("T13").go("T12");
    expect(move.end().state).toBe("cancelled");
    const cancel = new PlanWalk("pick_place", at("16:00")).go("T1").arm("K1", at("17:30")).fire("K1").go("T12");
    expect(cancel.end().state).toBe("cancelled");
  });
});
