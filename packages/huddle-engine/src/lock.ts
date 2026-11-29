import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { inMemberIds } from "./plan.js";
import { activePitches, pooledPlaceIds } from "./pitches.js";
import { activeWindow } from "./time.js";
import { countedVotes } from "./votes.js";
import type { EpochMs, MemberId, Pitch, Plan, Vote } from "./types.js";

/**
 * Default deadline: the earlier of 2 hours before the window starts, or 3 hours
 * after the plan was made. For a short-notice plan that time can already be
 * over, so the plan stays open at least `minOpenMs` after creation, but never
 * past the start of the window.
 */
export function defaultDeadline(plan: Plan, config: EngineConfig = DEFAULT_CONFIG): EpochMs {
  const w = activeWindow(plan);
  const spec = Math.min(w.start - config.lock.beforeStartMs, plan.createdAt + config.lock.afterCreateMs);
  const floor = Math.max(plan.createdAt, Math.min(plan.createdAt + config.lock.minOpenMs, w.start));
  return Math.max(spec, floor);
}

/** The deadline in force: the organiser's, or the default, plus the one-off extension if used. */
export function effectiveDeadline(plan: Plan, config: EngineConfig = DEFAULT_CONFIG): EpochMs {
  const base = plan.deadline ?? defaultDeadline(plan, config);
  return plan.extended ? base + config.lock.extensionMs : base;
}

export interface Turnout {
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
  return { inCount: ins.length, poolSize: places.length, voters, needed, quorum, everyoneVotedOnEverything: everyone };
}

export type LockAction =
  /** Keep the plan open. */
  | { action: "open"; deadline: EpochMs; canLockEarly: boolean }
  /** Lock now and decide. */
  | { action: "lock"; reason: "all_voted" | "deadline_quorum" | "organiser_early" }
  /** Deadline passed without quorum: extend once by 30 minutes and nudge everyone. */
  | { action: "extend"; newDeadline: EpochMs }
  /** Extension passed without quorum: lock anyway, the organiser must confirm. */
  | { action: "lock_needs_confirm"; reason: "no_quorum_after_extension" | "no_pitches" };

/**
 * What should happen to the plan now.
 * Locks when everyone in has voted on every place, or at the deadline with
 * quorum. Without quorum the deadline extends once; after that it locks and
 * asks the organiser to confirm.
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
  if (now < deadline) return { action: "open", deadline, canLockEarly: t.quorum };
  if (t.quorum) return { action: "lock", reason: "deadline_quorum" };
  if (!plan.extended) return { action: "extend", newDeadline: deadline + config.lock.extensionMs };
  return { action: "lock_needs_confirm", reason: t.poolSize === 0 ? "no_pitches" : "no_quorum_after_extension" };
}

/** Apply the one-off extension to the plan. */
export function extendDeadline(plan: Plan): Plan {
  if (plan.extended) throw new Error("The deadline can be extended only once");
  return { ...plan, extended: true };
}

/** The organiser locks early. Allowed only when quorum is met. */
export function lockEarly(
  plan: Plan,
  by: MemberId,
  pool: Pitch[],
  votes: Vote[],
  config: EngineConfig = DEFAULT_CONFIG,
): LockAction {
  if (by !== plan.organiserId) throw new Error("Only the organiser can lock early");
  if (!turnout(plan, pool, votes, config).quorum) throw new Error("Quorum is not met yet");
  return { action: "lock", reason: "organiser_early" };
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
