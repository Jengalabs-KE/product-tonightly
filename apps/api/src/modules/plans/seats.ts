/**
 * T36, "Most people" and the line (plan/17 T36; prototype v3 `waitlist`).
 *
 * The organiser sets the most people for a plan. Once that many are going, anyone else who says
 * they are in waits in line. When someone drops out, the first in line is offered the seat and has
 * until the offer ends to take it (two hours, or until the plan starts if sooner, and never less
 * than 15 minutes). An offer nobody takes goes to the next person. The organiser sees the line.
 *
 * The database's seat guard (migration pt36_pt39) is the last word on the last seat: becoming "in"
 * locks the plan row and counts, and raises PT036 when there is no seat. Here we catch that and put
 * the person in line instead. Whatever frees a seat, the database queues a "plan.seats" job, and
 * the routes that free one also settle the line at once.
 */
import type { PlanSeats } from "@tonightly/contracts";
import { iso, type Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { enqueue } from "../../worker/queue";
import { queueNotification } from "../whatsapp/notify-lib";

export type Seater = { userId: string; guestId?: undefined } | { guestId: string; userId?: undefined };

export const CLOSED_STATUSES = ["cancelled", "expired", "happened"];

/** The seat guard's error: the plan has its most people going. */
export function isSeatsFull(e: unknown): boolean {
  return (e as { code?: string } | null)?.code === "PT036";
}

export const seatsFull = () =>
  new ApiError(409, "seats_full", "The plan has its most people going. Say you're in to wait in line for a seat.");

/**
 * Runs `fn` (a change that makes someone "in") inside a savepoint. True when it went through, false
 * when the seat guard said there is no seat (the change is undone, the transaction goes on).
 */
export async function takeSeatOr(tx: Tx, fn: (sp: Tx) => Promise<unknown>): Promise<boolean> {
  try {
    await tx.savepoint((sp) => fn(sp as unknown as Tx));
    return true;
  } catch (e) {
    if (isSeatsFull(e)) return false;
    throw e;
  }
}

/**
 * An organiser's change that makes someone "in" (adding or approving a guest). The organiser is not
 * put in line: with the most people going, they are told to raise the limit first.
 */
export async function organiserSeat(tx: Tx, fn: (sp: Tx) => Promise<unknown>): Promise<void> {
  if (!(await takeSeatOr(tx, fn)))
    throw new ApiError(409, "seats_full", "The plan has its most people going. Raise Most people first.");
}

const whoIs = (tx: Tx, who: Seater) =>
  who.userId !== undefined ? tx`l.user_id = ${who.userId}` : tx`l.guest_id = ${who.guestId!}`;

/**
 * Puts the person at the back of the line (or keeps their place) and says where they are, 1 first.
 * Saying they're in again after an offer ran out puts them back in the running. Someone who had said
 * "Can't go" is shown as invited while they wait, so the group does not read them as out and the
 * seat offer reaches them.
 */
export async function joinLine(tx: Tx, planId: string, who: Seater): Promise<number> {
  await tx`insert into public.plan_seat_line (plan_id, user_id, guest_id)
           values (${planId}, ${who.userId ?? null}, ${who.guestId ?? null}) on conflict do nothing`;
  await tx`update public.plan_seat_line l set lapsed_at = null, updated_at = now()
            where l.plan_id = ${planId} and l.lapsed_at is not null and ${whoIs(tx, who)}`;
  if (who.userId !== undefined)
    await tx`update public.plan_members set state = 'invited', updated_at = now()
              where plan_id = ${planId} and user_id = ${who.userId} and state = 'out'`;
  else
    await tx`update public.plan_guests set state = 'invited', updated_at = now()
              where plan_id = ${planId} and id = ${who.guestId!} and state = 'out'`;
  return (await positionOf(tx, planId, who))!.position;
}

/** The person's place in the line, or null when they are not in it. */
export async function positionOf(tx: Tx, planId: string, who: Seater): Promise<{ position: number; offerUntil: string | null } | null> {
  const [r] = await tx<{ position: number; until: Date | null }[]>`
    select (select count(*)::int from public.plan_seat_line o
             where o.plan_id = l.plan_id and (o.created_at, o.id) <= (l.created_at, l.id)) as position,
           case when l.offer_expires_at > now() then l.offer_expires_at end as until
      from public.plan_seat_line l where l.plan_id = ${planId} and ${whoIs(tx, who)}`;
  return r ? { position: r.position, offerUntil: iso(r.until) } : null;
}

/** Leaves the line (also turns down an offered seat). True when they were in it. */
export async function leaveLine(tx: Tx, planId: string, who: Seater): Promise<boolean> {
  const gone = await tx`delete from public.plan_seat_line l where l.plan_id = ${planId} and ${whoIs(tx, who)} returning l.id`;
  return gone.length > 0;
}

/**
 * Takes the seat offered to this person. The plan row must be locked by the caller. 409 when no
 * seat is offered to them now (never offered, or the offer ran out).
 */
export async function takeOfferedSeat(tx: Tx, planId: string, who: Seater): Promise<void> {
  const mine = await positionOf(tx, planId, who);
  if (!mine?.offerUntil) throw new ApiError(409, "conflict", "No seat is offered to you right now. You keep your place in line.");
  if (who.userId !== undefined) {
    await tx`update public.plan_members set state = 'in', answered_at = coalesce(answered_at, now()), updated_at = now()
              where plan_id = ${planId} and user_id = ${who.userId}`;
  } else {
    await tx`update public.plan_guests set state = 'in', answered_at = now(), updated_at = now()
              where plan_id = ${planId} and id = ${who.guestId!}`;
  }
}

/** People going now: approved members and guests who are in. */
export async function goingCount(tx: Tx, planId: string): Promise<number> {
  const [n] = await tx<{ n: number }[]>`
    select (select count(*) from public.plan_members m where m.plan_id = ${planId} and m.join_approved and m.state = 'in')::int
         + (select count(*) from public.plan_guests g where g.plan_id = ${planId} and g.join_approved and g.state = 'in')::int as n`;
  return n!.n;
}

/**
 * Settles the line: an offer that ran out sends its person to the back of the line, offers every free
 * seat to the next people in line, tells members they have a seat to take, and books the next check
 * for when the first open offer ends. A closed plan's line is cleared. Safe to run any time.
 */
export async function settleSeats(tx: Tx, planId: string): Promise<{ offered: number; lapsed: number }> {
  const [p] = await tx<{ status: string; seatLimit: number | null }[]>`
    select status, seat_limit from public.plans where id = ${planId} for update`;
  if (!p) return { offered: 0, lapsed: 0 };
  if (CLOSED_STATUSES.includes(p.status)) {
    await tx`delete from public.plan_seat_line where plan_id = ${planId}`;
    return { offered: 0, lapsed: 0 };
  }
  // An offer nobody took goes to the next person; its person goes to the back of the line, so a
  // message held by quiet hours never costs them their place. They are offered nothing more (and hold
  // nothing) until they say they're in again (joinLine), so nobody is offered the same seat on a loop.
  const lapsed = await tx`update public.plan_seat_line set offered_at = null, offer_expires_at = null, lapsed_at = now(),
                                 created_at = now(), updated_at = now()
                           where plan_id = ${planId} and offer_expires_at <= now() returning id`;
  if (p.seatLimit === null) {
    // No limit any more: everyone still waiting who said they're in takes a seat (the guard clears the line).
    await tx`update public.plan_members m set state = 'in', answered_at = coalesce(answered_at, now()), updated_at = now()
               from public.plan_seat_line l
              where l.plan_id = ${planId} and l.lapsed_at is null and m.plan_id = l.plan_id and m.user_id = l.user_id and m.join_approved`;
    await tx`update public.plan_guests g set state = 'in', answered_at = now(), updated_at = now()
               from public.plan_seat_line l
              where l.plan_id = ${planId} and l.lapsed_at is null and g.plan_id = l.plan_id and g.id = l.guest_id and g.join_approved`;
    await tx`delete from public.plan_seat_line where plan_id = ${planId}`;
    return { offered: 0, lapsed: lapsed.length };
  }
  const [held] = await tx<{ offers: number }[]>`
    select count(*)::int as offers from public.plan_seat_line where plan_id = ${planId} and offered_at is not null`;
  const free = p.seatLimit - (await goingCount(tx, planId)) - held!.offers;
  let offered: { userId: string | null; until: Date }[] = [];
  if (free > 0) {
    offered = await tx<{ userId: string | null; until: Date }[]>`
      update public.plan_seat_line l set offered_at = now(), updated_at = now(),
             offer_expires_at = greatest(now() + interval '15 minutes', least(now() + interval '2 hours',
               coalesce((select lower(coalesce(x.agreed_window, x.proposed_window)) from public.plans x where x.id = l.plan_id),
                        now() + interval '2 hours')))
       where l.id in (select id from public.plan_seat_line where plan_id = ${planId} and offered_at is null and lapsed_at is null
                       order by created_at, id limit ${free})
      returning l.user_id, l.offer_expires_at as until`;
    for (const o of offered) {
      if (o.userId)
        await queueNotification(tx, {
          userId: o.userId,
          type: "plan_seat_offer",
          payload: { planId, until: o.until.toISOString(), expiresAt: o.until.toISOString() },
          dedupeKey: `plan_seat_offer:${planId}:${o.userId}:${o.until.toISOString()}`,
        });
    }
    if (offered.length > 0)
      await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
               values (${planId}, 'system', 'seat_offered', ${offered.length === 1 ? "A seat came free. The first in line was offered it." : `${offered.length} seats came free. The first in line were offered them.`})`;
  }
  const [next] = await tx<{ at: Date | null }[]>`
    select min(offer_expires_at) as at from public.plan_seat_line where plan_id = ${planId} and offered_at is not null`;
  if (next?.at) await enqueue(tx, "plan.seats", { planId }, { runAt: next.at, dedupeKey: `plan.seats:${planId}:${next.at.toISOString()}`, priority: 1 });
  return { offered: offered.length, lapsed: lapsed.length };
}

/**
 * "Most people" as the caller sees it. The organiser gets the line with first names; everyone else
 * gets the counts and their own place. Null when there is no limit and nobody waits.
 */
export async function seatsView(tx: Tx, planId: string, callerId: string, organiserId: string | null): Promise<PlanSeats | null> {
  const [p] = await tx<{ seatLimit: number | null; status: string }[]>`
    select seat_limit, status from public.plans where id = ${planId}`;
  if (!p || CLOSED_STATUSES.includes(p.status)) return null;
  const line = await tx<{ kind: "member" | "guest"; id: string; firstName: string | null; until: Date | null }[]>`
    select case when l.user_id is not null then 'member' else 'guest' end as kind, coalesce(l.user_id, l.guest_id) as id,
           case when l.user_id is null or not private.is_blocked_between(l.user_id, ${callerId}::uuid)
                then coalesce(u.first_name, g.first_name) end as first_name,
           case when l.offer_expires_at > now() then l.offer_expires_at end as until
      from public.plan_seat_line l
      left join public.users u on u.id = l.user_id
      left join public.plan_guests g on g.id = l.guest_id
     where l.plan_id = ${planId} order by l.created_at, l.id`;
  if (p.seatLimit === null && line.length === 0) return null;
  const entries = line.map((l, i) => ({ kind: l.kind, id: l.id, firstName: l.firstName, position: i + 1, offerUntil: iso(l.until) }));
  const mine = entries.find((e) => e.kind === "member" && e.id === callerId);
  return {
    limit: p.seatLimit,
    going: await goingCount(tx, planId),
    waiting: line.length,
    you: mine ? { position: mine.position, offerUntil: mine.offerUntil } : null,
    line: callerId === organiserId ? entries : null,
  };
}

/**
 * The organiser sets or takes off "Most people". Never below the people already going (nobody is
 * bumped). More room offers the free seats to the line at once.
 */
export async function setSeatLimit(tx: Tx, planId: string, limit: number | null, maxMembers: number): Promise<void> {
  // Same lock as the seat guard, so nobody takes a seat between the count and the change.
  await tx`select 1 from public.plans where id = ${planId} for update`;
  if (limit !== null) {
    if (limit > maxMembers) throw new ApiError(400, "bad_request", `A plan has at most ${maxMembers} people.`);
    const going = await goingCount(tx, planId);
    const [o] = await tx<{ offers: number }[]>`
      select count(*)::int as offers from public.plan_seat_line
       where plan_id = ${planId} and offer_expires_at > now()`;
    const held = going + o!.offers;
    if (limit < held) {
      const why = o!.offers > 0 ? `${going} people are going and ${o!.offers} seats are offered.` : `${going} people are already going.`;
      throw new ApiError(409, "conflict", `${why} Set ${held} or more.`);
    }
  }
  await tx`update public.plans set seat_limit = ${limit}, updated_at = now() where id = ${planId}`;
  await settleSeats(tx, planId);
}
