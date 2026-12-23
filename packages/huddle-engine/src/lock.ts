import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { inMemberIds } from "./plan.js";
import { activePitches, pooledPlaceIds } from "./pitches.js";
import { activeWindow } from "./time.js";
import { countedVotes } from "./votes.js";
import type { EpochMs, MemberId, Pitch, Plan, Vote } from "./types.js";

/**
 * Default deadline: the earlier of 2 hours before the window starts, or 3 hours
 * after the plan was made. For a short-notice plan that time can already be
 * over, so the plan stays open at least `minOpenMs` after creation, but always
 * closes before the window starts (`lastClose`), so it can still decide.
 */
export function defaultDeadline(plan: Plan, config: EngineConfig = DEFAULT_CONFIG): EpochMs {
  const w = activeWindow(plan);
  const spec = Math.min(w.start - config.lock.beforeStartMs, plan.createdAt + config.lock.afterCreateMs);
  const last = lastClose(plan.createdAt, w.start, config) ?? w.start;
  const floor = Math.max(plan.createdAt, Math.min(plan.createdAt + config.lock.minOpenMs, last));
  return Math.max(spec, floor);
}

/**
 * The latest a plan made or changed at `from` may close: `lastCloseMs` before its start, or half-way
 * there when the start is nearer than twice that. Undefined when the start is not ahead of `from`.
 */
export function lastClose(from: EpochMs, start: EpochMs, config: EngineConfig = DEFAULT_CONFIG): EpochMs | undefined {
  if (start <= from) return undefined;
  return start - Math.min(config.lock.lastCloseMs, Math.ceil((start - from) / 2));
}

/** The deadline in force: the organiser's, or the default, plus the one-off extension if used. */
export function effectiveDeadline(plan: Plan, config: EngineConfig = DEFAULT_CONFIG): EpochMs {
  const base = plan.deadline ?? defaultDeadline(plan, config);
  return plan.extended ? base + config.lock.extensionMs : base;
}

/**
 * Nobody but the organiser is in: nobody else joined yet, or everyone else said they can't make it
 * or left (F19). A member who has not answered counts as in, so an invited group is not "alone".
 */
export function organiserAlone(plan: Plan): boolean {
  return inMemberIds(plan).every((id) => id === plan.organiserId);
}

/**
 * The organiser may decide now: quorum is met, or nobody but the organiser has answered, voted or
 * pitched (also when nobody else is in) and there is at least one place to decide on.
 */
export function canDecideNow(t: Pick<Turnout, "quorum" | "unheard" | "poolSize">): boolean {
  return t.quorum || (t.unheard && t.poolSize > 0);
}

export interface Turnout {
  /** Nobody but the organiser is in (see `organiserAlone`). */
  alone: boolean;
  /** Nobody but the organiser has answered, voted or pitched. True when alone too. */
  unheard: boolean;
  inCount: number;
  poolSize: number;
  /** In members who voted on enough places to count for quorum. */
  voters: MemberId[];
  /** Places each member must vote on to count: 3, or all if fewer than 3. */
  needed: number;
  quorum: boolean;
  everyoneVotedOnEverything: boolean;
}

/**
 * Quorum: at least half of "in" members voted on at least 3 places (or all
 * places if fewer than 3). With 2 or more members in, at least 2 must have
 * voted, so one person cannot decide alone before the extension.
 */
export function turnout(plan: Plan, pool: Pitch[], votes: Vote[], config: EngineConfig = DEFAULT_CONFIG): Turnout {
  const ins = inMemberIds(plan);
  const places = pooledPlaceIds(pool, plan);
  const counted = countedVotes(votes, plan, places);
  const needed = Math.min(config.lock.quorumPlaces, places.length);
  const voters = ins.filter((id) => (counted.get(id)?.size ?? 0) >= needed && needed > 0);
  const minVoters = Math.max(Math.ceil(ins.length * config.lock.quorumShare), ins.length >= 2 ? 2 : 1);
  const quorum = ins.length > 0 && places.length > 0 && voters.length >= minVoters;
  const everyone =
    ins.length > 0 && places.length > 0 && ins.every((id) => (counted.get(id)?.size ?? 0) === places.length);
  const silent = new Set(plan.unanswered);
  const pitched = new Set(activePitches(pool, plan).map((p) => p.by));
  const unheard = ins.every(
    (id) => id === plan.organiserId || (silent.has(id) && !plan.answers[id] && !counted.has(id) && !pitched.has(id)),
  );
  return { alone: organiserAlone(plan), unheard, inCount: ins.length, poolSize: places.length, voters, needed, quorum, everyoneVotedOnEverything: everyone };
}

export type LockAction =
  /** Keep the plan open. */
  | { action: "open"; deadline: EpochMs; canLockEarly: boolean }
  /** Lock now and decide. */
  | { action: "lock"; reason: "all_voted" | "deadline_quorum" | "organiser_early" | "organiser_alone" }
  /** Deadline passed without quorum: extend once by 30 minutes and nudge everyone. */
  | { action: "extend"; newDeadline: EpochMs }
  /** Extension passed (or there is no time for one) without quorum: lock anyway, the organiser must confirm. */
  | { action: "lock_needs_confirm"; reason: "no_quorum_after_extension" }
  /**
   * There is no place yet, so there is nothing to lock on: an organiser alone at the deadline, or
   * anyone after the extension. The plan stays open for a place to be added.
   */
  | { action: "wait_for_place"; reason: "alone_no_pitches" | "no_pitches" };

/**
 * What should happen to the plan now.
 * Locks when everyone in has voted on every place, or at the deadline with
 * quorum. Without quorum the deadline extends once, if that still ends before the start; after that it locks and
 * asks the organiser to confirm. An organiser who is alone is never made to
 * wait: at the deadline the plan locks on what they have. A plan with no place
 * never locks: it stays open for one to be added.
 */
export function lockStatus(
  plan: Plan,
  pool: Pitch[],
  votes: Vote[],
  now: EpochMs,
  config: EngineConfig = DEFAULT_CONFIG,
): LockAction {
  const t = turnout(plan, pool, votes, config);
  if (t.everyoneVotedOnEverything) return { action: "lock", reason: "all_voted" };
  const deadline = effectiveDeadline(plan, config);
  if (now < deadline) return { action: "open", deadline, canLockEarly: canDecideNow(t) };
  if (t.quorum) return { action: "lock", reason: "deadline_quorum" };
  if (t.alone) return t.poolSize > 0 ? { action: "lock", reason: "organiser_alone" } : { action: "wait_for_place", reason: "alone_no_pitches" };
  // No extension that would run to the start: the plan has to decide before it.
  const longer = deadline + config.lock.extensionMs;
  if (!plan.extended && longer <= activeWindow(plan).start - config.lock.lastCloseMs) return { action: "extend", newDeadline: longer };
  if (t.poolSize === 0) return { action: "wait_for_place", reason: "no_pitches" };
  return { action: "lock_needs_confirm", reason: "no_quorum_after_extension" };
}

/** Apply the one-off extension to the plan. */
export function extendDeadline(plan: Plan): Plan {
  if (plan.extended) throw new Error("The deadline can be extended only once");
  return { ...plan, extended: true };
}

/**
 * The organiser locks early. Allowed when quorum is met, or when nobody else has answered, voted or
 * pitched and there is a place to lock on (F19). Once someone else has, quorum rules as before.
 */
export function lockEarly(
  plan: Plan,
  by: MemberId,
  pool: Pitch[],
  votes: Vote[],
  config: EngineConfig = DEFAULT_CONFIG,
): LockAction {
  if (by !== plan.organiserId) throw new Error("Only the organiser can lock early");
  const t = turnout(plan, pool, votes, config);
  if (t.quorum) return { action: "lock", reason: "organiser_early" };
  if (t.poolSize === 0) throw new Error("There is no place to decide on yet");
  if (!canDecideNow(t)) throw new Error("Quorum is not met yet");
  return { action: "lock", reason: "organiser_alone" };
}

export type NudgeStep = "answer_time" | "pitch" | "vote";

/** Nudge times: 50% and 85% of the way from plan creation to the deadline. */
export function nudgeTimes(plan: Plan, config: EngineConfig = DEFAULT_CONFIG): EpochMs[] {
  const end = effectiveDeadline(plan, config);
  const span = Math.max(0, end - plan.createdAt);
  return config.lock.nudgeAt.map((f) => Math.round(plan.createdAt + f * span));
}

/** Who to nudge and for what: in members who have not answered the time, pitched, or voted. */
export function whoToNudge(
  plan: Plan,
  pool: Pitch[],
  votes: Vote[],
  config: EngineConfig = DEFAULT_CONFIG,
): { memberId: MemberId; missing: NudgeStep[] }[] {
  const places = pooledPlaceIds(pool, plan);
  const counted = countedVotes(votes, plan, places);
  const pitched = new Set(activePitches(pool, plan).map((p) => p.by));
  const needed = Math.min(config.lock.quorumPlaces, places.length);
  const out: { memberId: MemberId; missing: NudgeStep[] }[] = [];
  for (const id of inMemberIds(plan)) {
    const missing: NudgeStep[] = [];
    if (!plan.answers[id]) missing.push("answer_time");
    if (!pitched.has(id)) missing.push("pitch");
    if (places.length > 0 && (counted.get(id)?.size ?? 0) < needed) missing.push("vote");
    if (missing.length > 0) out.push({ memberId: id, missing });
  }
  return out;
}
