import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { hasUnconfirmedNeeds, type FilterResult } from "./filters.js";
import { placeFeatures, tasteMatch } from "./taste.js";
import type {
  EpochMs,
  Member,
  MemberId,
  MemberScore,
  PitcherId,
  Place,
  PlaceId,
  PlaceScore,
  QualityInput,
  VoteCounts,
  VoteValue,
} from "./types.js";
import { clamp, finite, mean, median, round4 } from "./util.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** R = 1 - min(1, travel / 60). */
export function reach(travelMinutes: number, config: EngineConfig = DEFAULT_CONFIG): number {
  return 1 - Math.min(1, Math.max(0, travelMinutes) / config.reachMinutes);
}

/**
 * B: 1 at or below the member's usual spend, falling linearly to 0.5 at their
 * private cap (and on towards 0 above it). Unknown price gives a neutral value.
 */
export function budgetComfort(
  price: number | undefined,
  budget: Member["budget"],
  config: EngineConfig = DEFAULT_CONFIG,
): number {
  price = finite(price);
  if (price === undefined) return config.budgetUnknown;
  const cap = finite(budget?.cap);
  const rawUsual = finite(budget?.usual);
  const usual = rawUsual !== undefined && cap !== undefined ? Math.min(rawUsual, cap) : rawUsual ?? cap;
  if (usual === undefined) return 1;
  if (price <= usual) return 1;
  // With no private cap, assume comfort reaches the cap value at twice the usual spend.
  const top = cap ?? usual * 2;
  if (price <= top) {
    if (top <= usual) return config.budgetAtCap;
    const t = (price - usual) / (top - usual);
    return clamp(1 - t * (1 - config.budgetAtCap));
  }
  // Above the cap (only possible inside the filter margin): keep falling.
  return clamp(config.budgetAtCap * (1 - (price - top) / Math.max(top, 1)));
}

/** Freshness factor for the quality score, from when the place data was last checked. */
export function freshness(lastCheckedAt: EpochMs | undefined, now: EpochMs, config: EngineConfig = DEFAULT_CONFIG): number {
  const q = config.quality;
  if (finite(lastCheckedAt) === undefined) return q.unknownFreshness;
  const days = Math.max(0, (now - lastCheckedAt!) / DAY_MS);
  if (days <= q.freshDays) return 1;
  if (days >= q.staleDays) return q.staleFactor;
  return 1 - ((days - q.freshDays) / (q.staleDays - q.freshDays)) * (1 - q.staleFactor);
}

/**
 * Q: Bayesian average of ratings on a 0 to 5 scale, shrunk towards the city
 * average with 10 virtual reviews. Friends' ratings count double. Third-party
 * ratings only when the data plan allows them.
 */
export function qualityScore(q: QualityInput | undefined, config: EngineConfig = DEFAULT_CONFIG): number {
  const c = config.quality;
  let sum = c.cityAverage * c.virtualReviews;
  let n = c.virtualReviews;
  const addRatings = (rating: number | undefined, count: number | undefined, weight: number) => {
    const r = finite(rating);
    const k = finite(count);
    if (r === undefined || k === undefined || k <= 0) return;
    sum += clamp(r, 0, 5) * k * weight;
    n += k * weight;
  };
  if (q) {
    addRatings(q.rating, q.count, 1);
    addRatings(q.friendRating, q.friendCount, c.friendWeight);
    if (q.thirdPartyAllowed) addRatings(q.thirdPartyRating, q.thirdPartyCount, 1);
  }
  return n > 0 ? clamp(sum / n / 5) : clamp(c.cityAverage / 5);
}

export interface ScoreContext {
  /** Members who are in. */
  members: Member[];
  /** Counted votes: member to place to value. */
  votes: Map<MemberId, Map<PlaceId, VoteValue>>;
  /** Fairness credit per member, 0 to 0.2. */
  credits?: Record<MemberId, number>;
  filter: FilterResult;
  lastWinnerPlaceId?: PlaceId | undefined;
  pitchedBy?: PitcherId[];
  now: EpochMs;
  config?: EngineConfig;
}

/** Score one place for the group, with every part exposed. */
export function scorePlace(place: Place, ctx: ScoreContext): PlaceScore {
  const config = ctx.config ?? DEFAULT_CONFIG;
  const mw = config.member;
  const gw = config.group;
  const features = placeFeatures(place);

  // Travel: unknown uses the group median for this place.
  // Negative or non-finite travel is bad data and treated as unknown.
  const travelOf = (id: MemberId): number | undefined => {
    const t = finite(place.travelMinutes?.[id]);
    return t !== undefined && t >= 0 ? t : undefined;
  };
  const known = ctx.members.map((m) => travelOf(m.id)).filter((x): x is number => x !== undefined);
  const fallback = median(known) ?? config.defaultTravelMinutes;

  const counts: VoteCounts = { love: 0, yes: 0, fine: 0, no: 0, none: 0 };
  const members: MemberScore[] = ctx.members.map((m) => {
    const travelMinutes = travelOf(m.id) ?? fallback;
    const vote = ctx.votes.get(m.id)?.get(place.id);
    const T = tasteMatch(m.taste, features);
    const standIn = config.standInVote !== false;
    const V = vote ? config.voteValues[vote] : standIn ? T * config.silentVoteFactor : 0;
    const R = reach(travelMinutes, config);
    const B = budgetComfort(place.pricePerHead, m.budget, config);
    // v2 (04, G0): no vote means no stand-in. V is left out and the other
    // three parts are scaled up to fill its weight.
    const rest = mw.taste + mw.reach + mw.budget;
    const u =
      vote || standIn
        ? mw.vote * V + mw.taste * T + mw.reach * R + mw.budget * B
        : rest > 0
          ? (mw.taste * T + mw.reach * R + mw.budget * B) / rest
          : 0;
    if (vote) counts[vote]++;
    else counts.none++;
    const weight = 1 + clamp(ctx.credits?.[m.id] ?? 0, 0, config.fairness.max);
    const s: MemberScore = { memberId: m.id, V, T, R, B, weight, u, travelMinutes };
    if (vote) s.vote = vote;
    if (finite(place.pricePerHead) !== undefined && (finite(m.budget?.cap) ?? finite(m.budget?.usual)) !== undefined) s.budgetGiven = true;
    return s;
  });

  const wsum = members.reduce((s, x) => s + x.weight, 0);
  const meanU = wsum > 0 ? members.reduce((s, x) => s + x.weight * x.u, 0) / wsum : 0;
  const minU = members.length > 0 ? Math.min(...members.map((x) => x.u)) : 0;
  const travels = members.map((x) => x.travelMinutes);
  const avgTravel = mean(travels);
  const longest = travels.length > 0 ? Math.max(...travels) : 0;
  const fairnessTravel = Math.max(0, 1 - (0.5 * avgTravel + 0.5 * longest) / config.reachMinutes);
  const fresh = freshness(place.lastCheckedAt, ctx.now, config);
  const quality = qualityScore(place.quality, config) * fresh;
  const bookability = config.bookabilityValues[place.bookability ?? "unknown"] ?? config.bookabilityValues.unknown;

  const extraNos = config.penalties.perExtraNo * Math.max(0, counts.no - 1);
  const unconfirmedData = hasUnconfirmedNeeds(ctx.filter) ? config.penalties.unconfirmedData : 0;
  const repeatWinner =
    ctx.lastWinnerPlaceId !== undefined && ctx.lastWinnerPlaceId === place.id ? config.penalties.repeatWinner : 0;
  const penaltyTotal = extraNos + unconfirmedData + repeatWinner;

  const weighted = {
    meanU: gw.meanU * meanU,
    minU: gw.minU * minU,
    fairnessTravel: gw.fairnessTravel * fairnessTravel,
    quality: gw.quality * quality,
    bookability: gw.bookability * bookability,
  };
  const total = round4(
    weighted.meanU + weighted.minU + weighted.fairnessTravel + weighted.quality + weighted.bookability - penaltyTotal,
  );

  const n = ctx.members.length;
  const vetoed = n > 0 && counts.no > n * config.vetoShare;
  const eligible = ctx.filter.eligible;

  return {
    placeId: place.id,
    name: place.name,
    eligible,
    vetoed,
    canWin: eligible && !vetoed && n > 0,
    score: total,
    parts: {
      meanU,
      minU,
      fairnessTravel,
      quality,
      freshness: fresh,
      bookability,
      penalties: { extraNos, unconfirmedData, repeatWinner, total: penaltyTotal },
      weighted,
      total,
    },
    members,
    votes: counts,
    travel: { average: avgTravel, longest, known: known.length > 0 && known.length === ctx.members.length },
    failures: ctx.filter.failures,
    unknowns: ctx.filter.unknowns,
    pitchedBy: ctx.pitchedBy ?? [],
  };
}
