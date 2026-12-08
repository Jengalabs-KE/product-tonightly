/**
 * Vote reminders (plan/17 T34) for both plan flows: the automatic ones at half-way and 1 hour
 * before the vote closes, and the organiser's "Nudge" tap.
 *
 * Every rule comes from the engine: who still owes a vote (`votesOwed`), the two times
 * (`voteReminderTimes`) and the 2-hour window for the tap (`manualNudgeWindow`). This file loads
 * the Plan, records each round in `plan_vote_nudges` (counts only) and queues one `plan_nudge` per
 * person. services/notify then applies the person's switch, quiet hours and daily limit, and takes
 * a web guest's message to WhatsApp (the type's `guest` route).
 *
 * Nobody is ever told who has not voted: the organiser sees counts, each person gets their own
 * reminder, and no vote is shown.
 */
import {
  autoReminderMayGo,
  manualNudgeWindow,
  reminderAt,
  v2,
  voteReminderTimes,
  voterStatusesV1,
  votesOwed,
  voteWindowV1,
  type ReminderTime,
  type ReminderWindow,
  type VoterStatus,
  type VotesOwed,
} from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError, conflict, forbidden, notFound } from "../../lib/errors";
import { isLoop, isOpen, loadPlanState, type PlanState } from "./engine";
import { loadLoop } from "./loop";
import { reopenedAt } from "./nudge-timers";

export type NudgeKind = ReminderTime["slot"] | "manual";

/** What the organiser and co-organiser see about nudging (the plan view and the tap's answer). */
export interface NudgeStatus {
  /** People the tap would remind now (in the app, or on WhatsApp for a web guest). */
  canNudge: number;
  /** People who still owe a vote but the app cannot reach (guests without the app). */
  cannotReach: number;
  /** The tap is allowed now. */
  allowed: boolean;
  /** When the next tap is allowed (ISO), or null when it is allowed now. */
  nextAllowedAt: string | null;
  /** When the vote closes (ISO). */
  closesAt: string;
}

interface VoteFacts {
  window: ReminderWindow | undefined;
  statuses: VoterStatus[];
}

/** The vote window and everyone's vote-owed status, for either flow. Service key only. */
async function voteFacts(tx: Tx, state: PlanState): Promise<VoteFacts> {
  const reopened = await reopenedAt(tx, state.row.id);
  if (isLoop(state.row)) {
    const loop = await loadLoop(tx, state.row.id);
    return { window: v2.voteWindow(loop.input, reopened), statuses: v2.voterStatuses(loop.input) };
  }
  return { window: voteWindowV1(state.plan, reopened), statuses: voterStatusesV1(state.plan, state.pool, state.votes) };
}

/**
 * Who is reminded. Members (web guests too) get a `plan_nudge`. Group-loop guests (`plan_guests`)
 * have no number on file and no message route yet, so they are counted as "cannot reach" even when
 * they asked for WhatsApp updates; the wa.me share card (T33) is how the organiser reaches them.
 */
function reach(owed: VotesOwed): { app: string[]; cannotReach: number } {
  return { app: owed.members, cannotReach: owed.guestsOnWhatsApp.length + owed.unreachable.length };
}

async function sendRound(tx: Tx, planId: string, kind: NudgeKind, closesAt: number, app: string[]): Promise<void> {
  const payload = { planId, missing: ["vote"], reminder: kind, closesAt: new Date(closesAt).toISOString() };
  for (const userId of app) {
    await tx`insert into public.notifications (user_id, type, payload) values (${userId}, 'plan_nudge', ${tx.json(payload)})`;
  }
}

async function lastRoundAt(tx: Tx, planId: string, kind: "any" | "manual"): Promise<number | null> {
  const [r] = await tx<{ at: Date | null }[]>`
    select max(created_at) as at from public.plan_vote_nudges
     where plan_id = ${planId} and (members + guests) > 0 ${kind === "manual" ? tx`and kind = 'manual'` : tx``}`;
  return r?.at ? r.at.getTime() : null;
}

/** The timer's due time, or null when the job carried no timer. */
async function timerDueAt(tx: Tx, timerId: string | null): Promise<number | null> {
  if (!timerId) return null;
  const [t] = await tx<{ dueAt: Date }[]>`select due_at from public.job_timers where id = ${timerId} and kind = 'plan_nudge'`;
  return t ? t.dueAt.getTime() : null;
}

/** Which reminder a fired timer stands for, or undefined when it no longer applies. */
function whichReminder(state: PlanState, window: ReminderWindow, dueAt: number | null): ReminderTime | undefined {
  const times = voteReminderTimes(window);
  if (dueAt === null) return times.filter((t) => t.at <= state.now).at(-1);
  // The group loop: the timer must still be one of the vote's times (a moved cutoff replaced it).
  if (isLoop(state.row)) return reminderAt(window, dueAt);
  // The older flow already checked the version (any moved deadline bumps it): take the nearest time.
  // Its re-open writes its message after the timers, so the half-way time can differ a little.
  return [...times].sort((a, b) => Math.abs(a.at - dueAt) - Math.abs(b.at - dueAt))[0];
}

/**
 * A `plan_nudge` timer fired. The caller holds the Plan row lock and has checked that the Plan is
 * open. Each reminder time goes out once: a timer run twice finds its round recorded.
 */
export async function sendAutoReminder(tx: Tx, state: PlanState, timerId: string | null): Promise<{ nudged: number } | { skipped: string }> {
  const planId = state.row.id;
  const facts = await voteFacts(tx, state);
  if (!facts.window) return { skipped: "no_vote" };
  if (state.now >= facts.window.closesAt) return { skipped: "closed" };
  const rem = whichReminder(state, facts.window, await timerDueAt(tx, timerId));
  if (!rem) return { skipped: "stale" };
  if (!autoReminderMayGo(await lastRoundAt(tx, planId, "any"), state.now)) return { skipped: "too_soon" };
  const r = reach(votesOwed(facts.statuses));
  const rows = await tx<{ id: string }[]>`
    insert into public.plan_vote_nudges (plan_id, kind, closes_at, members, guests)
    values (${planId}, ${rem.slot}, ${new Date(facts.window.closesAt)}, ${r.app.length}, 0)
    on conflict (plan_id, kind, closes_at) where kind <> 'manual' do nothing
    returning id`;
  if (rows.length === 0) return { skipped: "already_sent" };
  await sendRound(tx, planId, rem.slot, facts.window.closesAt, r.app);
  return { nudged: r.app.length };
}

/** Whether `userId` is the organiser or co-organiser of the Plan. */
function isHost(state: PlanState, userId: string): boolean {
  return userId === state.row.organiserId || (state.row.coOrganiserId !== null && userId === state.row.coOrganiserId);
}

function statusOf(state: PlanState, facts: VoteFacts, lastManual: number | null, callerId: string): NudgeStatus | null {
  if (!facts.window || !isOpen(state.row.status) || state.now >= facts.window.closesAt) return null;
  const r = reach(votesOwed(facts.statuses, { exclude: [callerId] }));
  const w = manualNudgeWindow(lastManual, state.now);
  return {
    canNudge: r.app.length,
    cannotReach: r.cannotReach,
    allowed: w.allowed,
    nextAllowedAt: w.nextAllowedAt !== null ? new Date(w.nextAllowedAt).toISOString() : null,
    closesAt: new Date(facts.window.closesAt).toISOString(),
  };
}

/**
 * The nudge block of the Plan view: for the organiser and co-organiser only, while the vote is
 * open. Null for everyone else, and on a Plan with no vote (shape D) or a closed one.
 */
export async function nudgeView(tx: Tx, state: PlanState, callerId: string): Promise<NudgeStatus | null> {
  if (!isHost(state, callerId) || !isOpen(state.row.status)) return null;
  const facts = await voteFacts(tx, state);
  return statusOf(state, facts, await lastRoundAt(tx, state.row.id, "manual"), callerId);
}

/**
 * "Nudge N people" (T34): the organiser or co-organiser reminds everyone who still owes a vote. At
 * most once every 2 hours per Plan, checked under the Plan row lock, so two taps at once send one.
 */
export async function manualNudge(tx: Tx, planId: string, userId: string): Promise<{ nudged: number; nudge: NudgeStatus | null }> {
  const state = await loadPlanState(tx, planId, { forUpdate: true });
  // Not an approved member: the same 404 as every Plan route, saying nothing about the Plan.
  if (!state.members.some((m) => m.userId === userId)) throw notFound("No such Plan.");
  if (!isHost(state, userId)) throw forbidden("Only the organiser or co-organiser can nudge.");
  if (!isOpen(state.row.status)) throw new ApiError(409, "plan_closed", "This Plan is decided or closed. There is no vote to nudge.");
  const facts = await voteFacts(tx, state);
  if (!facts.window) throw conflict("conflict", "This plan has no vote, so there is nobody to nudge.");
  if (state.now >= facts.window.closesAt) throw new ApiError(409, "plan_closed", "The vote has closed.");
  const w = manualNudgeWindow(await lastRoundAt(tx, planId, "manual"), state.now);
  if (!w.allowed) {
    const wait = Math.max(1, Math.ceil((w.nextAllowedAt! - state.now) / 1000));
    const minutes = Math.ceil(wait / 60);
    throw new ApiError(429, "rate_limited", `You nudged everyone not long ago. You can nudge again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, wait);
  }
  const r = reach(votesOwed(facts.statuses, { exclude: [userId] }));
  if (r.app.length === 0) throw conflict("conflict", "Nobody the app can reach still owes a vote.");
  await tx`insert into public.plan_vote_nudges (plan_id, kind, closes_at, members, guests)
           values (${planId}, 'manual', ${new Date(facts.window.closesAt)}, ${r.app.length}, 0)`;
  await sendRound(tx, planId, "manual", facts.window.closesAt, r.app);
  return { nudged: r.app.length, nudge: statusOf(state, facts, state.now, userId) };
}
