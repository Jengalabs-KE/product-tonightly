import { describe, expect, it } from "vitest";
import {
  canAct,
  checkSetup,
  confirmLeader,
  cutoffOf,
  decidedInChat,
  decidePlan,
  decideSlot,
  justPick,
  lockAtOf,
  lockStep,
  rsvpByOf,
  stateAtShare,
} from "../../src/v2/index.js";
import { at, opt, person, pick, plan, vote } from "./helpers.js";

const people = [person("org", { name: "Wanjiku" }), person("amani"), person("brian"), person("chebet")];

describe("Shapes and set-up", () => {
  it("A, B and C are open at share; D is locked from the start", () => {
    expect(stateAtShare("pick_place").state).toBe("open");
    expect(stateAtShare("pick_time").state).toBe("open");
    expect(stateAtShare("pick_both").state).toBe("open");
    expect(stateAtShare("rsvp")).toEqual({ state: "locked", lockReason: "organiser_pick" });
  });

  it("B and C are under More options only; slots at most 3; Simple mode 2 or 3 options; open vote up to 6", () => {
    const slots = [1, 2, 3, 4].map((i) => ({ id: `s${i}`, start: at(18 + i) }));
    expect(checkSetup({ mode: "simple", shape: "pick_time" }, [opt("a")], slots.slice(0, 2))).toContain("shape_needs_more_options");
    expect(checkSetup({ mode: "open", shape: "pick_both" }, [opt("a"), opt("b")], slots)).toContain("too_many_slots");
    expect(checkSetup({ mode: "simple", shape: "pick_place" }, [opt("a")])).toContain("too_few_options");
    expect(checkSetup({ mode: "simple", shape: "pick_place" }, [opt("a"), opt("b"), opt("c"), opt("d")])).toContain("too_many_options");
    expect(checkSetup({ mode: "simple", shape: "pick_place" }, [opt("a"), opt("b"), opt("c")])).toEqual([]);
    expect(checkSetup({ mode: "open", shape: "pick_place" }, "abcdefg".split("").map((c) => opt(c)))).toContain("too_many_options");
    expect(checkSetup({ mode: "open", shape: "pick_place" }, [opt("a")], slots.slice(0, 1))).toContain("slots_not_on_this_shape");
  });

  it("shape D refuses votes, Can't and suggestions, and has no cutoff", () => {
    const d = plan({ shape: "rsvp", state: "locked", mode: "open" });
    expect(canAct(d, people[1], { kind: "vote", placeId: "a", value: "in" })).toEqual({ ok: false, reason: "rsvp_plan" });
    expect(canAct(d, people[1], { kind: "cant", placeId: "a" })).toEqual({ ok: false, reason: "rsvp_plan" });
    expect(canAct(d, people[1], { kind: "pick", placeId: "a" })).toEqual({ ok: false, reason: "rsvp_plan" });
    expect(cutoffOf(d)).toBeUndefined();
    expect(rsvpByOf(d)).toBe(at(15));
    expect(lockStep({ plan: d, people, options: [opt("a")], votes: [], now: at(19) })).toEqual({ action: "none" });
  });

  it("slots: most people in wins; a tie goes to the earlier slot", () => {
    const slots = [{ id: "late", start: at(21) }, { id: "early", start: at(19) }, { id: "mid", start: at(20) }];
    const most = decideSlot(slots, [{ personId: "amani", slotId: "late" }, { personId: "brian", slotId: "late" }, { personId: "chebet", slotId: "early" }], people, 180);
    expect(most.slotId).toBe("late");
    expect(most.why.code).toBe("slot_most_in");
    expect(most.why.line).toBe("The 21:00 slot won. 2 of 4 said it works.");
    const tie = decideSlot(slots, [{ personId: "amani", slotId: "late" }, { personId: "brian", slotId: "mid" }], people, 180);
    expect(tie.slotId).toBe("mid");
    expect(tie.why.code).toBe("slot_tie_earlier");
  });

  it("shape B decides the slot with the place fixed; shape C decides both", () => {
    const slots = [{ id: "s1", start: at(19) }, { id: "s2", start: at(20) }];
    const answers = [{ personId: "amani", slotId: "s2" }];
    const b = decidePlan({ plan: plan({ mode: "open", shape: "pick_time" }), people, options: [opt("a")], votes: [], slots, slotAnswers: answers, now: at(14) });
    expect(b.place.placeId).toBe("a");
    expect(b.slot?.slotId).toBe("s2");
    const c = decidePlan({ plan: plan({ mode: "open", shape: "pick_both" }), people, options: [opt("a"), opt("b")], votes: [vote("amani", "b")], slots, slotAnswers: answers, now: at(14) });
    expect(c.place.placeId).toBe("b");
    expect(c.slot?.slotId).toBe("s2");
  });
});

describe("Cutoff and lock: prompts, never an automatic everyone-voted lock", () => {
  const options = [opt("a"), opt("b")];
  const p = plan({ mode: "open" });

  it("everyone voted raises a prompt and never locks by itself", () => {
    const votes = people.flatMap((x) => [vote(x.id, "a"), vote(x.id, "b", "maybe")]);
    const s = lockStep({ plan: p, people, options, votes, now: at(13, 30) });
    expect(s.action).toBe("prompt");
    // Still never a lock before K2, however long it waits before the cutoff.
    const before = lockStep({ plan: p, people, options, votes, now: at(14, 59) });
    expect(before.action).toBe("prompt");
  });

  it("K5 raises the early-agreement prompt", () => {
    const four = [...people, person("dalia"), person("eli")];
    const votes = [vote("amani", "a"), vote("brian", "a")];
    expect(lockStep({ plan: p, people: four, options, votes, now: at(13, 30) })).toEqual({ action: "none" });
    expect(lockStep({ plan: p, people: four, options, votes, now: at(15, 6) })).toMatchObject({ action: "prompt" });
    expect(lockStep({ plan: p, people: four, options, votes, now: at(14, 0) }).action).toBe("none");
    expect(lockStep({ plan: { ...p, sharedAt: at(11) }, people: four, options, votes, now: at(14, 0) })).toEqual({
      action: "prompt",
      prompt: "early_agree",
      placeId: "a",
    });
  });

  it("K1 prompts the organiser; K2 locks on the leader with reason deadline", () => {
    const votes = [vote("amani", "b")];
    expect(lockStep({ plan: p, people, options, votes, now: at(15) })).toEqual({ action: "prompt", prompt: "cutoff", placeId: "b" });
    expect(lockStep({ plan: p, people, options, votes, now: at(15, 15) })).toEqual({ action: "lock", reason: "deadline", placeId: "b" });
  });

  it("the vote closes, and the plan locks, before the table time", () => {
    const votes = [vote("amani", "b")];
    // Closing 15 minutes before leaves no room for K2 and 5 minutes' notice: it locks as the vote closes.
    const late = { ...p, cutoffOverride: at(19, 45) };
    expect(lockStep({ plan: late, people, options, votes, now: at(19, 44) }).action).not.toBe("lock");
    expect(lockStep({ plan: late, people, options, votes, now: at(19, 45) })).toEqual({ action: "lock", reason: "deadline", placeId: "b" });
    // Closing 20 minutes before still gives the organiser 15 minutes.
    const fine = { ...p, cutoffOverride: at(19, 40) };
    expect(lockStep({ plan: fine, people, options, votes, now: at(19, 40) }).action).toBe("prompt");
    expect(lockAtOf(fine)).toBe(at(19, 55));
    // No closing time chosen, made 15 and 4 minutes before the table.
    expect(cutoffOf({ ...p, createdAt: at(19, 45) })).toBe(at(19, 55));
    expect(cutoffOf({ ...p, createdAt: at(19, 56) })).toBe(at(19, 58));
    expect(lockAtOf({ ...p, createdAt: at(19, 45) })).toBe(at(19, 55));
  });

  it("a hold keeps the cutoff at least 20 minutes before K7 (K8)", () => {
    expect(cutoffOf({ ...p, cutoffOverride: at(17) }, at(15, 20))).toBe(at(15));
  });

  it("the organiser can lock with one voter (Just pick), and with no voters", () => {
    const one = justPick({ plan: p, people, options, votes: [vote("amani", "a")], now: at(13, 10) }, "org", "a");
    expect(one).toMatchObject({ ok: true, lockReason: "organiser_pick" });
    if (one.ok) expect(one.why.line).toBe("Wanjiku picked this. It was also leading, 1 In.");
    const none = justPick({ plan: p, people, options, votes: [], now: at(13, 10) }, "org", "b");
    expect(none).toMatchObject({ ok: true, why: { line: "Wanjiku picked this." } });
  });

  it("Just pick against the vote asks first and shows the vote; never a limit-breaking place; not a member", () => {
    const votes = [vote("amani", "a"), vote("brian", "a"), vote("chebet", "a"), vote("org", "b"), vote("brian", "b")];
    const r = justPick({ plan: p, people, options, votes, now: at(14) }, "org", "b");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.askFirst).toBe("The group is leaning to Place A (3 In). Pick Place B anyway?");
      expect(r.why.line).toBe("Wanjiku picked this. The vote had Place A ahead, 3 to 2.");
    }
    const bad = justPick({ plan: p, people, options: [opt("a", 0.5, { breaksLimit: true }), opt("b")], votes, now: at(14) }, "org", "a");
    expect(bad).toEqual({ ok: false, reason: "breaks_limit" });
    expect(justPick({ plan: p, people, options, votes, now: at(14) }, "amani", "a")).toEqual({ ok: false, reason: "not_allowed" });
    expect(justPick({ plan: { ...p, coOrganiserId: "amani" }, people, options, votes, now: at(14) }, "amani", "a").ok).toBe(true);
  });

  it("decided in the chat; confirming a no-vote leader adds the organiser's name", () => {
    expect(decidedInChat("a")).toMatchObject({ lockReason: "outside", why: { code: "outside", line: "Decided in the group chat." } });
    const d = decidePlan({ plan: p, people, options: [opt("a", 0.9), opt("b")], votes: [], now: at(15) }).place;
    expect(confirmLeader(d, "Wanjiku", "deadline")?.why.line).toBe(
      "Nobody voted, so this is Plansy's best fit for the group. Wanjiku confirmed it.",
    );
  });

  it("Simple mode: everyone picked and in equals the head count is a prompt, not a lock", () => {
    const s = plan();
    const votes = people.map((x) => pick(x.id, "a"));
    expect(lockStep({ plan: s, people, options: [opt("a"), opt("b")], votes, now: at(13, 10) })).toMatchObject({ action: "prompt" });
    expect(lockStep({ plan: { ...s, headCountOverride: 6 }, people, options: [opt("a"), opt("b")], votes, now: at(13, 10) }).action).toBe("prompt"); // K5: 4 of 6 In
    expect(lockStep({ plan: { ...s, headCountOverride: 9 }, people, options: [opt("a"), opt("b")], votes, now: at(13, 10) })).toEqual({ action: "none" });
  });
});
