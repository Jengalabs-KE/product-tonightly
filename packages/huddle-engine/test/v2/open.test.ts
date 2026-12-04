import { describe, expect, it } from "vitest";
import { canAct, decideOpen, lockStep, type Cant } from "../../src/v2/index.js";
import { at, opt, person, pick, plan, vote } from "./helpers.js";

const people = ["org", "amani", "brian", "chebet", "dalia", "eli"].map((id, i) =>
  person(id, { name: i === 0 ? "Wanjiku" : id.charAt(0).toUpperCase() + id.slice(1) }),
);
const base = { planId: "p2", organiserId: "org", people };

describe("The open vote: In / Maybe / Pass and the tie rules (04 step 7)", () => {
  it("step 2: most In wins", () => {
    const d = decideOpen({
      ...base,
      options: [opt("a"), opt("b")],
      votes: [vote("amani", "a"), vote("brian", "a"), vote("chebet", "a"), vote("dalia", "a"), vote("eli", "b")],
    });
    expect(d.placeId).toBe("a");
    expect(d.why.code).toBe("most_in");
    expect(d.why.line).toBe("Place A won. 4 of 6 said In, nobody passed.");
  });

  it("step 3: a tie on In goes to fewest Pass", () => {
    const d = decideOpen({
      ...base,
      options: [opt("a", 0.9), opt("b", 0.1)],
      votes: [vote("amani", "a"), vote("brian", "b"), vote("chebet", "a", "pass")],
    });
    expect(d.placeId).toBe("b");
    expect(d.why.code).toBe("fewest_pass");
    expect(d.why.line).toBe("1 In each. Place B won because fewer people passed.");
  });

  it("step 4: then most Maybe (a Maybe is not an In and not a Pass)", () => {
    const d = decideOpen({
      ...base,
      options: [opt("a", 0.9), opt("b", 0.1)],
      votes: [vote("amani", "a"), vote("brian", "b"), vote("chebet", "b", "maybe"), vote("dalia", "b", "maybe")],
    });
    expect(d.placeId).toBe("b");
    expect(d.why.code).toBe("most_maybe");
    expect(d.why.line).toBe("1 In each, nobody passed. Place B won with more Maybes.");
  });

  it("Maybe never outweighs an In", () => {
    const d = decideOpen({
      ...base,
      options: [opt("a"), opt("b")],
      votes: [vote("amani", "a"), ...["brian", "chebet", "dalia", "eli"].map((id) => vote(id, "b", "maybe"))],
    });
    expect(d.placeId).toBe("a");
  });

  it("step 5: then the shorter trip for whoever travels furthest (2 or more start areas known)", () => {
    const known = people.map((p) => (p.id === "amani" || p.id === "brian" ? { ...p, hasStartArea: true } : p));
    const options = [
      opt("a", 0.9, { travelMinutes: { amani: 10, brian: 50 } }),
      opt("b", 0.1, { travelMinutes: { amani: 30, brian: 35 } }),
    ];
    const votes = [vote("amani", "a"), vote("brian", "b")];
    const d = decideOpen({ ...base, people: known, options, votes });
    expect(d.placeId).toBe("b");
    expect(d.why.code).toBe("shorter_trip");
    expect(d.why.line).toBe("A tie. Place B is the shorter trip for whoever travels furthest.");

    // Fewer than 2 known: the step is skipped and the fit score decides.
    const one = people.map((p) => (p.id === "amani" ? { ...p, hasStartArea: true } : p));
    const d2 = decideOpen({ ...base, people: one, options, votes });
    expect(d2.placeId).toBe("a");
    expect(d2.why.code).toBe("fit_score");
  });

  it("step 6: then the higher fit score", () => {
    const d = decideOpen({ ...base, options: [opt("a", 0.4), opt("b", 0.6)], votes: [vote("amani", "a"), vote("brian", "b")] });
    expect(d.placeId).toBe("b");
    expect(d.why.code).toBe("fit_score");
    expect(d.why.line).toBe("A tie. Place B fits the group's taste a little better and is easier to book.");
  });

  it("step 7: a full tie asks the organiser before K2, and is a seeded coin flip at K2", () => {
    const input = { ...base, options: [opt("a"), opt("b")], votes: [vote("amani", "a"), vote("brian", "b")] };
    const ask = decideOpen(input);
    expect(ask.status).toBe("needs_organiser");
    expect(ask.why.code).toBe("organiser_tiebreak");
    expect(ask.why.line).toBe("A full tie between Place A and Place B. Wanjiku picks.");
    const flip1 = decideOpen({ ...input, atLockConfirm: true });
    const flip2 = decideOpen({ ...input, votes: [...input.votes].reverse(), atLockConfirm: true });
    expect(flip1.status).toBe("decided");
    expect(flip1.why.code).toBe("coin_flip");
    expect(flip1.placeId).toBe(flip2.placeId);
  });

  it("the guard: more than half of those who voted on a place passed, while another is still in", () => {
    const d = decideOpen({
      ...base,
      options: [opt("nyama", 0.9, { name: "Nyama Place" }), opt("mama", 0.1, { name: "Mama Place" })],
      votes: [
        vote("amani", "nyama"),
        vote("brian", "nyama"),
        vote("chebet", "nyama", "pass"),
        vote("dalia", "nyama", "pass"),
        vote("eli", "nyama", "pass"),
        vote("amani", "mama"),
      ],
    });
    expect(d.placeId).toBe("mama");
    expect(d.why.code).toBe("guard");
    expect(d.why.line).toBe("Nyama Place had the most In, but more than half of those who voted on it passed. Mama Place won.");
    expect(d.why.guarded?.placeId).toBe("nyama");
  });

  it("the guard counts Maybe as not a pass, and lifts when no other place is in", () => {
    const maybe = decideOpen({
      ...base,
      options: [opt("a"), opt("b")],
      votes: [vote("amani", "a"), vote("brian", "a"), vote("chebet", "a", "pass"), vote("dalia", "a", "maybe"), vote("eli", "b")],
    });
    expect(maybe.placeId).toBe("a"); // 1 Pass of 4 voters: not guarded
    const alone = decideOpen({
      ...base,
      options: [opt("a"), opt("b")],
      votes: [vote("amani", "a", "pass"), vote("brian", "a", "pass"), vote("chebet", "a"), vote("amani", "b", "pass"), vote("brian", "b", "pass")],
    });
    expect(alone.placeId).toBe("a"); // both guarded: the guard does not apply
  });

  it("silence changes no count; a stored Love counts as In; latest vote wins", () => {
    const d = decideOpen({
      ...base,
      options: [opt("a"), opt("b")],
      votes: [vote("amani", "a", "love"), vote("brian", "b", "pass", "vote", at(12)), vote("brian", "b", "in", "vote", at(12, 30))],
    });
    const a = d.ranking.find((t) => t.placeId === "a")!;
    const b = d.ranking.find((t) => t.placeId === "b")!;
    expect(a).toMatchObject({ in: 1, maybe: 0, pass: 0, voters: 1 });
    expect(b).toMatchObject({ in: 1, maybe: 0, pass: 0, voters: 1 });
  });

  it("more In always beats fewer, whatever the fit score", () => {
    const d = decideOpen({ ...base, options: [opt("a", 0.0), opt("b", 1.0)], votes: [vote("amani", "a"), vote("brian", "a"), vote("chebet", "b")] });
    expect(d.placeId).toBe("a");
  });

  it("no votes: the fit score chooses and the organiser is asked", () => {
    const d = decideOpen({ ...base, options: [opt("a", 0.3), opt("b", 0.8)], votes: [] });
    expect(d.status).toBe("needs_organiser");
    expect(d.placeId).toBe("b");
    expect(d.why.code).toBe("no_votes");
  });

  it("votes from people who are out are not counted", () => {
    const out = people.map((p) => (p.id === "brian" || p.id === "chebet" ? { ...p, in: false } : p));
    const d = decideOpen({ ...base, people: out, options: [opt("a"), opt("b")], votes: [vote("amani", "a"), vote("brian", "b"), vote("chebet", "b")] });
    expect(d.placeId).toBe("a");
  });
});

describe("Can't (04 step 5)", () => {
  const cant = (personId: string, placeId: string, source: Cant["source"] = "member", t = at(12)): Cant => ({ personId, placeId, source, at: t });
  const options = [opt("a", 0.9), opt("b", 0.5), opt("c", 0.1)];

  it("a member's Can't removes the place; a guest's does not", () => {
    const people2 = [...people, person("gus", { kind: "light_guest" })];
    const d = decideOpen({ ...base, people: people2, options, votes: [vote("amani", "a"), vote("brian", "a")], cants: [cant("chebet", "a")] });
    expect(d.placeId).not.toBe("a");
    expect(d.removed).toContainEqual({ placeId: "a", reason: "cant" });
    const g = decideOpen({ ...base, people: people2, options, votes: [vote("amani", "a")], cants: [cant("gus", "a", "guest")] });
    expect(g.placeId).toBe("a");
    expect(g.ranking[0]?.guestCants).toBe(1);
  });

  it("the floor of 2 holds: past it a Can't becomes a note to the organiser", () => {
    const d = decideOpen({
      ...base,
      options,
      votes: [vote("amani", "c")],
      cants: [cant("brian", "a", "member", at(11)), cant("chebet", "b", "member", at(11, 30))],
    });
    expect(d.removed.map((r) => r.placeId)).toEqual(["a"]);
    expect(d.ranking.map((t) => t.placeId).sort()).toEqual(["b", "c"]);
    expect(d.organiserNotes).toHaveLength(1);
  });

  it("a later member Can't never puts back a place already removed, even if a guest flagged it first", () => {
    const people2 = [...people, person("gus", { kind: "light_guest" })];
    const d = decideOpen({
      ...base,
      people: people2,
      options,
      votes: [vote("amani", "c")],
      cants: [
        cant("gus", "c", "guest", at(11)),
        cant("brian", "a", "member", at(12)),
        cant("chebet", "b", "member", at(12, 30)),
        cant("amani", "c", "member", at(13)),
      ],
      overrides: { a: "keep" },
    });
    expect(d.removed).toEqual([{ placeId: "b", reason: "cant" }]);
    expect(d.ranking.map((t) => t.placeId).sort()).toEqual(["a", "c"]);
    expect(d.organiserNotes).toHaveLength(1);
  });

  it("the organiser's Remove goes in the queue at its own time, not at an older guest flag's", () => {
    const people2 = [...people, person("gus", { kind: "light_guest" }), person("hana", { kind: "light_guest" })];
    const d = decideOpen({
      ...base,
      people: people2,
      options,
      votes: [vote("amani", "b")],
      cants: [
        cant("gus", "c", "guest", at(11)),
        cant("brian", "a", "member", at(12)),
        // The organiser's Remove at 13:00 on the place the guests flagged from 11:00.
        { ...cant("hana", "c", "guest", at(11, 30)), removedAt: at(13) },
      ],
      overrides: { c: "remove" },
    });
    expect(d.removed).toEqual([{ placeId: "a", reason: "cant" }]);
    expect(d.ranking.map((t) => t.placeId).sort()).toEqual(["b", "c"]);
    expect(d.organiserNotes).toHaveLength(1);
  });

  it("the organiser may keep a place despite a Can't, and the line says so", () => {
    const d = decideOpen({
      ...base,
      options,
      votes: [vote("amani", "a"), vote("brian", "a")],
      cants: [cant("chebet", "a")],
      overrides: { a: "keep" },
    });
    expect(d.placeId).toBe("a");
    expect(d.why.cantsOverridden).toBe(1);
    expect(d.why.line).toContain("Wanjiku kept this place although 1 person said they can't.");
  });

  it("Keep on a guest's Can't alone shows the line on the decided card; no Keep, no line", () => {
    const people2 = [...people, person("gus", { kind: "light_guest" })];
    const input = { ...base, people: people2, options, votes: [vote("amani", "a"), vote("brian", "a")], cants: [cant("gus", "a", "guest")] };
    const kept = decideOpen({ ...input, overrides: { a: "keep" } });
    expect(kept.placeId).toBe("a");
    expect(kept.why.cantsOverridden).toBe(1);
    expect(kept.why.line).toContain("Wanjiku kept this place although 1 person said they can't.");
    expect(kept.removed).toEqual([]);
    const plain = decideOpen(input);
    expect(plain.placeId).toBe("a");
    expect(plain.why.cantsOverridden).toBeUndefined();
    expect(plain.why.line).not.toContain("kept this place");
    const removed = decideOpen({ ...input, overrides: { a: "remove" } });
    expect(removed.removed).toContainEqual({ placeId: "a", reason: "cant" });
  });

  it("a profile limit cannot be overridden", () => {
    const d = decideOpen({
      ...base,
      options: [opt("a", 0.9, { breaksLimit: true }), opt("b"), opt("c")],
      votes: [vote("amani", "a"), vote("brian", "a"), vote("chebet", "a")],
      overrides: { a: "keep" },
    });
    expect(d.placeId).not.toBe("a");
    expect(d.removed).toContainEqual({ placeId: "a", reason: "limit" });
  });

  it("one Can't per person per plan", () => {
    const p = plan({ mode: "open" });
    const amani = people[1];
    expect(canAct(p, amani, { kind: "cant", placeId: "a" }, { cants: [] })).toEqual({ ok: true });
    expect(canAct(p, amani, { kind: "cant", placeId: "b" }, { cants: [cant("amani", "a")] })).toEqual({ ok: false, reason: "cant_used" });
  });

  it("the open vote offers In, Maybe and Pass, never Love", () => {
    const p = plan({ mode: "open" });
    for (const value of ["in", "maybe", "pass"] as const) {
      expect(canAct(p, people[1], { kind: "vote", placeId: "a", value })).toEqual({ ok: true });
    }
    expect(canAct(p, people[1], { kind: "vote", placeId: "a", value: "love" })).toEqual({ ok: false, reason: "love_not_offered" });
  });
});

describe("Picks carry into the open vote (04 step 5) and everyone-passes (04 step 10)", () => {
  const opts = [opt("b"), opt("c")];
  const picks = [pick("amani", "b"), pick("brian", "b"), pick("chebet", "b")];
  const tallyOf = (d: ReturnType<typeof decideOpen>, id: string) => d.ranking.find((t) => t.placeId === id)!;

  it("3 pick B, 2 vote In on C: B leads 3 to 2", () => {
    const d = decideOpen({ ...base, options: opts, votes: [...picks, vote("dalia", "c"), vote("eli", "c")] });
    expect(d.placeId).toBe("b");
    expect(tallyOf(d, "b").in).toBe(3);
    expect(tallyOf(d, "c").in).toBe(2);
  });

  it("a B picker who votes In on C keeps one In on each; B stays at 3", () => {
    const d = decideOpen({ ...base, options: opts, votes: [...picks, vote("amani", "c"), vote("dalia", "c")] });
    expect(tallyOf(d, "b").in).toBe(3);
    expect(tallyOf(d, "c").in).toBe(2);
  });

  it("a B picker who votes Pass on B replaces the pick: B drops to 2, no double count", () => {
    const d = decideOpen({ ...base, options: opts, votes: [...picks, vote("amani", "b", "pass")] });
    expect(tallyOf(d, "b").in).toBe(2);
    expect(tallyOf(d, "b").pass).toBe(1);
    const d2 = decideOpen({ ...base, options: opts, votes: [...picks, vote("amani", "b", "in")] });
    expect(tallyOf(d2, "b").in).toBe(3);
  });

  it("the organiser's own pick counts as their In", () => {
    const d = decideOpen({ ...base, options: opts, votes: [pick("org", "b")] });
    expect(tallyOf(d, "b").in).toBe(1);
    expect(d.placeId).toBe("b");
  });

  it("everyone passes on everything: no winner, and the lock does not fire on its own", () => {
    const votes = ["org", "amani", "brian"].flatMap((p) => [vote(p, "b", "pass"), vote(p, "c", "pass")]);
    const d = decideOpen({ ...base, options: opts, votes, atLockConfirm: true });
    expect(d.status).toBe("nothing_passes");
    expect(d.placeId).toBeUndefined();
    expect(d.why.code).toBe("everyone_passed");
    expect(d.why.line).toMatch(/Everyone passed/);
    const p = plan({ mode: "open", tableTime: at(20) });
    const step = lockStep({ plan: p, people, options: opts, votes, now: at(19) }, d);
    expect(step.action).not.toBe("lock");
  });
});
