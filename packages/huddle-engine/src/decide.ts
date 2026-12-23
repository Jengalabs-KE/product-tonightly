import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { breakTie } from "./fairness.js";
import { checkPlace, explainBlockers, type FilterResult } from "./filters.js";
import { inMemberIds } from "./plan.js";
import { pitchersByPlace, pooledPlaceIds } from "./pitches.js";
import { scorePlace } from "./scoring.js";
import { activeWindow } from "./time.js";
import { countedVotes } from "./votes.js";
import type {
  EpochMs,
  Member,
  MemberId,
  Pitch,
  Place,
  PlaceId,
  PlaceScore,
  Plan,
  Result,
  TieInfo,
  TimeRange,
  Vote,
} from "./types.js";

export interface DecideInput {
  plan: Plan;
  /**
   * Profiles of the plan's members. An in member missing here is left out of
   * scoring, but still counts for group size, and is listed in
   * `Result.missingProfileIds` with a "not confirmed" flag on every place.
   */
  members: Member[];
  /** Data for the pitched places. Pitches with no place data are skipped. */
  places: Place[];
  pitches: Pitch[];
  votes: Vote[];
  /** Fairness credits for this crew (history-aware option). Omit to treat everyone as 0. */
  credits?: Record<MemberId, number>;
  now: EpochMs;
  config?: EngineConfig;
  /** Check opening hours against this slot instead of the whole window. */
  slot?: TimeRange;
  /** Known party size, if different from the number of members in. */
  groupSize?: number;
  /**
   * People who are not members (guests) whose limits count on every path. Their needs are checked like a
   * member's but they are not scored. Leave out anyone who said "Can't go".
   */
  limitOnly?: Member[];
  /** Set when the lock came after an extension without quorum. */
  lockedWithoutQuorum?: boolean;
}

function byScore(a: PlaceScore, b: PlaceScore): number {
  return b.score - a.score || (a.placeId < b.placeId ? -1 : a.placeId > b.placeId ? 1 : 0);
}

/** Score every pooled place for the group. Order is not meaningful. */
export function scoreAll(input: DecideInput): {
  scores: PlaceScore[];
  filters: FilterResult[];
  inMembers: Member[];
  missingProfileIds: MemberId[];
} {
  const config = input.config ?? DEFAULT_CONFIG;
  const { plan } = input;
  const inList = [...new Set(inMemberIds(plan))];
  const inIds = new Set(inList);
  // One profile per member: the first one passed wins.
  const seen = new Set<MemberId>();
  const inMembers = input.members.filter((m) => {
    if (!inIds.has(m.id) || seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });
  const missingProfileIds = inList.filter((id) => !seen.has(id));
  const groupSize = input.groupSize ?? inList.length;
  const placeById = new Map(input.places.map((p) => [p.id, p] as const));
  const placeIds = pooledPlaceIds(input.pitches, plan).filter((id) => placeById.has(id));
  const votes = countedVotes(input.votes, plan, placeIds);
  const pitchers = pitchersByPlace(input.pitches, plan);
  const window = input.slot ?? activeWindow(plan);
  const filters: FilterResult[] = [];
  const scores = placeIds.map((id) => {
    const place = placeById.get(id)!;
    const filter = checkPlace(place, { members: inMembers, limitOnly: input.limitOnly, window, config, groupSize });
    if (missingProfileIds.length > 0) {
      filter.unknowns.push({
        kind: "diet",
        status: "unknown",
        detail: "profile",
        memberIds: [...missingProfileIds],
        publicText: "needs not confirmed for everyone",
      });
    }
    filters.push(filter);
    const guestOver = (input.limitOnly ?? []).some((g) => {
      const cap = g.budget?.cap;
      return cap !== undefined && Number.isFinite(cap) && place.pricePerHead !== undefined && place.pricePerHead > cap;
    });
    const scored = scorePlace(place, {
      members: inMembers,
      votes,
      ...(input.credits ? { credits: input.credits } : {}),
      filter,
      lastWinnerPlaceId: plan.lastWinnerPlaceId,
      pitchedBy: pitchers.get(id) ?? [],
      now: input.now,
      config,
    });
    return guestOver ? { ...scored, guestOverBudget: true as const } : scored;
  });
  return { scores, filters, inMembers, missingProfileIds };
}

/**
 * Decide the plan. Applies the hard filters, scores every place, drops vetoed
 * places, breaks ties, and explains the winner in plain words.
 * Pure: the same input always gives the same result.
 */
export function decide(input: DecideInput): Result {
  const config = input.config ?? DEFAULT_CONFIG;
  const { plan } = input;
  const { scores, filters, inMembers, missingProfileIds } = scoreAll(input);
  const inMemberIdsList = inMembers.map((m) => m.id);
  const base = {
    needsOrganiserConfirm: input.lockedWithoutQuorum === true,
    inMemberIds: inMemberIdsList,
    missingProfileIds,
  };

  if (inMembers.length === 0) {
    const help =
      missingProfileIds.length > 0 ? "Profiles for the people in this plan are not loaded yet." : "Nobody is in for this plan yet.";
    return { ...base, status: "no_members", ranking: [], reasons: [], help };
  }
  if (scores.length === 0) {
    return { ...base, status: "no_pitches", ranking: [], reasons: [], help: "Blank slate. Pitch the first spot." };
  }

  const canWin = scores.filter((s) => s.canWin).sort(byScore);
  const vetoed = scores.filter((s) => s.eligible && s.vetoed).sort(byScore);
  const ineligible = scores.filter((s) => !s.eligible).sort(byScore);

  if (canWin.length === 0) {
    const ranking = [...vetoed, ...ineligible];
    if (vetoed.length === 0) {
      const { blockers, help, nextAction } = explainBlockers(filters);
      return { ...base, status: "no_eligible", ranking, reasons: [], blockers, help, nextAction };
    }
    return {
      ...base,
      status: "all_vetoed",
      ranking,
      reasons: [],
      help: "Too many passes on every place. Ask Tilly for new options or pitch something else.",
    };
  }

  let ordered = canWin;
  let tie: TieInfo | undefined;
  const [top, second] = canWin;
  if (top && second && top.score - second.score <= config.tieMargin + 1e-9) {
    const t = breakTie(top, second, input.credits ?? {}, plan.id);
    ordered = [t.first, t.second, ...canWin.slice(2)];
    tie = { placeIds: [t.first.placeId, t.second.placeId], decidedBy: t.step };
    if (t.step === "coin_flip") tie.message = "It was a tie, so we flipped a coin";
  }

  const winner = ordered[0]!;
  const result: Result = {
    ...base,
    status: "decided",
    winner,
    ranking: [...ordered, ...vetoed, ...ineligible],
    reasons: reasonsFor(winner, ordered),
    summary: summaryFor(winner, inMembers.length),
  };
  if (tie) result.tie = tie;
  return result;
}

/** After a coin flip, the organiser can pick the other place with one tap. */
export function pickOther(result: Result, plan: Plan, by: MemberId): Result {
  if (by !== plan.organiserId) throw new Error("Only the organiser can pick the other place");
  if (!result.tie || result.tie.decidedBy !== "coin_flip" || !result.winner) {
    throw new Error("Pick the other is only offered after a coin flip");
  }
  const otherId = result.tie.placeIds[1];
  const other = result.ranking.find((p) => p.placeId === otherId);
  if (!other) throw new Error("The other place is not in the ranking");
  const ranking = [other, ...result.ranking.filter((p) => p.placeId !== otherId)];
  return {
    ...result,
    winner: other,
    ranking,
    reasons: ["The organiser picked it after a tie", ...reasonsFor(other, ranking).slice(0, 1)],
    summary: summaryFor(other, result.inMemberIds.length),
    tie: { placeIds: [otherId, result.tie.placeIds[0]], decidedBy: "coin_flip", message: "It was a tie; the organiser picked" },
  };
}

function positive(p: PlaceScore): number {
  return p.votes.love + p.votes.yes;
}

/** True only when someone gave a budget, the price is known, and it sits comfortably for each who did. */
export function fitsBudgetsGiven(score: { members: readonly { B: number; budgetGiven?: true }[]; guestOverBudget?: boolean }): boolean {
  const given = score.members.filter((m) => m.budgetGiven);
  return given.length > 0 && given.every((m) => m.B >= 0.9) && !score.guestOverBudget;
}

/** The top two reasons, in plain words. Never numbers. */
export function reasonsFor(winner: PlaceScore, candidates: PlaceScore[]): string[] {
  const reasons: string[] = [];
  const anyVotes = winner.votes.none < winner.members.length;
  if (anyVotes && candidates.every((c) => positive(c) <= positive(winner)) && positive(winner) > 0) {
    reasons.push("Most liked");
  }
  if (anyVotes && winner.votes.no === 0) reasons.push("nobody said no");
  if (winner.travel.known && winner.members.length > 1 && winner.parts.fairnessTravel >= 0.4) reasons.push("fair travel for all, by our estimate");
  if (fitsBudgetsGiven(winner)) reasons.push("fits the budgets given");
  if (winner.parts.bookability >= 0.85) reasons.push("easy to book");
  if (!anyVotes) reasons.unshift("Best fit for the group's taste");
  if (reasons.length === 0) reasons.push("Best overall fit for the group");
  const two = reasons.slice(0, 2);
  return two.map((r, i) => (i === 0 ? r.charAt(0).toUpperCase() + r.slice(1) : r));
}

/** "Kilimani Rooftop won. 5 of 6 said yes, nobody said no, and everyone can get there in about 35 minutes, our estimate." */
export function summaryFor(winner: PlaceScore, inCount: number): string {
  const bits: string[] = [];
  const voted = winner.members.length - winner.votes.none;
  if (voted > 0) {
    bits.push(`${positive(winner)} of ${inCount} said yes`);
    bits.push(winner.votes.no === 0 ? "nobody said no" : `${winner.votes.no} said no`);
  }
  const under = Math.ceil((winner.travel.longest + 1) / 5) * 5;
  // Said only when every person's start is known; it is always an estimate.
  if (winner.travel.known) bits.push(`${inCount === 1 ? "you" : "everyone"} can get there in about ${under} minutes, our estimate`);
  if (bits.length === 0) return `${winner.name} won.`;
  const last = bits.pop()!;
  const body = bits.length > 0 ? `${bits.join(", ")}, and ${last}` : last.charAt(0).toUpperCase() + last.slice(1);
  return `${winner.name} won. ${body}.`;
}

/** Next best options for the same group, skipping the given places. */
export function nextBest(result: Result, exclude: PlaceId[], n = 3): PlaceScore[] {
  const skip = new Set(exclude);
  return result.ranking.filter((p) => p.canWin && !skip.has(p.placeId)).slice(0, n);
}
