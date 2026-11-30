import { isoReq } from "../../lib/db";
import { ApiError, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import type { Deps } from "../../deps";
import { loadPlanState, lockPlanRow } from "../plans/engine";
import { decideNow, evaluatePlan, scheduleTimers, storedParts } from "../plans/lock";
import { pickOther } from "@tonightly/huddle-engine";
import { publicResult } from "../plans/engine";
import { readPlanView, requireMember, requireOpen, requireOrganiser } from "../plans/read";
import { queueLockCheck } from "../plans/routes";

type Value = "love" | "in" | "maybe" | "pass";
type Via = "list" | "swipe" | "whatsapp";

export const voteHandlers: Handlers = {
  castVote: handler("castVote", async ({ deps, user, params, body }) => {
    return deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      const m = await requireMember(tx, row.id, user.userId);
      requireOpen(row);
      if (m.state === "out") throw new ApiError(409, "plan_closed", "You said you can't make it. Say you're in to vote.");
      const [pitch] = await tx<{ id: string }[]>`
        select id from public.pitches where id = ${params.pitchId} and plan_id = ${row.id} and status = 'active'`;
      if (!pitch) throw notFound("No such pitch in this Plan.");
      let downgraded: string | null = null;
      if (body.value === "love") {
        // One Love per member per Plan: a newer Love turns the older one into In.
        const [d] = await tx<{ pitchId: string }[]>`
          update public.votes set value = 'in', updated_at = now()
           where plan_id = ${row.id} and user_id = ${user.userId} and value = 'love' and pitch_id <> ${params.pitchId}
          returning pitch_id`;
        downgraded = d?.pitchId ?? null;
      }
      const [v] = await tx<{ pitchId: string; value: Value; via: Via; castAt: Date }[]>`
        insert into public.votes (pitch_id, user_id, plan_id, value, via, cast_at)
        values (${params.pitchId}, ${user.userId}, ${row.id}, ${body.value}, ${body.via}, now())
        on conflict (pitch_id, user_id) do update set value = excluded.value, via = excluded.via, cast_at = now(), updated_at = now()
        returning pitch_id, value, via, cast_at`;
      await queueLockCheck(tx, row.id);
      return { vote: { ...v!, castAt: isoReq(v!.castAt) }, downgradedPitchId: downgraded };
    });
  }),

  clearVote: handler("clearVote", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireMember(tx, row.id, user.userId);
      requireOpen(row);
      await tx`delete from public.votes where pitch_id = ${params.pitchId} and user_id = ${user.userId} and plan_id = ${row.id}`;
    });
    return { ok: true as const };
  }),

  /** Your own votes, read as you: the policy shows nobody else's. */
  myVotes: handler("myVotes", async ({ deps, user, params }) => {
    const rows = await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
      return tx<{ pitchId: string; value: Value; via: Via; castAt: Date }[]>`
        select pitch_id, value, via, cast_at from public.votes where plan_id = ${params.planId} and user_id = ${user.userId}
         order by cast_at`;
    });
    return { votes: rows.map((r) => ({ ...r, castAt: isoReq(r.castAt) })) };
  }),

  /** Who voted what: only when the Plan has open voting on. Read as the caller under the policy. */
  openVotes: handler("openVotes", async ({ deps, user, params }) => {
    const rows = await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ open: boolean }[]>`select private.plan_setting(id, 'open_voting') as open from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
      if (!p.open) throw new ApiError(403, "votes_are_private", "Votes in this Plan are private. You can see the totals.");
      return tx<{ userId: string; pitchId: string; value: Value }[]>`
        select v.user_id, v.pitch_id, v.value from public.votes v join public.pitches p on p.id = v.pitch_id
         where v.plan_id = ${params.planId} and p.status = 'active' order by v.cast_at`;
    });
    return { votes: rows };
  }),

  planTotals: handler("planTotals", async ({ deps, user, params }) => {
    // Membership is checked as the caller; the totals carry counts only.
    await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
    });
    const [t] = await deps.db.service(user.userId, (tx) => tx<{ payload: { planId: string; pitches: unknown[]; voters: number } }[]>`
      select private.plan_totals_payload(${params.planId}::uuid) as payload`);
    return {
      totals: t!.payload as never,
      realtime: { topic: `plan:${params.planId}`, private: true as const, events: ["totals", "status"] as ("totals" | "status")[] },
    };
  }),

  lockPlan: handler("lockPlan", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireMember(tx, row.id, user.userId);
      requireOpen(row);
      await evaluatePlan(tx, row.id, { trigger: "organiser", by: user.userId });
    });
    return readResult(deps, params.planId, user.userId);
  }),

  getResult: handler("getResult", ({ deps, user, params }) => readResult(deps, params.planId, user.userId)),

  confirmResult: handler("confirmResult", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireOrganiser(tx, row, user.userId);
      const [r] = await tx<{ id: string; needs: boolean; confirmed: boolean }[]>`
        select id, coalesce((score_parts ->> 'needsOrganiserConfirm')::boolean, false) as needs,
               organiser_confirmed_at is not null as confirmed
          from public.plan_results where plan_id = ${row.id} order by created_at desc limit 1`;
      if (!r || row.status !== "locked") throw notFound("No decision to confirm.");
      if (!r.needs) throw new ApiError(409, "conflict", "This decision doesn't need your confirmation.");
      if (r.confirmed) return;
      await tx`update public.plan_results set organiser_confirmed_at = now(), updated_at = now() where id = ${r.id}`;
      await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
               values (${row.id}, 'system', 'confirmed', 'The organiser confirmed the pick.')`;
    });
    return readResult(deps, params.planId, user.userId);
  }),

  pickOtherWinner: handler("pickOtherWinner", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireOrganiser(tx, row, user.userId);
      const [r] = await tx<{ id: string; tieBreak: string | null; tie: string[] | null; picked: boolean; how: string }[]>`
        select id, tie_break, locked_how as how,
               (select array_agg(x) from jsonb_array_elements_text(score_parts -> 'tiePitchIds') x) as tie,
               picked_other_at is not null as picked
          from public.plan_results where plan_id = ${row.id} order by created_at desc limit 1`;
      if (!r || row.status !== "locked") throw notFound("No decision to change.");
      // Only a coin flip between two places leaves the choice to the organiser (docs/product/04).
      if (r.tieBreak !== "coin_flip" || (r.tie?.length ?? 0) !== 2 || r.picked) throw new ApiError(409, "conflict", "There's no coin-flip tie to change.");
      // Votes are closed since the lock, so the engine gives the same result; then its own pickOther
      // rebuilds the winner, reasons, summary and tie message.
      const { state, result, targetToPitch } = await decideNow(tx, row.id, r.how === "extension");
      if (result.tie?.decidedBy !== "coin_flip") throw new ApiError(409, "conflict", "There's no coin-flip tie to change.");
      const picked = pickOther(result, state.plan, user.userId);
      const pub = publicResult(picked, targetToPitch);
      await tx`update public.plan_results set winning_pitch_id = ${pub.winningPitchId}, runner_up_ids = ${pub.runnerUpIds},
                 score_parts = ${tx.json(storedParts(pub) as never)}, reasons = ${tx.json(pub.reasons)}, picked_other_at = now(), updated_at = now()
                where id = ${r.id}`;
      await tx`update public.plans set decided_pitch_id = ${pub.winningPitchId}, state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
      await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
               values (${row.id}, 'system', 'picked_other', ${pub.summary ?? "It was a tie. The organiser picked the other place."})`;
    });
    return readResult(deps, params.planId, user.userId);
  }),

  reopenPlan: handler("reopenPlan", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireOrganiser(tx, row, user.userId);
      if (row.status !== "locked") throw new ApiError(409, "plan_closed", "Only a decided Plan that isn't booked yet can be opened again.");
      const [t] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
      const start = (row.aStart ?? row.wStart)?.getTime() ?? Infinity;
      let deadline = body.deadline ? Date.parse(body.deadline) : Math.min(t!.now + 3600_000, start);
      if (deadline > start) deadline = start;
      if (deadline <= t!.now + 60_000) throw new ApiError(400, "bad_request", "The new deadline must be at least a minute from now, before the time starts.");
      // Everyone votes again: the old votes decided the old result and would lock it again at once.
      await tx`delete from public.votes where plan_id = ${row.id}`;
      await tx`update public.plans set status = 'voting', decided_pitch_id = null, extended = false, deadline = ${new Date(deadline)},
                 settings = settings || '{"custom_deadline": true}'::jsonb, state_version = state_version + 1, updated_at = now()
               where id = ${row.id}`;
      await scheduleTimers(tx, await loadPlanState(tx, row.id, { forUpdate: true }));
      await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
               values (${row.id}, 'system', 'reopened', 'The organiser opened the Plan again. Pitch and vote before the new deadline.')`;
      await tx`insert into public.notifications (user_id, type, payload)
               select user_id, 'plan_reopened', ${tx.json({ planId: row.id })} from public.plan_members
                where plan_id = ${row.id} and join_approved and state <> 'out' and user_id <> ${user.userId}`;
    });
    return readPlanView(deps, params.planId, user.userId);
  }),
};

/** The latest result, read as a member under the policy. Group-level parts only. */
async function readResult(deps: Deps, planId: string, userId: string) {
  // While the Plan is open (also after a re-open) there is no decision to show.
  const [p] = await deps.db.asUser(userId, (tx) => tx<{ status: string }[]>`select status from public.plans where id = ${planId}`);
  if (!p) throw notFound("No such Plan.");
  if (["draft", "gathering", "voting"].includes(p.status)) throw notFound("No decision yet.");
  const [r] = await deps.db.asUser(userId, (tx) => tx<{
    winningPitchId: string | null; runnerUpIds: string[]; scoreParts: Record<string, unknown>; reasons: string[];
    lockedHow: "all_voted" | "deadline" | "organiser" | "extension"; tieBreak: string | null; engineVersion: string; createdAt: Date;
    organiserConfirmedAt: Date | null; pickedOtherAt: Date | null;
  }[]>`
    select winning_pitch_id, runner_up_ids, score_parts, reasons, locked_how, tie_break, engine_version, created_at,
           organiser_confirmed_at, picked_other_at
      from public.plan_results where plan_id = ${planId} order by created_at desc limit 1`);
  if (!r) throw notFound("No decision yet.");
  const sp = r.scoreParts as {
    status?: string; summary?: string | null; help?: string | null; needsOrganiserConfirm?: boolean; scores?: unknown[];
    tieMessage?: string | null; tiePitchIds?: string[];
  };
  return {
    result: {
      planId,
      status: (sp.status ?? "decided") as never,
      winningPitchId: r.winningPitchId,
      runnerUpIds: r.runnerUpIds,
      reasons: r.reasons,
      summary: sp.summary ?? null,
      help: sp.help ?? null,
      lockedHow: r.lockedHow,
      tieBreak: r.tieBreak,
      tieMessage: sp.tieMessage ?? null,
      canPickOther: r.tieBreak === "coin_flip" && !r.pickedOtherAt && (sp.tiePitchIds?.length ?? 0) === 2,
      needsOrganiserConfirm: sp.needsOrganiserConfirm === true,
      organiserConfirmed: r.organiserConfirmedAt !== null,
      scores: (sp.scores ?? []) as never,
      engineVersion: r.engineVersion,
      lockedAt: isoReq(r.createdAt),
    },
  };
}
