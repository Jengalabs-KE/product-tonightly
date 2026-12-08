/**
 * Vote reminders (plan/17 T34), for both plan flows: who still owes a vote, when the two automatic
 * reminders go, and how often the organiser may nudge by hand.
 *
 * Two automatic reminders: half-way between sharing and closing, and 1 hour before closing. A time
 * already past gives no reminder; two times less than 30 minutes apart give one (the later one).
 * Pure functions: the caller passes `now`; the engine never reads the clock.
 */
import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { effectiveDeadline, whoToNudge } from "./lock.js";
import { inMemberIds } from "./plan.js";
import { pooledPlaceIds } from "./pitches.js";
import { countedVotes } from "./votes.js";
import type { EpochMs, Pitch, Plan, Vote } from "./types.js";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Every number of T34 in one place. */
export const VOTE_NUDGE = {
  /** The second automatic reminder goes this long before the vote closes. */
  beforeCloseMs: HOUR,
  /** Two automatic reminders closer than this become one: the later one. */
  minGapMs: 30 * MINUTE,
  /** No automatic reminder this soon after the last reminder of any kind on the plan. */
  quietAfterLastMs: 30 * MINUTE,
  /** The organiser or co-organiser may nudge by hand at most once in this window, per plan. */
  manualEveryMs: 2 * HOUR,
} as const;

export type ReminderSlot = "half" | "hour_before";

export interface ReminderTime {
  slot: ReminderSlot;
  at: EpochMs;
}

export interface ReminderWindow {
  /** When the vote was shared (or opened again). */
  openedAt: EpochMs;
  /** When the vote really closes: the organiser's deadline, an extension or a re-open included. */
  closesAt: EpochMs;
}

/**
 * The automatic reminder times of one vote, earliest first. The two times are worked out from the
 * vote alone, so a timer that fires later finds the same list (pass no `now` for that). With `now`,
 * times at or before it are dropped.
 */
export function voteReminderTimes(w: ReminderWindow, now?: EpochMs): ReminderTime[] {
  const { openedAt, closesAt } = w;
  if (!Number.isFinite(openedAt) || !Number.isFinite(closesAt) || closesAt <= openedAt) return [];
  const all: ReminderTime[] = [
    { slot: "half", at: openedAt + Math.round((closesAt - openedAt) / 2) },
    { slot: "hour_before", at: closesAt - VOTE_NUDGE.beforeCloseMs },
  ];
  let times = all.filter((t) => t.at > openedAt && t.at < closesAt).sort((a, b) => a.at - b.at);
  if (times.length === 2 && times[1]!.at - times[0]!.at < VOTE_NUDGE.minGapMs) times = [times[1]!];
  return now === undefined ? times : times.filter((t) => t.at > now);
}

/** The reminder a timer due at `dueAt` stands for, or undefined when the vote's times moved since. */
export function reminderAt(w: ReminderWindow, dueAt: EpochMs): ReminderTime | undefined {
  return voteReminderTimes(w).find((t) => t.at === dueAt);
}

/** An automatic reminder may go now: none of any kind went out in the last 30 minutes. */
export function autoReminderMayGo(lastSentAt: EpochMs | null | undefined, now: EpochMs): boolean {
  return lastSentAt == null || now - lastSentAt >= VOTE_NUDGE.quietAfterLastMs;
}

export interface ManualNudgeWindow {
  allowed: boolean;
  /** When the next hand nudge is allowed; null when it is allowed now. */
  nextAllowedAt: EpochMs | null;
}

/** The hand nudge: at most once every 2 hours per plan. */
export function manualNudgeWindow(lastManualAt: EpochMs | null | undefined, now: EpochMs): ManualNudgeWindow {
  if (lastManualAt == null) return { allowed: true, nextAllowedAt: null };
  const next = lastManualAt + VOTE_NUDGE.manualEveryMs;
  return now >= next ? { allowed: true, nextAllowedAt: null } : { allowed: false, nextAllowedAt: next };
}

/** One person on a plan, as the vote-owed rule reads them. Both flows map to this. */
export interface VoterStatus {
  id: string;
  /** A member has the app; a guest is reached on WhatsApp only, when `reachable`. */
  kind: "member" | "guest";
  /** In the plan (not out, not only invited where the flow says so). */
  in: boolean;
  /** Let in by the organiser (a join waiting for approval is false). */
  approved: boolean;
  /** Allowed to vote at all (a named guest only counts for the head count). */
  canVote: boolean;
  /** Has voted (or picked) enough for this flow. */
  voted: boolean;
  /** A guest who took WhatsApp updates. Members are always reachable in the app. */
  reachable: boolean;
}

export interface VotesOwed {
  /** Everyone who still owes a vote. */
  owed: string[];
  /** Of those: members, reminded in the app. */
  members: string[];
  /** Of those: guests who took WhatsApp updates. */
  guestsOnWhatsApp: string[];
  /** Of those: guests the app cannot reach. */
  unreachable: string[];
}

/**
 * Who still owes a vote: in, approved, allowed to vote, and not voted yet. `exclude` leaves people
 * out (the organiser who taps "Nudge" is never nudged by their own tap).
 */
export function votesOwed(people: VoterStatus[], opts: { exclude?: readonly string[] } = {}): VotesOwed {
  const skip = new Set(opts.exclude ?? []);
  const owed = people.filter((p) => p.in && p.approved && p.canVote && !p.voted && !skip.has(p.id));
  return {
    owed: owed.map((p) => p.id),
    members: owed.filter((p) => p.kind === "member").map((p) => p.id),
    guestsOnWhatsApp: owed.filter((p) => p.kind === "guest" && p.reachable).map((p) => p.id),
    unreachable: owed.filter((p) => p.kind === "guest" && !p.reachable).map((p) => p.id),
  };
}

/**
 * The older flow (B09): approved members who are in and have not voted on the places they must
 * vote on to count (3, or all when fewer). With no places yet nobody owes a vote.
 */
export function voterStatusesV1(plan: Plan, pool: Pitch[], votes: Vote[], config: EngineConfig = DEFAULT_CONFIG): VoterStatus[] {
  const places = pooledPlaceIds(pool, plan);
  const counted = countedVotes(votes, plan, places);
  const needed = Math.min(config.lock.quorumPlaces, places.length);
  const ins = new Set(inMemberIds(plan));
  return plan.memberIds.map((id) => ({
    id,
    kind: "member" as const,
    in: ins.has(id),
    approved: true,
    canVote: places.length > 0,
    voted: (counted.get(id)?.size ?? 0) >= needed,
    reachable: true,
  }));
}

/**
 * What each person owes on the older flow's reminder timers, one message per person: the vote first
 * (once there are places), else the answer to the time, else a pitch. Members who are in only.
 * `exclude` leaves people out (as `votesOwed`).
 */
export function olderFlowReminders(
  plan: Plan,
  pool: Pitch[],
  votes: Vote[],
  opts: { exclude?: readonly string[] } = {},
  config: EngineConfig = DEFAULT_CONFIG,
): { id: string; owes: "vote" | "answer_time" | "pitch" }[] {
  const skip = new Set(opts.exclude ?? []);
  const voteOwed = new Set(votesOwed(voterStatusesV1(plan, pool, votes, config)).members);
  const other = new Map(whoToNudge(plan, pool, votes, config).map((w) => [w.memberId, w.missing]));
  const out: { id: string; owes: "vote" | "answer_time" | "pitch" }[] = [];
  for (const id of plan.memberIds) {
    if (skip.has(id)) continue;
    if (voteOwed.has(id)) out.push({ id, owes: "vote" });
    else {
      const m = other.get(id)?.find((s) => s === "answer_time" || s === "pitch");
      if (m === "answer_time" || m === "pitch") out.push({ id, owes: m });
    }
  }
  return out;
}

/** The older flow's vote window: from the plan's making (or re-open) to its deadline in force. */
export function voteWindowV1(plan: Plan, reopenedAt?: EpochMs | null, config: EngineConfig = DEFAULT_CONFIG): ReminderWindow {
  return { openedAt: Math.max(plan.createdAt, reopenedAt ?? -Infinity), closesAt: effectiveDeadline(plan, config) };
}
