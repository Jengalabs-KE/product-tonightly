import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { CONCIERGE, type MemberId, type PlaceScore, type Result, type TieBreakStep } from "./types.js";
import { seededRandom } from "./util.js";

const EPS = 1e-9;

/** Highest fairness credit among the members who pitched the place. The concierge counts as -1. */
function pitcherCredit(p: PlaceScore, credits: Record<MemberId, number>): number {
  let best = -1;
  for (const by of p.pitchedBy) {
    if (by === CONCIERGE) continue;
    best = Math.max(best, credits[by] ?? 0);
  }
  return best;
}

/**
 * Break a tie between two places whose scores are within the tie margin.
 * Order: higher min u, fewer No votes, shorter longest travel, higher
 * bookability, pitched by a member with higher fairness credit, then a coin
 * flip that is seeded so the same plan gives the same answer.
 */
export function breakTie(
  a: PlaceScore,
  b: PlaceScore,
  credits: Record<MemberId, number>,
  seed: string,
): { first: PlaceScore; second: PlaceScore; step: TieBreakStep } {
  const pick = (aWins: boolean, step: TieBreakStep) =>
    aWins ? { first: a, second: b, step } : { first: b, second: a, step };

  if (Math.abs(a.parts.minU - b.parts.minU) > EPS) return pick(a.parts.minU > b.parts.minU, "min_u");
  if (a.votes.no !== b.votes.no) return pick(a.votes.no < b.votes.no, "fewer_nos");
  if (Math.abs(a.travel.longest - b.travel.longest) > EPS) {
    return pick(a.travel.longest < b.travel.longest, "shorter_longest_travel");
  }
  if (Math.abs(a.parts.bookability - b.parts.bookability) > EPS) {
    return pick(a.parts.bookability > b.parts.bookability, "bookability");
  }
  const ca = pitcherCredit(a, credits);
  const cb = pitcherCredit(b, credits);
  if (Math.abs(ca - cb) > EPS) return pick(ca > cb, "pitcher_fairness");
  const [lo, hi] = a.placeId < b.placeId ? [a, b] : [b, a];
  const r = seededRandom(`${seed}|${lo.placeId}|${hi.placeId}`)();
  return pick((r < 0.5 ? lo : hi) === a, "coin_flip");
}

/**
 * Update fairness credits after a plan locks.
 * - A member who loved the winner resets to 0.
 * - A member who voted No or Fine on the winner, or for whom the winner was in
 *   their bottom third of places, gains 0.05 (up to 0.2).
 * - Everyone else keeps their credit.
 * Credits are per crew, never global, and never shown as numbers.
 */
export function updateCredits(
  credits: Record<MemberId, number>,
  result: Result,
  config: EngineConfig = DEFAULT_CONFIG,
): Record<MemberId, number> {
  const out = { ...credits };
  const winner = result.winner;
  if (!winner) return out;
  const { step, max } = config.fairness;
  for (const ms of winner.members) {
    const id = ms.memberId;
    const f = credits[id] ?? 0;
    if (ms.vote === "love") {
      out[id] = 0;
      continue;
    }
    let lost = ms.vote === "no" || ms.vote === "fine";
    if (!lost) {
      const us = result.ranking
        .map((p) => p.members.find((m) => m.memberId === id)?.u)
        .filter((u): u is number => u !== undefined)
        .sort((x, y) => y - x);
      const n = us.length;
      const bottom = Math.floor(n / 3);
      if (bottom > 0) {
        const rank = us.findIndex((u) => Math.abs(u - ms.u) <= EPS);
        lost = rank >= n - bottom;
      }
    }
    if (lost) out[id] = Math.min(max, f + step);
  }
  return out;
}
