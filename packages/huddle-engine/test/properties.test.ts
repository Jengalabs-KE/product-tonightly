import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decide, mergeTaste, updateCredits, type Member, type Place, type Vote, type VoteValue } from "../src/index.js";
import { T0, input, member, pitch, place, plan } from "./fixtures.js";

const VALUES: VoteValue[] = ["love", "yes", "fine", "no"];
const FEATURES = ["sushi", "pizza", "rooftop", "live_music", "nyama_choma"];

/** A random group: 1 to 8 members, 1 to 6 places, random votes, needs and travel. */
const scenario = fc
  .record({
    n: fc.integer({ min: 1, max: 8 }),
    k: fc.integer({ min: 1, max: 6 }),
    seed: fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 200, maxLength: 200 }),
  })
  .map(({ n, k, seed }) => {
    let i = 0;
    const next = () => seed[i++ % seed.length]!;
    const members: Member[] = Array.from({ length: n }, (_, m) =>
      member(`m${m}`, {
        taste: Object.fromEntries(FEATURES.map((f) => [f, (next() % 21) / 10 - 1])),
        diets: next() % 7 === 0 ? ["vegetarian"] : [],
        budget: next() % 3 === 0 ? { usual: 1000, cap: 1500 + (next() % 3000) } : {},
      }),
    );
    const places: Place[] = Array.from({ length: k }, (_, p) =>
      place(`p${p}`, {
        tags: FEATURES.filter(() => next() % 2 === 0),
        pricePerHead: 500 + (next() % 4000),
        diets: next() % 2 === 0 ? { vegetarian: next() % 2 === 0 } : {},
        bookability: (["instant", "whatsapp_fast", "call", "walkin_queue", "unknown"] as const)[next() % 5],
        travelMinutes: Object.fromEntries(members.map((m) => [m.id, next() % 90])),
        quality: { rating: (next() % 50) / 10, count: next() % 40 },
      }),
    );
    const votes: Vote[] = [];
    for (const m of members) {
      for (const pl of places) {
        const r = next() % 5;
        if (r < 4) votes.push({ memberId: m.id, placeId: pl.id, value: VALUES[r]!, at: T0 - 4 * 3600_000 + votes.length });
      }
    }
    return { members, places, votes };
  });

const runs = { numRuns: 300 };

describe("fairness properties", () => {
  it("a place with more than a third No votes never wins (nobody's veto is ignored)", () => {
    fc.assert(
      fc.property(scenario, ({ members, places, votes }) => {
        const r = decide(input(members, places, votes));
        if (!r.winner) return;
        expect(r.winner.votes.no).toBeLessThanOrEqual(members.length / 3);
      }),
      runs,
    );
  });

  it("a place that breaks a hard limit never wins", () => {
    fc.assert(
      fc.property(scenario, ({ members, places, votes }) => {
        const r = decide(input(members, places, votes));
        if (r.winner) expect(r.winner.failures).toEqual([]);
      }),
      runs,
    );
  });

  it("the result does not depend on member order, vote order or who organises", () => {
    fc.assert(
      fc.property(scenario, fc.integer({ min: 0, max: 7 }), ({ members, places, votes }, org) => {
        const ids = members.map((m) => m.id);
        const a = decide(input(members, places, votes));
        const reversed = [...members].reverse();
        const p = plan([...ids].reverse(), { organiserId: ids[org % ids.length]! });
        // Same votes with the same times, given in reverse array order.
        const b = decide(input(reversed, places, [...votes].reverse(), { plan: p }));
        expect(b.winner?.placeId).toBe(a.winner?.placeId);
        expect(b.status).toBe(a.status);
      }),
      runs,
    );
  });

  it("raising your vote for the winner never makes it lose", () => {
    fc.assert(
      fc.property(scenario, fc.nat(), ({ members, places, votes }, pick) => {
        const r = decide(input(members, places, votes));
        if (!r.winner) return;
        const w = r.winner.placeId;
        const voter = members[pick % members.length]!.id;
        const later = { memberId: voter, placeId: w, value: "love" as const, at: T0 };
        const r2 = decide(input(members, places, [...votes, later]));
        expect(r2.winner?.placeId).toBe(w);
      }),
      runs,
    );
  });

  it("every score part is between 0 and 1 and the total is at most 1", () => {
    fc.assert(
      fc.property(scenario, ({ members, places, votes }) => {
        const r = decide(input(members, places, votes));
        for (const p of r.ranking) {
          for (const v of [p.parts.meanU, p.parts.minU, p.parts.fairnessTravel, p.parts.quality, p.parts.bookability]) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(1);
          }
          for (const m of p.members) {
            for (const v of [m.V, m.T, m.R, m.B, m.u]) {
              expect(v).toBeGreaterThanOrEqual(0);
              expect(v).toBeLessThanOrEqual(1 + 1e-9);
            }
          }
          expect(p.score).toBeLessThanOrEqual(1);
        }
      }),
      runs,
    );
  });

  it("the same input always gives the same answer (coin flips included)", () => {
    fc.assert(
      fc.property(scenario, ({ members, places, votes }) => {
        const a = decide(input(members, places, votes));
        const b = decide(input(members, places, votes));
        expect(b).toEqual(a);
      }),
      { numRuns: 100 },
    );
  });

  it("fairness credits stay between 0 and 0.2 over many plans, and a Love resets them", () => {
    fc.assert(
      fc.property(fc.array(scenario, { minLength: 2, maxLength: 8 }), (plans) => {
        let credits: Record<string, number> = {};
        for (const { members, places, votes } of plans) {
          const r = decide(input(members, places, votes, { credits }));
          credits = updateCredits(credits, r);
          for (const v of Object.values(credits)) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(0.2 + 1e-9);
          }
          for (const ms of r.winner?.members ?? []) if (ms.vote === "love") expect(credits[ms.memberId]).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });

  it("no member always loses: with fairness memory, a member who keeps losing a close call wins one", () => {
    // a and b pitched x and prefer it a little; c pitched y and loves it. Scores sit inside the tie margin.
    const members = [member("a"), member("b"), member("c")];
    const places = [place("x"), place("y")];
    const v = (m: string, p: string, value: VoteValue): Vote => ({ memberId: m, placeId: p, value, at: 1 });
    const votes = [v("a", "x", "yes"), v("b", "x", "yes"), v("c", "x", "fine"), v("a", "y", "fine"), v("b", "y", "fine"), v("c", "y", "love")];
    const pitches = [pitch("x", "a"), pitch("y", "c")];
    let credits: Record<string, number> = {};
    const winners: string[] = [];
    for (let round = 0; round < 5; round++) {
      const r = decide(input(members, places, votes, { credits, pitches, plan: plan(["a", "b", "c"], { id: `plan-${round}` }) }));
      winners.push(r.winner!.placeId);
      credits = updateCredits(credits, r);
    }
    expect(winners).toContain("y");
    expect(winners).toContain("x");
  });

  it("merged taste stays inside each feature's member range", () => {
    fc.assert(
      fc.property(
        fc.array(fc.dictionary(fc.constantFrom(...FEATURES), fc.double({ min: -1, max: 1, noNaN: true })), { minLength: 1, maxLength: 8 }),
        (tastes) => {
          const ms = tastes.map((t, i) => member(`m${i}`, { taste: t }));
          const merged = mergeTaste(ms);
          for (const [k, v] of Object.entries(merged)) {
            const vals = ms.map((m) => m.taste[k] ?? 0);
            expect(v).toBeGreaterThanOrEqual(Math.min(...vals) - 1e-9);
            expect(v).toBeLessThanOrEqual(Math.max(...vals) + 1e-9);
          }
        },
      ),
      runs,
    );
  });
});
