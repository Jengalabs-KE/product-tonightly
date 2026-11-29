import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { decide, type DecideInput } from "./decide.js";
import { CONCIERGE, type EpochMs, type PlaceId, type PlaceScore, type Result, type Pitch } from "./types.js";
import { activeWindow } from "./time.js";

export interface ReplanInput {
  /** The input that produced the original decision. */
  decision: DecideInput;
  result: Result;
  /** The place that declined or did not reply. */
  fullPlaceId: PlaceId;
  /** Other times the venue offered, if any. */
  venueOfferedTimes?: EpochMs[];
  /** Up to 3 similar places with space, found by the concierge. */
  similarPlaces?: DecideInput["places"];
}

export type ReplanOption =
  /** 1. Another time at the same place, inside the agreed window. */
  | { kind: "other_time"; placeId: PlaceId; times: EpochMs[] }
  /** 2. The runner-up: scored at least 85% of the winner and likely to book. */
  | { kind: "runner_up"; place: PlaceScore }
  /** 3. Up to 3 similar places for a 10-minute Yes/No re-vote. */
  | { kind: "quick_revote"; options: PlaceScore[]; minutes: number }
  /** 4. Nothing bookable: walk-in places with queue estimates, or a waitlist. */
  | { kind: "walk_in"; options: PlaceScore[] };

/**
 * When the winner is full, find what to offer next, in the order the spec sets:
 * another time at the same place, the runner-up, a quick re-vote on similar
 * places, then walk-in options.
 */
export function replan(input: ReplanInput): ReplanOption {
  const config: EngineConfig = input.decision.config ?? DEFAULT_CONFIG;
  const window = activeWindow(input.decision.plan);

  const times = (input.venueOfferedTimes ?? []).filter((t) => t >= window.start && t < window.end).sort((a, b) => a - b);
  if (times.length > 0) return { kind: "other_time", placeId: input.fullPlaceId, times };

  const winnerScore = input.result.winner?.score ?? 0;
  const runnerUp = input.result.ranking.find(
    (p) =>
      p.canWin &&
      p.placeId !== input.fullPlaceId &&
      p.score >= config.replan.runnerUpShare * winnerScore &&
      p.parts.bookability >= config.replan.minBookability,
  );
  if (runnerUp) return { kind: "runner_up", place: runnerUp };

  const similar = (input.similarPlaces ?? []).filter((p) => p.id !== input.fullPlaceId);
  if (similar.length > 0) {
    const options = scoreForSameGroup(input.decision, similar)
      .filter((p) => p.canWin)
      .slice(0, config.replan.maxOptions);
    if (options.length > 0) return { kind: "quick_revote", options, minutes: config.replan.quickRevoteMinutes };
  }

  const known = [...input.result.ranking, ...scoreForSameGroup(input.decision, similar)];
  const seen = new Set<PlaceId>();
  const walkIns = known.filter((p) => {
    if (seen.has(p.placeId) || p.placeId === input.fullPlaceId) return false;
    seen.add(p.placeId);
    return p.eligible && !p.vetoed && p.parts.bookability === config.bookabilityValues.walkin_queue;
  });
  return { kind: "walk_in", options: walkIns.slice(0, config.replan.maxOptions) };
}

/**
 * Score new places for the same group: same members, needs, window and
 * credits, with no votes yet (taste and reach do the work).
 */
export function scoreForSameGroup(decision: DecideInput, places: DecideInput["places"]): PlaceScore[] {
  if (places.length === 0) return [];
  const pitches: Pitch[] = places.map((p, i) => ({
    id: `replan-${p.id}`,
    placeId: p.id,
    by: CONCIERGE,
    source: "concierge",
    at: decision.now + i,
  }));
  const plan = { ...decision.plan, conciergePicks: true };
  const r = decide({ ...decision, plan, places, pitches, votes: [] });
  return r.ranking;
}

/**
 * Resolve the 10-minute quick re-vote (Yes or No only). Most Yes wins, then
 * fewest No, then the original score. With no answers at all, the top option
 * is chosen and the organiser must tap to book.
 */
export function resolveQuickRevote(
  options: PlaceScore[],
  answers: { memberId: string; placeId: PlaceId; yes: boolean }[],
): { placeId: PlaceId; needsOrganiserTap: boolean } | undefined {
  if (options.length === 0) return undefined;
  const valid = new Set(options.map((o) => o.placeId));
  const latest = new Map<string, { placeId: PlaceId; yes: boolean }>();
  for (const a of answers) if (valid.has(a.placeId)) latest.set(`${a.memberId}|${a.placeId}`, a);
  if (latest.size === 0) return { placeId: options[0]!.placeId, needsOrganiserTap: true };
  const tally = new Map<PlaceId, { yes: number; no: number }>();
  for (const a of latest.values()) {
    const t = tally.get(a.placeId) ?? { yes: 0, no: 0 };
    if (a.yes) t.yes++;
    else t.no++;
    tally.set(a.placeId, t);
  }
  const ranked = [...options].sort((a, b) => {
    const ta = tally.get(a.placeId) ?? { yes: 0, no: 0 };
    const tb = tally.get(b.placeId) ?? { yes: 0, no: 0 };
    return tb.yes - ta.yes || ta.no - tb.no || b.score - a.score;
  });
  return { placeId: ranked[0]!.placeId, needsOrganiserTap: false };
}
