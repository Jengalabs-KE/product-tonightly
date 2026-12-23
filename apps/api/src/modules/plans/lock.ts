/**
 * Deadline, nudges and the lock (docs/product/04 step 7, plan/01 3.3 step 5).
 *
 * Timers are rows in job_timers carrying the Plan's state_version. When anything that moves the
 * deadline changes, the old timers are replaced. A deadline timer that fires reads the deadline the
 * Plan has now, whatever its version, so a change to anything else never stops the lock. The lock reads
 * everyone's private data inside the transaction, asks the engine, and stores the group-level
 * result only.
 */
import {
  activeWindow,
  autoConfirmWindow,
  canDecideNow,
  decide,
  effectiveDeadline,
  lockStatus,
  nudgeTimes,
  turnout,
  whoToNudge,
} from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { ENGINE_VERSION, isLoop, isOpen, loadPlanState, publicResult, WEIGHTS_VERSION, type PlanState } from "./engine";
import { endsAtStart, evaluateLoop, loadLoop, sayStarted, scheduleLoopTimers } from "./loop";
import { remindLoop } from "./night";
import { reopenedAtOf } from "./timers";

export type LockHow = "all_voted" | "deadline" | "organiser" | "extension";

/** What an organiser alone with no place is told (F19). */
export const ALONE_NO_PLACE = "It's just you so far. Add a place, then lock it. Or invite friends to pitch and vote.";

/** What a group is told when its time is up and there is no place. */
export const NO_PLACE = "There's no place yet, so the plan stays open. Add one, then lock it.";

/** Replaces the Plan's open deadline and nudge timers with ones for its current version. */
export async function scheduleTimers(tx: Tx, state: PlanState): Promise<void> {
  if (isLoop(state.row)) return scheduleLoopTimers(tx, await loadLoop(tx, state.row.id, { forUpdate: true }));
  const { row, plan, now } = state;
  await tx`update public.job_timers set fired_at = now(), result = 'replaced', updated_at = now()
            where target_id = ${row.id} and kind in ('plan_deadline', 'plan_nudge') and fired_at is null`;
  if (!isOpen(row.status)) return;
  const deadline = effectiveDeadline(plan);
  await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
           values ('plan_deadline', ${row.id}, ${new Date(deadline)}, ${row.stateVersion})`;
  // A Plan opened again is nudged like a new one: the 50% and 85% points count from the re-open.
  const from = Math.max(plan.createdAt, reopenedAtOf(row));
  for (const t of nudgeTimes({ ...plan, createdAt: from, deadline, extended: false })) {
    if (t > now && t < deadline) {
      await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
               values ('plan_nudge', ${row.id}, ${new Date(t)}, ${row.stateVersion})`;
    }
  }
}

/** Bumps the version (old timers go stale) and returns the new one. */
export async function bumpVersion(tx: Tx, planId: string): Promise<number> {
  const [r] = await tx<{ v: number }[]>`
    update public.plans set state_version = state_version + 1, updated_at = now() where id = ${planId} returning state_version as v`;
  return r!.v;
}

async function notifyMembers(tx: Tx, state: PlanState, type: string, payload: Record<string, unknown>, only?: string[]) {
  const ids = (only ?? state.members.filter((m) => m.state !== "out").map((m) => m.userId));
  for (const id of ids) {
    await tx`insert into public.notifications (user_id, type, payload) values (${id}, ${type}, ${tx.json({ planId: state.row.id, ...payload } as never)})`;
  }
}

async function systemMessage(tx: Tx, planId: string, kind: string, body: string) {
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body) values (${planId}, 'system', ${kind}, ${body})`;
}

/** If the organiser has not confirmed a time after 2 hours, take the band with the most people in. */
async function maybeAutoConfirm(tx: Tx, state: PlanState): Promise<void> {
  if (state.plan.agreedWindow) return;
  const next = autoConfirmWindow(state.plan, state.now);
  if (next.agreedWindow) {
    await tx`update public.plans set agreed_window = tstzrange(${new Date(next.agreedWindow.start)}, ${new Date(next.agreedWindow.end)}, '[)'), updated_at = now()
              where id = ${state.row.id}`;
    state.plan = next;
  }
}

/** Runs the engine on the Plan as it stands, with everyone's limits (server only). */
export async function decideNow(tx: Tx, planId: string, withoutQuorum: boolean) {
  const state = await loadPlanState(tx, planId, { forUpdate: true, withProfiles: true, placesFor: "all" });
  const result = decide({
    plan: state.plan,
    members: state.profiles!,
    limitOnly: state.guestLimits,
    places: state.places!,
    pitches: state.pool,
    votes: state.votes,
    now: state.now,
    lockedWithoutQuorum: withoutQuorum,
  });
  return { state, result, targetToPitch: new Map(state.poolRows.map((p) => [p.targetId, p.id])) };
}

/** What plan_results stores: group-level parts only. */
export function storedParts(pub: ReturnType<typeof publicResult>) {
  return {
    status: pub.status,
    summary: pub.summary,
    help: pub.help,
    tieMessage: pub.tieMessage,
    tiePitchIds: pub.tiePitchIds,
    needsOrganiserConfirm: pub.needsOrganiserConfirm,
    inCount: pub.inCount,
    scores: pub.scores,
  };
}

async function doLock(tx: Tx, planId: string, how: LockHow, withoutQuorum: boolean) {
  // Settle the time first, so opening hours are checked against the window that will be used.
  await maybeAutoConfirm(tx, await loadPlanState(tx, planId, { forUpdate: true }));
  const { state, result, targetToPitch } = await decideNow(tx, planId, withoutQuorum);
  const pub = publicResult(result, targetToPitch);
  await tx`insert into public.plan_results (plan_id, winning_pitch_id, runner_up_ids, score_parts, reasons, locked_how,
                                            tie_break, engine_version, weights_version)
           values (${planId}, ${pub.winningPitchId}, ${pub.runnerUpIds}, ${tx.json(storedParts(pub) as never)}, ${tx.json(pub.reasons)},
                   ${how}, ${pub.tieBreak}, ${ENGINE_VERSION}, ${WEIGHTS_VERSION})`;
  await tx`update public.plans set status = 'locked', decided_pitch_id = ${pub.winningPitchId},
             state_version = state_version + 1, updated_at = now() where id = ${planId}`;
  await tx`update public.job_timers set fired_at = now(), result = 'locked', updated_at = now()
            where target_id = ${planId} and kind in ('plan_deadline', 'plan_nudge') and fired_at is null`;
  // Fairness credits (crew_members.fairness_credit) are V1 in plan/02: the engine reads them as 0
  // and the lock does not move them yet, so a re-opened or re-picked Plan can't count twice.
  await systemMessage(tx, planId, "locked", pub.summary ?? pub.help ?? "The Plan is locked.");
  await notifyMembers(tx, state, "plan_locked", {
    winningPitchId: pub.winningPitchId, needsOrganiserConfirm: pub.needsOrganiserConfirm, ...endsAtStart(activeWindow(state.plan).start, state.now),
  });
  return { locked: true as const, how };
}

export type EvaluateOutcome =
  | { locked: true; how: LockHow }
  | { locked: false; action: "open" | "extended" | "closed" | "started" };

/**
 * An older Plan's time has started. With no agreed time yet, that is the time the lock would settle on
 * (`maybeAutoConfirm`). `evaluateLoop` has the same check for the group loop.
 */
function hasStarted({ row, plan, now }: PlanState): boolean {
  if (!(row.aStart ?? row.wStart)) return false;
  return now >= activeWindow(autoConfirmWindow(plan, now)).start;
}

/**
 * Looks at the Plan now and does what the rules say: lock (everyone voted, or the deadline with
 * quorum), extend once without quorum, or lock asking the organiser to confirm. Once the Plan's time
 * has started only the organiser's own tap locks it: a late job must not tell everyone "It's on".
 */
export async function evaluatePlan(
  tx: Tx,
  planId: string,
  opts: { trigger: "deadline" | "vote" | "organiser"; by?: string },
): Promise<EvaluateOutcome> {
  const state = await loadPlanState(tx, planId, { forUpdate: true });
  if (!isOpen(state.row.status)) return { locked: false, action: "closed" };
  if (isLoop(state.row)) {
    // The group loop (G3): K1 asks the organiser, K2 locks on the leader; a vote never locks.
    const r = await evaluateLoop(tx, planId, opts);
    return r.locked ? { locked: true, how: "deadline" } : { locked: false, action: r.action === "prompt" ? "open" : r.action };
  }
  if (opts.trigger !== "organiser" && hasStarted(state)) {
    if (opts.trigger === "deadline") await sayStarted(tx, planId, activeWindow(autoConfirmWindow(state.plan, state.now)).start);
    return { locked: false, action: "started" };
  }

  if (opts.trigger === "organiser") {
    if (opts.by !== state.row.organiserId) throw new ApiError(403, "forbidden", "Only the organiser can lock the Plan early.");
    const t = turnout(state.plan, state.pool, state.votes);
    // No Plan locks with no place. With nobody else heard from, the organiser decides whenever they like (F19).
    if (t.poolSize === 0) throw new ApiError(409, "conflict", t.alone ? ALONE_NO_PLACE : NO_PLACE);
    if (canDecideNow(t)) return doLock(tx, planId, "organiser", false);
    // The time and its extension are up (the Plan was waiting for a place): the late lock, pick to be checked.
    if (lockStatus(state.plan, state.pool, state.votes, state.now).action === "lock_needs_confirm")
      return doLock(tx, planId, "extension", true);
    throw new ApiError(409, "quorum_not_met", "Not enough people have voted yet. Half the group needs to vote on 3 places.");
  }

  const s = lockStatus(state.plan, state.pool, state.votes, state.now);
  switch (s.action) {
    case "open":
      return { locked: false, action: "open" };
    case "wait_for_place": {
      // Time is up with no place: nothing to lock on. Say once what to do.
      if (opts.trigger === "deadline") {
        const alone = s.reason === "alone_no_pitches";
        const kind = alone ? "alone_no_place" : "no_place";
        await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
                 select ${planId}, 'system', ${kind}, ${alone ? ALONE_NO_PLACE : NO_PLACE}
                  where not exists (select 1 from public.plan_messages where plan_id = ${planId} and kind = ${kind})`;
      }
      return { locked: false, action: "open" };
    }
    case "lock":
      // Alone past the deadline: a new place or vote does not lock by itself; the timer or the
      // organiser's tap does, so the organiser can add more than one place and then choose.
      if (s.reason === "organiser_alone" && opts.trigger === "vote") return { locked: false, action: "open" };
      return doLock(tx, planId, s.reason === "all_voted" ? "all_voted" : "deadline", false);
    case "lock_needs_confirm": {
      // A Plan that waited for a place does not lock the moment one gets a vote; the organiser's tap does.
      if (opts.trigger === "vote") {
        const [waited] = await tx`select 1 from public.plan_messages where plan_id = ${planId} and kind = 'no_place'`;
        if (waited) return { locked: false, action: "open" };
      }
      return doLock(tx, planId, "extension", true);
    }
    case "extend": {
      await tx`update public.plans set extended = true, updated_at = now() where id = ${planId}`;
      await bumpVersion(tx, planId);
      const next = await loadPlanState(tx, planId, { forUpdate: true });
      await scheduleTimers(tx, next);
      await systemMessage(tx, planId, "extended", "Not enough votes yet, so the deadline moved 30 minutes. Vote now!");
      await notifyMembers(tx, next, "plan_extended", { deadline: new Date(effectiveDeadline(next.plan)).toISOString() });
      return { locked: false, action: "extended" };
    }
  }
}

/** The nudge timer: tell each member what they still owe (answer the time, pitch, vote). */
export async function nudgePlan(tx: Tx, planId: string, expectedVersion: number | null): Promise<{ nudged: number } | { reminded: number; slots: string[] } | { skipped: string }> {
  const state = await loadPlanState(tx, planId, { forUpdate: true });
  // Group-loop reminders (ps34, T34): half-time and 1 hour before the cutoff, each to a person once.
  if (isLoop(state.row)) return remindLoop(tx, planId);
  if (!isOpen(state.row.status)) return { skipped: "closed" };
  if (expectedVersion != null && expectedVersion !== state.row.stateVersion) return { skipped: "stale" };
  await maybeAutoConfirm(tx, state);
  const who = whoToNudge(state.plan, state.pool, state.votes);
  for (const w of who) {
    await notifyMembers(tx, state, "plan_nudge", { missing: w.missing }, [w.memberId]);
  }
  return { nudged: who.length };
}
