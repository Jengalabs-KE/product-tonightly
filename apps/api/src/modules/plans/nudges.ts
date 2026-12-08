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
  olderFlowReminders,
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

type Owes = "vote" | "answer_time" | "pitch";

interface VoteFacts {
  window: ReminderWindow | undefined;
  statuses: VoterStatus[];
  /** Older flow only: each person's reminder, one message each (the vote, else the time, else a pitch). */
  older: ((exclude: readonly string[]) => { id: string; owes: Owes }[]) | null;
}

/** The vote window and everyone's vote-owed status, for either flow. Service key only. */
async function voteFacts(tx: Tx, state: PlanState): Promise<VoteFacts> {
  const reopened = await reopenedAt(tx, state.row.id);
  if (isLoop(state.row)) {
    const loop = await loadLoop(tx, state.row.id);
    // A friend invited from the app stays 'invited' until they answer: they owe a vote too.
    const invited = new Set(state.members.filter((m) => m.state === "invited").map((m) => m.userId));
    return { window: v2.voteWindow(loop.input, reopened), statuses: v2.voterStatuses(loop.input, invited), older: null };
  }
  return {
    window: voteWindowV1(state.plan, reopened),
    statuses: voterStatusesV1(state.plan, state.pool, state.votes),
    older: (exclude) => olderFlowReminders(state.plan, state.pool, state.votes, { exclude }),
  };
}

/**
 * Who is reminded, and for what. Members (web guests too) get a `plan_nudge`. Group-loop guests
 * (`plan_guests`) have no number on file and no message route yet, so they are counted as "cannot
 * reach" even when they asked for WhatsApp updates; the wa.me share card (T33) is how the organiser
 * reaches them. On the older flow a person who owes the time answer or a pitch is reminded of that
 * too (one message each).
 */
function reach(facts: VoteFacts, exclude: readonly string[] = []): { app: { id: string; owes: Owes }[]; cannotReach: number } {
  const owed: VotesOwed = votesOwed(facts.statuses, { exclude });
  const app = facts.older ? facts.older(exclude) : owed.members.map((id) => ({ id, owes: "vote" as const }));
  return { app, cannotReach: owed.guestsOnWhatsApp.length + owed.unreachable.length };
}

async function sendRound(tx: Tx, planId: string, kind: NudgeKind, closesAt: number, app: { id: string; owes: Owes }[]): Promise<void> {
  const closes = new Date(closesAt).toISOString();
  for (const { id, owes } of app) {
    // `expiresAt`: a reminder held by quiet hours is dropped once the vote has closed.
    const payload = { planId, missing: [owes], reminder: kind, closesAt: closes, expiresAt: closes };
    await tx`insert into public.notifications (user_id, type, payload) values (${id}, 'plan_nudge', ${tx.json(payload)})`;
  }
}

/** People who already had a hand nudge for this plan: each person gets at most one. */
async function handNudged(tx: Tx, planId: string): Promise<string[]> {
  const rows = await tx<{ userId: string }[]>`
    select distinct user_id from public.notifications
     where type = 'plan_nudge' and payload ->> 'planId' = ${planId} and payload ->> 'reminder' = 'manual'`;
  return rows.map((r) => r.userId);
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
  const r = reach(facts);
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

function statusOf(state: PlanState, facts: VoteFacts, lastManual: number | null, callerId: string, already: readonly string[]): NudgeStatus | null {
  if (!facts.window || !isOpen(state.row.status) || state.now >= facts.window.closesAt) return null;
  const r = reach(facts, [callerId, ...already]);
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
  return statusOf(state, facts, await lastRoundAt(tx, state.row.id, "manual"), callerId, await handNudged(tx, state.row.id));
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
  // Each person gets at most one hand nudge per plan, so a second tap never repeats itself.
  const already = await handNudged(tx, planId);
  const r = reach(facts, [userId, ...already]);
  if (r.app.length === 0) throw conflict("conflict", "Nobody the app can reach is left to nudge.");
  await tx`insert into public.plan_vote_nudges (plan_id, kind, closes_at, members, guests)
           values (${planId}, 'manual', ${new Date(facts.window.closesAt)}, ${r.app.length}, 0)`;
  await sendRound(tx, planId, "manual", facts.window.closesAt, r.app);
  return { nudged: r.app.length, nudge: statusOf(state, facts, state.now, userId, [...already, ...r.app.map((a) => a.id)]) };
}
