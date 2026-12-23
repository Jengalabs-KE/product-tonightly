import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { isPersonal, ownLimitText } from "./filters.js";
import { inMemberIds, isIn } from "./plan.js";
import { CONCIERGE, type Constraint, type MemberId, type Pitch, type PlaceId, type Plan } from "./types.js";

/**
 * Pitch limit per member: 3 for groups up to 4, 2 for 5 to 8, 1 for 9 or more.
 * The organiser can raise it, up to 5. Groups over 12 always get 1.
 */
export function pitchLimit(groupSize: number, override?: number, config: EngineConfig = DEFAULT_CONFIG): number {
  const base = groupSize <= 4 ? 3 : groupSize <= 8 ? 2 : 1;
  if (groupSize > 12) return 1;
  if (override === undefined || !Number.isFinite(override)) return base;
  return Math.max(base, Math.min(Math.floor(override), config.pitch.organiserMax));
}

/** Pitches that count: from members who are in, from guests, plus concierge picks if they are on. */
export function activePitches(pool: Pitch[], plan: Plan): Pitch[] {
  return pool.filter((p) => (p.by === CONCIERGE ? plan.conciergePicks !== false : p.guest === true || isIn(plan, p.by)));
}

/** For the counter: "2 of 3 suggestions left". */
export function pitchesLeft(
  pool: Pitch[],
  plan: Plan,
  memberId: MemberId,
  config: EngineConfig = DEFAULT_CONFIG,
): { used: number; limit: number; left: number } {
  const limit = pitchLimit(inMemberIds(plan).length, plan.pitchLimitOverride, config);
  const used = activePitches(pool, plan).filter((p) => p.by === memberId).length;
  return { used, limit, left: Math.max(0, limit - used) };
}

export type PitchRejection =
  | "not_in_plan"
  | "cant_make_it"
  | "limit_reached"
  | "duplicate"
  | "pool_full"
  | "concierge_off"
  | "concierge_limit"
  | "bad_source";

export type AddPitchResult =
  | {
      ok: true;
      pool: Pitch[];
      /** The suggester's own oldest pitch, replaced because the pool was full. */
      replaced?: Pitch;
      /** Private warning for the suggester only: the place may not work for someone. */
      warning?: string;
      failures: Constraint[];
    }
  | { ok: false; reason: PitchRejection; existing?: Pitch };

export interface AddPitchContext {
  plan: Plan;
  config?: EngineConfig;
  /** Hard-filter check for the place. Used only to warn the suggester. */
  check?: (placeId: PlaceId) => { failures: Constraint[] };
}

/**
 * What the suggester is told, privately. One rule for every personal limit, age included:
 * - it is named to the suggester when they are one of the people it is about;
 * - "it doesn't fit everyone's needs" is added, once and last, when anyone else is one of them too.
 * So another person's missing 18 or older answer reads exactly like any other limit of theirs.
 * Facts about the place come first, as they are. The suggester's own limits are sorted by their words:
 * the filter's order follows who has which limit, and must not show.
 */
function privateReasons(failures: Constraint[], by: Pitch["by"]): string[] {
  const personal = failures.filter((f) => isPersonal(f.kind));
  return [
    ...failures.filter((f) => !isPersonal(f.kind)).map((f) => f.publicText),
    ...personal.filter((f) => f.memberIds.includes(by)).map(ownLimitText).sort(),
    ...(personal.some((f) => f.memberIds.some((id) => id !== by)) ? ["it doesn't fit everyone's needs"] : []),
  ];
}

/**
 * Add a pitch. Rules: pitch limit per member, de-dup by place, pool cap of 12
 * (a full pool replaces the suggester's own oldest pitch), up to 3 concierge
 * picks, and no pitches from someone who can't make it.
 */
export function addPitch(pool: Pitch[], pitch: Pitch, ctx: AddPitchContext): AddPitchResult {
  const { plan } = ctx;
  const config = ctx.config ?? DEFAULT_CONFIG;
  const isConcierge = pitch.by === CONCIERGE;
  if (isConcierge !== (pitch.source === "concierge")) return { ok: false, reason: "bad_source" };

  if (isConcierge) {
    if (plan.conciergePicks === false) return { ok: false, reason: "concierge_off" };
  } else {
    if (!plan.memberIds.includes(pitch.by)) return { ok: false, reason: "not_in_plan" };
    if (!isIn(plan, pitch.by)) return { ok: false, reason: "cant_make_it" };
  }

  const active = activePitches(pool, plan);
  const existing = active.find((p) => p.placeId === pitch.placeId);
  if (existing) return { ok: false, reason: "duplicate", existing };

  const own = active.filter((p) => p.by === pitch.by).sort((a, b) => a.at - b.at);
  if (isConcierge) {
    if (own.length >= config.pitch.conciergeMax) return { ok: false, reason: "concierge_limit" };
  } else {
    const limit = pitchLimit(inMemberIds(plan).length, plan.pitchLimitOverride, config);
    if (own.length >= limit) return { ok: false, reason: "limit_reached" };
  }

  let next = pool;
  let replaced: Pitch | undefined;
  if (active.length >= config.pitch.poolCap) {
    replaced = own[0];
    if (!replaced) return { ok: false, reason: "pool_full" };
    next = next.filter((p) => p.id !== replaced!.id);
  }
  next = [...next, pitch];

  const failures = ctx.check ? ctx.check(pitch.placeId).failures : [];
  const result: AddPitchResult = { ok: true, pool: next, failures };
  if (replaced) result.replaced = replaced;
  if (failures.length > 0) {
    result.warning = `This place may not work for someone in the group: ${privateReasons(failures, pitch.by).join("; ")}. Keep it or swap it?`;
  }
  return result;
}

/** A member takes back their own pitch. */
export function removePitch(pool: Pitch[], pitchId: string, by: MemberId): Pitch[] {
  const p = pool.find((x) => x.id === pitchId);
  if (!p) return pool;
  if (p.by !== by) throw new Error("Only the suggester can remove a pitch");
  return pool.filter((x) => x.id !== pitchId);
}

/** Who pitched each place (active pitches only). */
export function pitchersByPlace(pool: Pitch[], plan: Plan): Map<PlaceId, Pitch["by"][]> {
  const m = new Map<PlaceId, Pitch["by"][]>();
  for (const p of activePitches(pool, plan)) {
    m.set(p.placeId, [...(m.get(p.placeId) ?? []), p.by]);
  }
  return m;
}

/** Place ids in the pool, unique, oldest pitch first. */
export function pooledPlaceIds(pool: Pitch[], plan: Plan): PlaceId[] {
  const seen = new Set<PlaceId>();
  const out: PlaceId[] = [];
  for (const p of [...activePitches(pool, plan)].sort((a, b) => a.at - b.at)) {
    if (!seen.has(p.placeId)) {
      seen.add(p.placeId);
      out.push(p.placeId);
    }
  }
  return out;
}
