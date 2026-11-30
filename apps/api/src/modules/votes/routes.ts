import { isoReq } from "../../lib/db";
import { ApiError, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { lockPlanRow } from "../plans/engine";
import { evaluatePlan } from "../plans/lock";
import { requireMember, requireOpen } from "../plans/read";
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
};

/** The latest result, read as a member under the policy. Group-level parts only. */
async function readResult(deps: Parameters<typeof voteHandlers.getResult & object>[0]["deps"], planId: string, userId: string) {
  const [r] = await deps.db.asUser(userId, (tx) => tx<{
    winningPitchId: string | null; runnerUpIds: string[]; scoreParts: Record<string, unknown>; reasons: string[];
    lockedHow: "all_voted" | "deadline" | "organiser" | "extension"; tieBreak: string | null; engineVersion: string; createdAt: Date;
  }[]>`
    select winning_pitch_id, runner_up_ids, score_parts, reasons, locked_how, tie_break, engine_version, created_at
      from public.plan_results where plan_id = ${planId} order by created_at desc limit 1`);
  if (!r) throw notFound("No decision yet.");
  const sp = r.scoreParts as { status?: string; summary?: string | null; help?: string | null; needsOrganiserConfirm?: boolean; scores?: unknown[] };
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
      needsOrganiserConfirm: sp.needsOrganiserConfirm === true,
      scores: (sp.scores ?? []) as never,
      engineVersion: r.engineVersion,
      lockedAt: isoReq(r.createdAt),
    },
  };
}
