/**
 * "Ask for another place" on a locked plan (plan/12 1.8; G3 part plg3s2b).
 *
 * A friend who is in, and whose pick did not win (or one of the other grounds the engine knows),
 * asks the organiser for another place: a reason chip and at most one preferred place. Only the
 * organiser and co-organiser see the asks; the asker reads their own. The organiser can Keep (this
 * file); Swap, Quick re-pick and Pick another are plg3s3's and `repickLoop`'s. An ask nobody answers
 * lapses at K17 (30 minutes, or K16 if sooner) and the decision stays. The answer to your own ask is
 * a notification outside the message cap (plan/12 1.7).
 *
 * Who may ask, and when, comes from the engine (`v2.repickEligibility`); the API adds what the
 * engine does not know: the person's membership, "Deposit paid", one ask per person (the unique
 * index would also catch a free ask), a place that does not exist, and the co-organiser. Every
 * refusal is a plain-English 4xx here, never a database error: the G2 guard
 * (`g2_repick_ask_guard`) stays as the last line.
 *
 * Every function runs with the service key; the plan row is locked first, so two asks at once
 * cannot both be the second.
 */
import { scoreAll, v2 } from "@tonightly/huddle-engine";
import type { RepickAsk, RepickAskGroup, RepickReason } from "@tonightly/contracts";
import { refuseAdultTarget } from "../../lib/age";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { isLoop, lockPlanRow, type PlanRow } from "./engine";
import { bookingFacts, loadLoop, repickCloseAtFor, type Loop } from "./loop";
import { requireMember } from "./read";

/** Asks made within this long of the first of a group show as one (plan/12 1.8). */
export const ASK_GROUP_WINDOW_MS = 15 * 60_000;

const DECIDED_LIVE = ["locked", "booking", "booked"];

interface AskRow {
  id: string;
  userId: string | null;
  guestId: string | null;
  reasonChip: RepickReason;
  preferredPlaceId: string | null;
  status: RepickAsk["status"];
  free: boolean;
  closedAt: Date | null;
  createdAt: Date;
  firstName: string | null;
}

/** With a reader, the name of somebody on the other side of a block with them is left out. */
async function askRows(tx: Tx, planId: string, reader: string | null = null): Promise<AskRow[]> {
  return tx<AskRow[]>`
    select a.id, a.user_id, a.guest_id, a.reason_chip, a.preferred_place_id, a.status, a.free, a.closed_at, a.created_at,
           case when a.user_id is null or ${reader}::uuid is null or not private.is_blocked_between(a.user_id, ${reader}::uuid)
                then coalesce(u.first_name, g.first_name) end as first_name
      from public.plan_repick_asks a
      left join public.users u on u.id = a.user_id
      left join public.plan_guests g on g.plan_id = a.plan_id and g.id = a.guest_id
     where a.plan_id = ${planId} order by a.created_at, a.id`;
}

function askOut(a: AskRow, withName: boolean): RepickAsk {
  return {
    id: a.id,
    status: a.status,
    reason: a.reasonChip,
    placeId: a.preferredPlaceId,
    free: a.free,
    firstName: withName ? (a.firstName ?? "Someone") : null,
    createdAt: isoReq(a.createdAt),
    closedAt: iso(a.closedAt),
  };
}

/**
 * Asks within 15 minutes of the first ask of a group show as one. The oldest ask starts a group; the
 * next ask that is more than 15 minutes after that start begins the next one. Input in any order.
 */
export function groupAsks<T extends { id: string; createdAt: number }>(asks: T[]): T[][] {
  const sorted = [...asks].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const groups: T[][] = [];
  for (const a of sorted) {
    const cur = groups[groups.length - 1];
    if (cur && a.createdAt - cur[0]!.createdAt <= ASK_GROUP_WINDOW_MS) cur.push(a);
    else groups.push([a]);
  }
  return groups;
}

function groupOut(rows: AskRow[]): RepickAskGroup[] {
  return groupAsks(rows.map((r) => ({ id: r.id, createdAt: r.createdAt.getTime(), row: r }))).map((g) => {
    const asks = g.map((x) => x.row);
    return {
      askIds: asks.map((a) => a.id),
      count: asks.length,
      status: asks.some((a) => a.status === "open") ? "open" : asks[asks.length - 1]!.status,
      reasons: [...new Set(asks.map((a) => a.reasonChip))],
      placeIds: [...new Set(asks.map((a) => a.preferredPlaceId).filter((p): p is string => p !== null))],
      firstAt: isoReq(asks[0]!.createdAt),
    };
  });
}

/** What the engine's refusals say to the person, with the status each one carries. */
function refusal(reason: v2.AskRefusal): ApiError {
  switch (reason) {
    case "not_in":
      return new ApiError(409, "conflict", "Say you're in first, then you can ask for another place.");
    case "organiser":
      return new ApiError(403, "forbidden", "You're the organiser, so you can change the place yourself with Pick another.");
    case "rsvp_plan":
      return new ApiError(409, "conflict", "An RSVP plan has one place. There's nothing to ask for.");
    case "asks_off":
      return new ApiError(409, "conflict", "The organiser turned off asks for another place on this plan.");
    case "not_locked":
      return new ApiError(409, "conflict", "You can ask once the plan is decided.");
    case "too_late":
      return new ApiError(409, "conflict", "It's too late to ask for another place. The plan is close to the time.");
    case "already_asked":
      return new ApiError(409, "conflict", "You've already asked for another place on this plan.");
    case "plan_limit":
      return new ApiError(409, "conflict", "This plan already has two asks for another place.");
    case "no_ground":
      return new ApiError(409, "conflict", "You can ask when your pick didn't win, you passed on the winner, or the place doesn't fit your needs.");
  }
}

/**
 * A late joiner's profile limit: they joined after the lock and the place the plan locked on breaks
 * their own limit (scored with only their profile). Their ask is free and outside the two per plan.
 */
function lateJoinerLimit(loop: Loop, userId: string, lockedAt: number | undefined): boolean {
  const { state } = loop;
  if (lockedAt === undefined || !state.profiles || !state.places || !loop.row.decidedPitchId) return false;
  const mine = state.profiles.find((p) => p.id === userId);
  if (!mine || mine.joinedAt <= lockedAt) return false;
  const winner = state.poolRows.find((p) => p.id === loop.row.decidedPitchId);
  if (!winner) return false;
  const scored = scoreAll({
    plan: state.plan,
    members: [mine],
    places: state.places,
    pitches: state.pool,
    votes: [],
    now: state.now,
    config: v2.V2_FIT_CONFIG,
  });
  return scored.scores.some((s) => s.placeId === winner.targetId && !s.eligible);
}

/**
 * K17, when one ask is due: 30 minutes after it, or at K16 if sooner. K16 comes as every close time
 * known (the live one and the one stored on the plan); the soonest counts. `createAsk` (the timer) and
 * `lapseAsks` (the worker) both use this, so they cannot disagree.
 */
export function askDueAt(createdAt: number, ...closes: (number | null | undefined)[]): number {
  const known = closes.filter((c): c is number => typeof c === "number");
  return known.length > 0 ? v2.k17AskLapsesAt(createdAt, Math.min(...known)) : createdAt + v2.K.K17.afterAskMs;
}

/**
 * What the worker does with a plan's open asks at `now`: those due lapse; for the rest it says when
 * the next one is due (`nextDueAt`), so a timer can be kept for it. Pure.
 */
export function planAskLapse(
  open: { id: string; createdAt: number }[],
  now: number,
  closes: (number | null | undefined)[],
): { lapseIds: string[]; nextDueAt: number | null } {
  const lapseIds: string[] = [];
  let nextDueAt: number | null = null;
  for (const a of open) {
    const due = askDueAt(a.createdAt, ...closes);
    if (due <= now) lapseIds.push(a.id);
    else if (nextDueAt === null || due < nextDueAt) nextDueAt = due;
  }
  return { lapseIds, nextDueAt };
}

/** A friend asks for another place (T18). */
export async function createAsk(
  tx: Tx,
  planId: string,
  userId: string,
  body: { reason: RepickReason; placeId?: string | undefined },
): Promise<RepickAsk> {
  const row = await lockPlanRow(tx, planId, true);
  const me = await requireMember(tx, row.id, userId);
  if (!isLoop(row)) throw bad("Asking for another place is for group-loop Plans only.");
  const loop = await loadLoop(tx, planId, { forUpdate: true });
  const now = loop.state.now;
  const decided = DECIDED_LIVE.includes(row.status);

  // What the engine does not know (the order puts the clearest message first).
  if (row.shape === "rsvp") throw refusal("rsvp_plan");
  if (userId === row.organiserId) throw refusal("organiser");
  if (userId === row.coOrganiserId) throw forbidden("You're a co-organiser, so you can change the place yourself with Pick another.");
  if (me.state !== "in") throw refusal("not_in");
  if (!decided || !loop.row.decidedPitchId) throw refusal("not_locked");
  const facts = await bookingFacts(tx, planId);
  if (facts.depositPaid) {
    throw new ApiError(409, "conflict", "A deposit is marked paid for this table, so the place can't be changed by an ask now.");
  }
  if (loop.repickCloseAt !== null && now >= loop.repickCloseAt) throw refusal("too_late");

  const asks = await askRows(tx, planId);
  // One ask per person per plan, free or not (the unique index holds this too).
  if (asks.some((a) => a.userId === userId)) throw refusal("already_asked");

  const person = loop.input.people.find((p) => p.id === userId);
  const suggested = loop.state.poolRows.filter((p) => p.pitchedBy === userId && !p.byTilly).map((p) => p.id);
  const lockedAt = loop.plan.lockedAt;
  const eligibility = v2.repickEligibility({
    plan: loop.plan,
    person,
    now,
    tableConfirmed: facts.confirmed,
    asks: asks.map((a) => ({ personId: (a.userId ?? a.guestId)!, at: a.createdAt.getTime(), ...(a.free ? { free: true } : {}) })),
    winnerPlaceId: loop.row.decidedPitchId,
    votes: loop.input.votes,
    suggested,
    ...(lateJoinerLimit(loop, userId, lockedAt) ? { lateJoinerLimit: true } : {}),
  });
  if (!eligibility.eligible) throw refusal(eligibility.reason);

  if (body.placeId) {
    const [place] = await tx<{ id: string }[]>`select id from public.places where id = ${body.placeId} and private.place_is_live(id)`;
    if (!place) throw notFound("No such place.");
    await refuseAdultTarget(tx, userId, { placeId: body.placeId });
  }

  const [made] = await tx<{ id: string; createdAt: Date }[]>`
    insert into public.plan_repick_asks (plan_id, user_id, reason_chip, preferred_place_id, free)
    values (${planId}, ${userId}, ${body.reason}, ${body.placeId ?? null}, ${eligibility.free})
    returning id, created_at`;

  // K17: this ask lapses 30 minutes after it, or at K16 if sooner. One timer per ask, on the plan.
  const [stored] = await tx<{ closeAt: Date | null }[]>`select repick_close_at as close_at from public.plans where id = ${planId}`;
  const due = askDueAt(made!.createdAt.getTime(), eligibility.closeAt, loop.repickCloseAt, stored?.closeAt?.getTime());
  await tx`insert into public.job_timers (kind, target_id, due_at)
           values ('repick_ask_lapse', ${planId}, ${new Date(due)})`;

  // The organiser and co-organiser see it in the app; asks within 15 minutes of each other tell once.
  const recent = asks.some((a) => made!.createdAt.getTime() - a.createdAt.getTime() <= ASK_GROUP_WINDOW_MS);
  if (!recent) {
    const hosts = [...new Set([row.organiserId, row.coOrganiserId].filter((h): h is string => !!h))];
    for (const host of hosts) {
      const [b] = await tx<{ blocked: boolean }[]>`select private.is_blocked_between(${host}::uuid, ${userId}::uuid) as blocked`;
      if (b!.blocked) continue; // still in their list, without the name
      await tx`insert into public.notifications (user_id, type, payload)
               values (${host}, 'plan_repick_ask', ${tx.json({ planId })})`;
    }
  }
  const [mine] = await askRowsOf(tx, planId, made!.id);
  return askOut(mine!, false);
}

async function askRowsOf(tx: Tx, planId: string, askId: string, reader: string | null = null): Promise<AskRow[]> {
  return (await askRows(tx, planId, reader)).filter((a) => a.id === askId);
}

/** The asks of a plan: all of them (and the groups) for the organiser and co-organiser, else the caller's own. */
export async function listAsks(tx: Tx, planId: string, userId: string) {
  const row = await lockPlanRow(tx, planId, false);
  await requireMember(tx, row.id, userId);
  if (!isLoop(row)) throw bad("Asking for another place is for group-loop Plans only.");
  const host = userId === row.organiserId || userId === row.coOrganiserId;
  const all = await askRows(tx, planId, userId);
  const [p] = await tx<{ asksOn: boolean; closeAt: Date | null }[]>`
    select repick_asks_on as asks_on, repick_close_at as close_at from public.plans where id = ${planId}`;
  const visible = host ? all : all.filter((a) => a.userId === userId);
  return {
    asks: visible.map((a) => askOut(a, host)),
    groups: host ? groupOut(visible) : [],
    closeAt: iso(p?.closeAt ?? null),
    asksOn: p?.asksOn !== false,
  };
}

/**
 * Keep (T19 by the organiser): the decision stays. The ask closes as `kept`, and so do the asks
 * shown with it as one; each asker who is a member gets the answer, outside the message cap.
 */
export async function keepAsk(tx: Tx, planId: string, askId: string, by: string): Promise<RepickAsk> {
  const row = await lockPlanRow(tx, planId, true);
  await requireMember(tx, row.id, by);
  if (!isLoop(row)) throw bad("Asking for another place is for group-loop Plans only.");
  if (by !== row.organiserId && by !== row.coOrganiserId) throw forbidden("Only the organiser or co-organiser can answer an ask.");
  const all = await askRows(tx, planId);
  const ask = all.find((a) => a.id === askId);
  if (!ask) throw notFound("No such ask on this Plan.");
  if (ask.status !== "open") throw new ApiError(409, "conflict", "That ask is already closed.");
  if (!DECIDED_LIVE.includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is not decided, or it is closed.");

  const group = groupAsks(all.map((a) => ({ id: a.id, createdAt: a.createdAt.getTime(), row: a }))).find((g) => g.some((x) => x.id === askId))!;
  const ids = group.map((x) => x.row).filter((a) => a.status === "open");
  const closed = await tx<{ id: string; userId: string | null }[]>`
    update public.plan_repick_asks set status = 'kept', closed_at = now(), updated_at = now()
     where plan_id = ${planId} and status = 'open' and id = any(${ids.map((a) => a.id)}::uuid[]) returning id, user_id`;
  for (const a of closed) {
    if (!a.userId) continue;
    // "The organiser answered your ask" is about one person's act, so it does not cross a block. The ask itself shows as closed.
    await tx`insert into public.notifications (user_id, type, payload)
             select ${a.userId}, 'plan_repick_answer', ${tx.json({ planId, askId: a.id, answer: "kept" })}
              where not private.is_blocked_between(${a.userId}::uuid, ${by}::uuid)`;
  }
  const [stillOpen] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.plan_repick_asks where plan_id = ${planId} and status = 'open'`;
  if (stillOpen!.n === 0) {
    await tx`update public.job_timers set fired_at = now(), result = 'closed', updated_at = now()
              where target_id = ${planId} and kind = 'repick_ask_lapse' and fired_at is null`;
  }
  const [kept] = await askRowsOf(tx, planId, askId, by);
  return askOut(kept!, true);
}

/**
 * K17, from the worker: the plan's open asks that are due lapse (30 minutes after the ask, or K16
 * if sooner). The timer is per ask and carries the plan's id; a timer for an ask that was answered,
 * or for a plan that is gone, does nothing.
 */
export async function lapseAsks(tx: Tx, planId: string): Promise<Record<string, unknown>> {
  let row: PlanRow;
  try {
    row = await lockPlanRow(tx, planId, true);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { action: "gone" };
    throw e;
  }
  // Same close time as createAsk: the soonest of the live K16 and the K16 stored at the lock.
  const [clock] = await tx<{ now: Date; closeAt: Date | null }[]>`
    select now() as now, (select repick_close_at from public.plans where id = ${row.id}) as close_at`;
  const now = clock!.now.getTime();
  const live = await repickCloseAtFor(tx, row, now);
  const open = (await askRows(tx, row.id)).filter((a) => a.status === "open");
  const plan = planAskLapse(open.map((a) => ({ id: a.id, createdAt: a.createdAt.getTime() })), now, [live, clock!.closeAt?.getTime()]);

  let lapsed = 0;
  if (plan.lapseIds.length > 0) {
    const done = await tx<{ id: string }[]>`
      update public.plan_repick_asks set status = 'lapsed', closed_at = now(), updated_at = now()
       where plan_id = ${row.id} and status = 'open' and id = any(${plan.lapseIds}::uuid[]) returning id`;
    lapsed = done.length;
  }
  // Every ask still open keeps a timer that will come due: one unfired timer at or before the next due
  // time covers it (it lapses what is due and puts the next timer back). Never a duplicate.
  let rearmed = false;
  if (plan.nextDueAt !== null) {
    const [covered] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.job_timers
       where target_id = ${row.id} and kind = 'repick_ask_lapse' and fired_at is null and due_at <= ${new Date(plan.nextDueAt)}`;
    if (covered!.n === 0) {
      await tx`insert into public.job_timers (kind, target_id, due_at) values ('repick_ask_lapse', ${row.id}, ${new Date(plan.nextDueAt)})`;
      rearmed = true;
    }
  }
  return { action: lapsed > 0 ? "lapsed" : "none_due", lapsed, ...(rearmed ? { rearmed: true } : {}) };
}

export const repickAskHandlers: Handlers = {
  createRepickAsk: handler("createRepickAsk", async ({ deps, user, params, body }) => {
    const ask = await deps.db.service(user.userId, (tx) => createAsk(tx, params.planId, user.userId, body));
    return { ask };
  }),

  listRepickAsks: handler("listRepickAsks", ({ deps, user, params }) =>
    deps.db.service(user.userId, (tx) => listAsks(tx, params.planId, user.userId))),

  keepRepickAsk: handler("keepRepickAsk", async ({ deps, user, params }) => {
    const ask = await deps.db.service(user.userId, (tx) => keepAsk(tx, params.planId, params.askId, user.userId));
    return { ask };
  }),
};
