import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decideOpen, decidePlan, decideSimple, nextAfterDecline, quickRepick, type Cant, type Vote } from "../../src/v2/index.js";
import { at, opt, person, plan } from "./helpers.js";

const ids = ["org", "p1", "p2", "p3", "p4", "p5"];
const places = ["a", "b", "c", "d", "e", "f"];

const arbInput = fc.record({
  nPeople: fc.integer({ min: 1, max: 6 }),
  nPlaces: fc.integer({ min: 1, max: 6 }),
  blocked: fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
  fits: fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 6, maxLength: 6 }),
  votes: fc.array(
    fc.record({
      p: fc.integer({ min: 0, max: 5 }),
      x: fc.integer({ min: 0, max: 5 }),
      v: fc.constantFrom("in", "maybe", "pass", "love") as fc.Arbitrary<Vote["value"]>,
      k: fc.constantFrom("pick", "vote") as fc.Arbitrary<Vote["kind"]>,
      t: fc.integer({ min: 0, max: 1000 }),
    }),
    { maxLength: 30 },
  ),
  cants: fc.array(fc.record({ p: fc.integer({ min: 0, max: 5 }), x: fc.integer({ min: 0, max: 5 }), guest: fc.boolean() }), { maxLength: 4 }),
  atLockConfirm: fc.boolean(),
});

type Gen = typeof arbInput extends fc.Arbitrary<infer T> ? T : never;

function build(i: Gen) {
  const people = ids.slice(0, i.nPeople).map((id) => person(id));
  const options = places.slice(0, i.nPlaces).map((x, n) => opt(x, i.fits[n], { breaksLimit: i.blocked[n] }));
  const votes: Vote[] = i.votes.map((v) => ({ personId: ids[v.p]!, placeId: places[v.x]!, value: v.v, kind: v.k, at: at(12) + v.t }));
  const cants: Cant[] = i.cants.map((c, n) => ({ personId: ids[c.p]!, placeId: places[c.x]!, source: c.guest ? "guest" : "member", at: at(12) + n }));
  return { people, options, votes, cants };
}

describe("Every pick carries a non-empty why", () => {
  it("open vote, Simple mode, decline and quick re-pick, over random plans", () => {
    fc.assert(
      fc.property(arbInput, (i) => {
        const { people, options, votes, cants } = build(i);
        const open = decideOpen({ planId: "p", organiserId: "org", people, options, votes, cants, atLockConfirm: i.atLockConfirm });
        const simple = decideSimple({ planId: "p", organiserId: "org", people, options: options.slice(0, 3), votes });
        for (const d of [open, simple]) {
          expect(d.why.line.trim().length).toBeGreaterThan(0);
          expect(d.why.code).toBeTruthy();
          if (d.placeId !== undefined) {
            // A place that breaks a limit never wins.
            expect(options.find((o) => o.placeId === d.placeId)?.breaksLimit).toBeFalsy();
            expect(d.why.line).toMatch(/\S/);
          }
          if (d.placeId !== undefined) {
            const next = nextAfterDecline(d, [d.placeId]);
            expect(next.why.line.trim().length).toBeGreaterThan(0);
          }
        }
        if (open.status === "decided" && open.why.code !== "guard") {
          // More In always beats fewer among places that can win.
          const w = open.ranking.find((t) => t.placeId === open.placeId)!;
          const guardFree = open.ranking.filter((t) => !(t.voters > 0 && t.pass > t.voters / 2));
          for (const t of guardFree) expect(t.in).toBeLessThanOrEqual(w.in);
        }
        const q = quickRepick({
          plan: plan({ state: "locked", lockedAt: at(15) }),
          people,
          currentPlaceId: options[0]!.placeId,
          places: options.slice(0, 3),
          votes: votes.map((v) => ({ ...v, kind: "repick" as const })),
          startedAt: at(12),
          closeAt: at(18, 30),
          now: at(13),
        });
        expect(q.why.line.trim().length).toBeGreaterThan(0);
      }),
      { numRuns: 300, seed: 42 },
    );
  });

  it("decidePlan gives a why on every shape and mode", () => {
    const people = ids.map((id) => person(id));
    for (const shape of ["pick_place", "pick_time", "pick_both", "rsvp"] as const) {
      for (const mode of ["simple", "open"] as const) {
        const d = decidePlan({
          plan: plan({ shape, mode }),
          people,
          options: [opt("a"), opt("b")],
          votes: [],
          slots: [{ id: "s", start: at(20) }],
          now: at(14),
        });
        expect(d.place.why.line.length).toBeGreaterThan(0);
        if (d.slot) expect(d.slot.why.line.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("No timer number is hard-coded outside the K-table", () => {
  it("src/v2 files other than ktable.ts hold no time values", () => {
    const dir = join(__dirname, "../../src/v2");
    const timeLike = [
      /\b\d+\s*\*\s*60\s*\*\s*1000\b/, // 20 * 60 * 1000
      /\b60\s*\*\s*1000\b/,
      /\b\d+\s*\*\s*(MINUTE|HOUR|DAY|MIN|HR)\b/,
      /\b(MINUTE|HOUR|DAY)\b/,
      /\b\d{4,}\b/, // raw millisecond values such as 1200000
      /\b\d+\s*(ms|min|minutes|hours)\b(?![^"`]*["`])/i,
    ];
    const hits: string[] = [];
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".ts") || f === "ktable.ts") continue;
      readFileSync(join(dir, f), "utf8")
        .split("\n")
        .forEach((line, n) => {
          const code = line.replace(/\/\/.*$/, "").replace(/^\s*\*.*$/, "").replace(/\/\*.*?\*\//g, "");
          if (timeLike.some((re) => re.test(code))) hits.push(`${f}:${n + 1}: ${line.trim()}`);
        });
    }
    expect(hits).toEqual([]);
  });
});
