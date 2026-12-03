import { describe, expect, it } from "vitest";
import { canAct, conciergePickWhy, decidePlan, decideSimple, lockStep, stateAtShare } from "../../src/v2/index.js";
import { at, opt, person, pick, plan, vote } from "./helpers.js";

const people = [person("org", { name: "Wanjiku" }), person("amani"), person("brian"), person("chebet"), person("dalia")];
const options = [opt("a", 0.6), opt("b", 0.7), opt("c", 0.5)];
const base = { planId: "p1", organiserId: "org", people, options };

describe("Simple mode: three options, one tap", () => {
  it("one tap is the RSVP and the pick; the option with most picks wins", () => {
    const d = decideSimple({ ...base, votes: [pick("amani", "b"), pick("brian", "b"), pick("chebet", "a")] });
    expect(d.status).toBe("decided");
    expect(d.placeId).toBe("b");
    expect(d.why.code).toBe("most_picks");
    expect(d.why.line).toBe("Place B won. 2 of 5 picked it.");
  });

  it("a person's latest pick is their one pick", () => {
    const d = decideSimple({ ...base, votes: [pick("amani", "a", at(12)), pick("amani", "c", at(12, 5)), pick("brian", "c")] });
    expect(d.placeId).toBe("c");
    expect(d.ranking.find((t) => t.placeId === "a")?.picks).toBe(0);
  });

  it("a tie goes to the organiser's pick", () => {
    const d = decideSimple({ ...base, votes: [pick("org", "a"), pick("amani", "b"), pick("brian", "a"), pick("chebet", "b")] });
    expect(d.placeId).toBe("a");
    expect(d.why.code).toBe("tie_organiser_pick");
    expect(d.why.line).toBe("A tie, 2 each. Wanjiku's pick, Place A, stands.");
  });

  it("a tie without the organiser's pick goes to the better fit score", () => {
    const d = decideSimple({ ...base, votes: [pick("amani", "a"), pick("brian", "b")] });
    expect(d.placeId).toBe("b");
    expect(d.why.code).toBe("tie_fit");
  });

  it("fallback when nobody picks: the first option stands and the organiser is asked", () => {
    const d = decideSimple({ ...base, votes: [] });
    expect(d.status).toBe("needs_organiser");
    expect(d.placeId).toBe("a");
    expect(d.why.code).toBe("no_picks_default");
    expect(d.why.line).toContain("Wanjiku is asked to confirm");
  });

  it("fallback locks at K2 on the first option, reason default_pick, when nobody but the organiser replied", () => {
    const p = plan();
    const input = { plan: p, people, options, votes: [], now: at(15, 15) };
    expect(lockStep(input)).toEqual({ action: "lock", reason: "default_pick", placeId: "a" });
    const withOrg = { ...input, votes: [pick("org", "c")] };
    expect(lockStep(withOrg)).toEqual({ action: "lock", reason: "default_pick", placeId: "c" });
    const withFriend = { ...input, votes: [pick("amani", "b")] };
    expect(lockStep(withFriend)).toEqual({ action: "lock", reason: "deadline", placeId: "b" });
  });

  it("options that break a profile limit can never win; if all do, nothing passes (Tilly offers 2 new)", () => {
    const blocked = [opt("a", 0.9, { breaksLimit: true }), opt("b", 0.1)];
    const d = decideSimple({ ...base, options: blocked, votes: [pick("amani", "a"), pick("brian", "a")] });
    expect(d.placeId).toBe("b");
    const none = decideSimple({ ...base, options: blocked.map((o) => ({ ...o, breaksLimit: true })), votes: [] });
    expect(none.status).toBe("nothing_passes");
    expect(none.why.line.length).toBeGreaterThan(0);
  });

  it("Maybe, Pass and open-vote votes are not picks and change nothing", () => {
    const d = decideSimple({ ...base, votes: [vote("amani", "c", "pass", "pick"), vote("brian", "c", "in", "vote"), pick("chebet", "b")] });
    expect(d.placeId).toBe("b");
    expect(d.ranking.find((t) => t.placeId === "c")?.picks).toBe(0);
  });

  it("no Pass, Can't or suggestion is accepted in Simple mode", () => {
    const p = plan();
    const amani = people[1];
    expect(canAct(p, amani, { kind: "pick", placeId: "a" })).toEqual({ ok: true });
    expect(canAct(p, amani, { kind: "vote", placeId: "a", value: "pass" })).toEqual({ ok: false, reason: "simple_mode" });
    expect(canAct(p, amani, { kind: "vote", placeId: "a", value: "maybe" })).toEqual({ ok: false, reason: "simple_mode" });
    expect(canAct(p, amani, { kind: "cant", placeId: "a" })).toEqual({ ok: false, reason: "simple_mode" });
    expect(canAct(p, amani, { kind: "suggest" })).toEqual({ ok: false, reason: "suggest_off" });
    expect(canAct({ ...p, suggestAnotherOn: true }, amani, { kind: "suggest" })).toEqual({ ok: true });
  });

  it("a named guest counts for the head count only and cannot pick", () => {
    const guest = person("kim", { kind: "named_guest" });
    expect(canAct(plan(), guest, { kind: "pick", placeId: "a" })).toEqual({ ok: false, reason: "named_guest" });
    const d = decideSimple({ ...base, people: [...people, guest], votes: [pick("kim", "c"), pick("amani", "a")] });
    expect(d.placeId).toBe("a");
  });

  it('"Let Tilly pick" makes a locked RSVP plan with the concierge line', () => {
    expect(stateAtShare("rsvp").state).toBe("locked");
    const why = conciergePickWhy(opt("a"), "Wanjiku");
    expect(why.line).toBe("Plansy's pick, confirmed by Wanjiku.");
    const d = decidePlan({ plan: plan({ shape: "rsvp", state: "locked", lockReason: "concierge_pick" }), people, options: [opt("a")], votes: [], now: at(14) });
    expect(d.place.why.line).toBe("Plansy's pick, confirmed by Wanjiku.");
  });
});
