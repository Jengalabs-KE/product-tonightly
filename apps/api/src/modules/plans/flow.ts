/**
 * The group flow behind the plan screens (ps34, plan/19 3b.3; F13, F20, F21), on engine v2's
 * `flow.ts` rules:
 *
 * - "Join and pitch until" (F20): the organiser of an open vote sets a time; until then people join
 *   and add places and nobody votes; the vote opens at that time. Stored in `plans.settings.pitch_until`.
 * - "Not this one" (F13, Simply decide): someone who is in turns down an option of a Simple-mode plan;
 *   the next best comes up for the organiser (`decideLoop` leaves turned-down options out).
 *
 * Every function here runs with the service key. Who turned what down is never shown to the group.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError, bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { blockedBetween } from "../blocks/between";
import { lockPlanRow, type PlanRow } from "./engine";
import { noVoteHere } from "./i-decide-state";
import { loadLoop, pitchUntilOf, requireLoopOpen } from "./loop";
import { readPlanView, requireMember } from "./read";

async function dbNow(tx: Tx): Promise<number> {
  const [r] = await tx<{ now: Date }[]>`select now() as now`;
  return r!.now.getTime();
}

/**
 * The organiser sets or clears "join and pitch until" on an open vote. The time must be in the
 * future and before the cutoff. Mutates `row.settings` so a settings write later in the same
 * request keeps it.
 */
export async function setPitchUntil(tx: Tx, row: PlanRow, until: string | null, by: string): Promise<void> {
  if (until === null) {
    if (row.settings.pitch_until === undefined) return;
    const { pitch_until: _gone, ...rest } = row.settings;
    void _gone;
    row.settings = rest;
    await tx`update public.plans set settings = settings - 'pitch_until', updated_at = now() where id = ${row.id}`;
    await tx`insert into public.plan_changes (plan_id, what, by_user, summary) values (${row.id}, 'mode', ${by}, 'The vote is open now.')`;
    return;
  }
  const loop = await loadLoop(tx, row.id, { forUpdate: true });
  const t = Date.parse(until);
  const problem = v2.checkPitchUntil(loop.plan, t, await dbNow(tx));
  if (problem === "not_open_vote") throw new ApiError(409, "conflict", "Join and pitch is for an open vote. Tap \"More options\" first.");
  if (problem === "in_the_past") throw bad("That time has passed.");
  if (problem === "after_cutoff") throw bad("Join and pitch must end before the vote's cutoff, so there is time to vote.");
  const iso = new Date(t).toISOString();
  row.settings = { ...row.settings, pitch_until: iso };
  await tx`update public.plans set settings = settings || ${tx.json({ pitch_until: iso })}, updated_at = now() where id = ${row.id}`;
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
           values (${row.id}, 'mode', ${by}, 'Join and add places now. The vote opens at the time the organiser set.')`;
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
           values (${row.id}, 'system', 'vote_opened', 'Join and add a place now. The vote opens at the time the organiser set.')`;
}

/** Votes and Can'ts wait while join and pitch runs (F20). */
export async function requireVoteOpen(tx: Tx, row: Pick<PlanRow, "mode" | "settings">): Promise<void> {
  const until = pitchUntilOf(row);
  if (until !== null && (await dbNow(tx)) < until)
    throw new ApiError(409, "conflict", "People are still joining and adding places. The vote opens at the time the organiser set.");
}

/** "Not this one" by a member who is in (Simple mode). Idempotent. */
async function rejectAsMember(tx: Tx, planId: string, userId: string, pitchId: string): Promise<void> {
  await requireMember(tx, planId, userId);
  const row = await lockPlanRow(tx, planId, true);
  requireLoopOpen(row);
  noVoteHere(row);
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  const person = loop.input.people.find((p) => p.id === userId);
  const ok = v2.canReject(loop.plan, person, pitchId, loop.input.options);
  if (!ok.ok) {
    if (ok.reason === "unknown_place") throw notFound("No such place in this Plan.");
    if (ok.reason === "not_simple") throw new ApiError(409, "conflict", "\"Not this one\" is for Simple mode. In the vote, say Pass or Can't.");
    if (ok.reason === "not_in") throw new ApiError(409, "conflict", "Say you're in first.");
    throw new ApiError(409, "plan_closed", "This Plan is decided or closed.");
  }
  const added = await tx`insert into public.plan_rejects (pitch_id, plan_id, user_id) values (${pitchId}, ${planId}, ${userId})
           on conflict (pitch_id, user_id) where user_id is not null do nothing returning pitch_id`;
  // Their pick on a place they turned down goes: they cannot both pick and turn it down.
  await tx`delete from public.votes where plan_id = ${planId} and user_id = ${userId} and pitch_id = ${pitchId} and kind = 'pick'`;
  // Only the organiser hears, and only that the next best came up (never who). One person's act, so not across a block.
  if (added.length > 0 && row.organiserId && row.organiserId !== userId && !(await blockedBetween(tx, row.organiserId, userId))) {
    await tx`insert into public.notifications (user_id, type, payload)
             values (${row.organiserId}, 'plan_option_turned_down', ${tx.json({ planId, pitchId })})`;
  }
}

export const flowHandlers: Handlers = {
  rejectOption: handler("rejectOption", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, (tx) => rejectAsMember(tx, params.planId, user.userId, params.pitchId));
    return readPlanView(deps, params.planId, user.userId);
  }),
};
