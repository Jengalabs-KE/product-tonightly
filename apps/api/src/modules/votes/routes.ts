import { lastClose } from "@tonightly/huddle-engine";
import { isoReq } from "../../lib/db";
import { ApiError, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import type { Deps } from "../../deps";
import { reopenLoop } from "../plans/close";
import { locksOf, quietFor } from "../plans/decided-by";
import { isLoop, loadPlanState, lockPlanRow, pitchGone, type PlanRow } from "../plans/engine";
import { requireSeen, sayItsOn } from "../plans/i-decide";
import { isIDecide, requireToldTime } from "../plans/i-decide-state";
import { evaluatePlan, scheduleTimers } from "../plans/lock";
import { requireVoteOpen } from "../plans/flow";
import { lockOnLeader, repickLoop, requireLoopOpen } from "../plans/loop";
import type { Tx } from "../../lib/db";

interface StoredParts {
  tiePitchIds?: string[];
  inCount?: number;
  scores?: { pitchId: string; rank: number; votes: { love: number; in: number } }[];
  [k: string]: unknown;
}
import { readPlanView, requireMember, requireOpen, requireOrganiser, votesHiddenFor } from "../plans/read";
import { queueLateCheck, queueLockCheck } from "../plans/routes";
import { joinLine, takeSeatOr } from "../plans/seats";

type Value = "love" | "in" | "maybe" | "pass";
type Via = "list" | "swipe" | "whatsapp";
/** What a stored vote can say: a guest's vote that moved to the member keeps `guest_page`. */
type StoredVia = Via | "guest_page";
type Kind = "pick" | "vote" | "repick";

/**
 * A vote on a group-loop Plan (plan/12 1.0, 04 steps 4 and 5). Simple mode: an In is the person's
 * one pick (kind `pick`), and a new pick replaces the old one. The open vote: In, Maybe or Pass
 * (kind `vote`) on each place; a vote on a place the person picked replaces that pick, so nobody is
 * counted twice. A pick is also the "I'm in". After the lock no vote is taken.
 */
async function castLoopVote(tx: Tx, row: PlanRow, userId: string, pitchId: string, value: Value, via: Via, rev?: number) {
  const m = await requireMember(tx, row.id, userId);
  requireLoopOpen(row);
  // plan/25: the phone app's vote screen answers an "I decide" plan too, so it keeps the rules of setMyState.
  await requireToldTime(tx, row);
  if (isIDecide(row)) requireSeen(row, rev);
  if (m.state === "out") throw new ApiError(409, "plan_closed", "You said you can't make it. Say you're in to vote.");
  if (row.shape === "rsvp" || row.shape === "pick_time") throw new ApiError(409, "conflict", "This plan has one place: just say you're in.");
  await requireVoteOpen(tx, row);
  const [pitch] = await tx<{ id: string }[]>`
    select id from public.pitches where id = ${pitchId} and plan_id = ${row.id} and status = 'active'
       and not ${pitchGone(tx, "pitches")}`;
  if (!pitch) throw notFound("No such place in this Plan.");
  let kind: Kind;
  if (row.mode === "simple") {
    if (value !== "in") throw new ApiError(409, "conflict", "In Simple mode you pick the place that works for you.");
    kind = "pick";
    await tx`delete from public.votes where plan_id = ${row.id} and user_id = ${userId} and kind = 'pick' and pitch_id <> ${pitchId}`;
  } else {
    if (value === "love") throw new ApiError(400, "bad_request", "Vote In, Maybe or Pass.");
    kind = "vote";
  }
  if (m.state !== "in") {
    // T36: with the most people going the vote still counts; the person waits in line for a seat.
    const seated = await takeSeatOr(tx, (sp) => sp`update public.plan_members set state = 'in', answered_at = coalesce(answered_at, now()), updated_at = now()
              where plan_id = ${row.id} and user_id = ${userId}`);
    if (!seated) await joinLine(tx, row.id, { userId });
  }
  // plan/25: a yes after a change of time or place is a new answer.
  if (isIDecide(row)) await tx`update public.plan_members set answered_at = clock_timestamp() where plan_id = ${row.id} and user_id = ${userId} and state = 'in'`;
  const [v] = await tx<{ pitchId: string; value: Value; via: Via; castAt: Date; kind: Kind }[]>`
    insert into public.votes (pitch_id, user_id, plan_id, value, via, cast_at, kind)
    values (${pitchId}, ${userId}, ${row.id}, ${value}, ${via}, now(), ${kind})
    on conflict (pitch_id, user_id) where kind in ('pick', 'vote') do update set value = excluded.value, via = excluded.via, kind = excluded.kind,
      cast_at = now(), updated_at = now()
    returning pitch_id, value, via, cast_at, kind`;
  // After the vote closed with no place that could win, this vote can make one win.
  await queueLateCheck(tx, row.id);
  return { vote: { ...v!, castAt: isoReq(v!.castAt) }, downgradedPitchId: null };
}

export const voteHandlers: Handlers = {
  castVote: handler("castVote", async ({ deps, user, params, body }) => {
    return deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      if (isLoop(row)) return castLoopVote(tx, row, user.userId, params.pitchId, body.value, body.via, body.rev);
      const m = await requireMember(tx, row.id, user.userId);
      requireOpen(row);
      if (m.state === "out") throw new ApiError(409, "plan_closed", "You said you can't make it. Say you're in to vote.");
      const [pitch] = await tx<{ id: string }[]>`
        select id from public.pitches where id = ${params.pitchId} and plan_id = ${row.id} and status = 'active'
           and not ${pitchGone(tx, "pitches")}`;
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
        on conflict (pitch_id, user_id) where kind in ('pick', 'vote') do update set value = excluded.value, via = excluded.via, cast_at = now(), updated_at = now()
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
      // A Pass taken back can let a place win again. On an older Plan it completes no vote.
      if (isLoop(row)) await queueLateCheck(tx, row.id);
    });
    return { ok: true as const };
  }),

  /** Your own votes, read as you: the policy shows nobody else's. */
  myVotes: handler("myVotes", async ({ deps, user, params }) => {
    const rows = await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
      return tx<{ pitchId: string; value: Value; via: StoredVia; castAt: Date; kind: Kind }[]>`
        select pitch_id, value, via, cast_at, kind from public.votes where plan_id = ${params.planId} and user_id = ${user.userId}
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
      // T39: hidden until the vote closes, except from the organiser (the policy says the same).
      const [h] = await tx<{ hidden: boolean }[]>`select private.plan_votes_hidden(${params.planId}::uuid) as hidden`;
      const [o] = await tx<{ mine: boolean }[]>`select private.is_plan_organiser(${params.planId}::uuid) as mine`;
      if (h!.hidden && !o!.mine) throw new ApiError(403, "votes_are_private", "Votes are hidden until the vote closes.");
      return tx<{ userId: string; pitchId: string; value: Value }[]>`
        select v.user_id, v.pitch_id, v.value from public.votes v join public.pitches p on p.id = v.pitch_id
         where v.plan_id = ${params.planId} and p.status = 'active'
           and v.user_id is not null -- a guest from the plan link has no account: their votes count in the totals only
         order by v.cast_at`;
    });
    return { votes: rows };
  }),

  planTotals: handler("planTotals", async ({ deps, user, params }) => {
    // Membership is checked as the caller; the totals carry counts only.
    await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
    });
    const totals = await deps.db.service(user.userId, async (tx) => {
      // T39: while votes are hidden, members get no counts; the organiser gets them.
      const row = await lockPlanRow(tx, params.planId, false);
      if (votesHiddenFor(row, user.userId)) return { planId: params.planId, pitches: [], voters: 0, hidden: true };
      // GD-10: until the plan is decided, no counts until the caller has voted, the organiser too.
      // A plan cancelled or expired is not decided (the same statuses the screens use).
      if (!["locked", "booking", "booked", "happened"].includes(row.status)) {
        const [mine] = await tx`select 1 from public.votes where plan_id = ${params.planId} and user_id = ${user.userId} limit 1`;
        if (!mine) return { planId: params.planId, pitches: [], voters: 0 };
      }
      const [t] = await tx<{ payload: { planId: string; pitches: unknown[]; voters: number } }[]>`
        select private.plan_totals_payload(${params.planId}::uuid) as payload`;
      return t!.payload;
    });
    return {
      totals: totals as never,
      realtime: { topic: `plan:${params.planId}`, private: true as const, events: ["totals", "status"] as ("totals" | "status")[] },
    };
  }),

  lockPlan: handler("lockPlan", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireMember(tx, row.id, user.userId);
      // Group loop: "Lock on X now?" Yes (organiser or co-organiser; no quorum, GD-2).
      if (isIDecide(row)) return sayItsOn(tx, row.id, user.userId);
      if (isLoop(row)) return lockOnLeader(tx, row.id, user.userId);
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
      if (isLoop(row)) {
        // Group loop: Swap to the runner-up (T20). "Pick another" names the place on PATCH /plans/:planId.
        await requireMember(tx, row.id, user.userId);
        return repickLoop(tx, row.id, user.userId);
      }
      await requireOrganiser(tx, row, user.userId);
      const [r] = await tx<{ id: string; winner: string | null; tieBreak: string | null; picked: boolean; runnerUps: string[]; parts: StoredParts }[]>`
        select id, winning_pitch_id as winner, tie_break, runner_up_ids as runner_ups, score_parts as parts,
               picked_other_at is not null as picked
          from public.plan_results where plan_id = ${row.id} order by created_at desc limit 1`;
      if (!r || row.status !== "locked") throw notFound("No decision to change.");
      const tie = r.parts.tiePitchIds ?? [];
      const other = tie.find((t) => t !== r.winner);
      // Only a coin flip between two places leaves the choice to the organiser (docs/product/04).
      if (r.tieBreak !== "coin_flip" || tie.length !== 2 || !other || !r.winner || r.picked)
        throw new ApiError(409, "conflict", "There's no coin-flip tie to change.");
      // The stored decision is the one everyone saw: swap the two tied places in it. The engine is
      // not run again, because who is in may have changed since the lock.
      const scores = (r.parts.scores ?? []).map((sc) =>
        sc.pitchId === other ? { ...sc, rank: 1 } : sc.pitchId === r.winner ? { ...sc, rank: 2 } : sc,
      ).sort((a, b) => a.rank - b.rank);
      const [t] = await tx<{ name: string; gone: boolean }[]>`
        select coalesce(p.name, e.title, a.title) as name,
               ${pitchGone(tx, "x")} as gone
          from public.pitches x
          left join public.places p on p.id = x.place_id left join public.events e on e.id = x.event_id
          left join public.activities a on a.id = x.activity_id and private.activity_is_listed(a.id)
          where x.id = ${other}`;
      // One taken down since the lock cannot become the winner.
      if (t?.gone) throw new ApiError(409, "conflict", "The other place isn't listed any more.");
      const v = (r.parts.scores ?? []).find((sc) => sc.pitchId === other)?.votes;
      const yes = (v?.love ?? 0) + (v?.in ?? 0);
      const inCount = r.parts.inCount ?? yes;
      const summary = `${t?.name ?? "The other place"} won. The organiser picked it after a tie; ${yes} of ${inCount} said yes.`;
      const parts = { ...r.parts, scores, summary, tieMessage: "It was a tie; the organiser picked" };
      const runnerUps = [r.winner, ...r.runnerUps.filter((x) => x !== other && x !== r.winner)].slice(0, 2);
      await tx`update public.plan_results set winning_pitch_id = ${other}, runner_up_ids = ${runnerUps},
                 score_parts = ${tx.json(parts as never)}, reasons = ${tx.json(["The organiser picked it after a tie"])},
                 picked_other_at = now(), updated_at = now()
                where id = ${r.id}`;
      await tx`update public.plans set decided_pitch_id = ${other}, state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
      await tx`insert into public.plan_messages (plan_id, author_kind, kind, body) values (${row.id}, 'system', 'picked_other', ${summary})`;
    });
    return readResult(deps, params.planId, user.userId);
  }),

  reopenPlan: handler("reopenPlan", async ({ deps, user, params, body }) => {
    const toSend = await deps.db.service(user.userId, async (tx) => {
      const row = await lockPlanRow(tx, params.planId, true);
      await requireOrganiser(tx, row, user.userId);
      // Group loop: its own re-open (plan/12 T10). The rest of this handler is the older flow.
      if (isLoop(row)) return reopenLoop(tx, row, user.userId, body.deadline);
      if (row.status !== "locked") throw new ApiError(409, "plan_closed", "Only a decided Plan that isn't booked yet can be opened again.");
      const [t] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
      const start = (row.aStart ?? row.wStart)?.getTime() ?? Infinity;
      let deadline = body.deadline ? Date.parse(body.deadline) : Math.min(t!.now + 3600_000, start);
      // It leaves the Plan time to decide before it starts.
      deadline = Math.min(deadline, lastClose(t!.now, start) ?? start);
      if (deadline <= t!.now + 60_000) throw new ApiError(400, "bad_request", "The new deadline must be at least a minute from now, before the time starts.");
      // Everyone votes again: the old votes decided the old result and would lock it again at once.
      await tx`delete from public.votes where plan_id = ${row.id}`;
      await tx`update public.plans set status = 'voting', decided_pitch_id = null, extended = false, deadline = ${new Date(deadline)},
                 settings = settings || ${tx.json({ custom_deadline: true, reopened_at: new Date(t!.now).toISOString() })}::jsonb,
                 state_version = state_version + 1, updated_at = now()
               where id = ${row.id}`;
      await scheduleTimers(tx, await loadPlanState(tx, row.id, { forUpdate: true }));
      await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
               values (${row.id}, 'system', 'reopened', 'The organiser opened the Plan again. Pitch and vote before the new deadline.')`;
      await tx`insert into public.notifications (user_id, type, payload)
               select user_id, 'plan_reopened', ${tx.json({ planId: row.id })} from public.plan_members
                where plan_id = ${row.id} and join_approved and state <> 'out' and user_id <> ${user.userId}`;
      return undefined;
    });
    const view = await readPlanView(deps, params.planId, user.userId);
    return toSend ? { ...view, toSend } : view;
  }),
};

/** How this reader reads the words of a result: without the name of a person across a block who decided it. */
async function sayTo(deps: Deps, planId: string, userId: string, resultId: string): Promise<(line: string) => string> {
  return deps.db.service(userId, async (tx) => {
    const quiet = await quietFor(tx, planId, userId);
    if (!quiet) return (line: string) => line;
    const lock = (await locksOf(tx, planId, "plan_results", [resultId])).get(resultId);
    return (line: string) => quiet(line, lock?.code ?? null, lock?.by ?? null);
  });
}

/** The latest result, read as a member under the policy. Group-level parts only. */
async function readResult(deps: Deps, planId: string, userId: string) {
  // While the Plan is open (also after a re-open) there is no decision to show.
  const [p] = await deps.db.asUser(userId, (tx) => tx<{ status: string }[]>`select status from public.plans where id = ${planId}`);
  if (!p) throw notFound("No such Plan.");
  if (["draft", "gathering", "voting"].includes(p.status)) throw notFound("No decision yet.");
  const [r] = await deps.db.asUser(userId, (tx) => tx<{
    id: string; winningPitchId: string | null; runnerUpIds: string[]; scoreParts: Record<string, unknown>; reasons: string[];
    lockedHow: "all_voted" | "deadline" | "organiser" | "extension"; tieBreak: string | null; engineVersion: string; createdAt: Date;
    organiserConfirmedAt: Date | null; pickedOtherAt: Date | null;
    lockReason: string | null; why: { code?: string; line?: string }; counts: { pitches?: { pitchId: string; in: number; maybe: number; pass: number; picks: number }[] };
  }[]>`
    select id, winning_pitch_id, runner_up_ids, score_parts, reasons, locked_how, tie_break, engine_version, created_at,
           organiser_confirmed_at, picked_other_at, lock_reason, why, counts
      from public.plan_results where plan_id = ${planId} order by created_at desc limit 1`);
  if (!r) throw notFound("No decision yet.");
  const said = await sayTo(deps, planId, userId, r.id);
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
      reasons: r.reasons.map(said),
      summary: sp.summary ? said(sp.summary) : null,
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
      lockReason: (r.lockReason ?? null) as never,
      why: r.why?.code && r.why.line ? { code: r.why.code, line: said(r.why.line) } : null,
      ...(r.counts?.pitches ? { counts: r.counts.pitches } : {}),
    },
  };
}
