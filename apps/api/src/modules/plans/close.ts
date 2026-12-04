/**
 * Cancel (T12) and "Re-open the vote" (T10) on a Plan, and the "keep or cancel?" question
 * (plan/12 sections 2.5 and 2.7).
 *
 * Group-loop Plans only get the new rules. An older (B09) Plan is cancelled as before, and its
 * re-open stays in modules/votes/routes.ts. Nothing here sends anything to a venue.
 *
 * Lock order, as in the booking routes: the Plan row first, then its bookings.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import { cancelText, changeBooking, COLUMNS, FINAL_STATES, isSelfRoute, type BookingRow } from "../bookings/self/routes";
import { isLoop, lockPlanRow, type PlanRow } from "./engine";
import { loadLoop, settleLoop } from "./loop";
import { requireOrganiser } from "./read";

/** Decision D4 is open: on "Re-open the vote" the old votes stay. `false` clears them. */
export const KEEP_VOTES_ON_REOPEN: boolean = true;

/** A re-opened Plan keeps the K1 rule's cutoff only if it is at least this far ahead. */
const MIN_RULE_CUTOFF_MS = 20 * 60_000;

const END_STATES = ["cancelled", "expired", "happened"];

/** What the organiser sends a venue themselves after a cancel (self route). */
export interface ToSend {
  bookingId: string;
  placeId: string;
  messageToSend: string;
}

/** The Plan's bookings that still hold something with a venue: any live attempt, or a confirmed table. */
async function liveBookings(tx: Tx, planId: string): Promise<BookingRow[]> {
  return tx<BookingRow[]>`
    select ${COLUMNS(tx)} from public.bookings
     where plan_id = ${planId} and (state = 'confirmed' or state not in ${tx(FINAL_STATES as unknown as string[])})
     order by created_at, id for update`;
}

/** An agent or desk booking: its cancel sheet and tap are G8's. */
const bookingSheet = () =>
  new ApiError(409, "conflict", "The booking assistant has this booking. Cancelling it goes through the booking sheet.");

/** Stops every pending timer of the Plan and of its bookings, whatever the kind. */
async function stopAllTimers(tx: Tx, planId: string, result: "cancelled" | "replaced"): Promise<void> {
  await tx`update public.job_timers set fired_at = now(), result = ${result}, updated_at = now()
            where fired_at is null
              and (target_id = ${planId} or target_id in (select id from public.bookings where plan_id = ${planId}))`;
}

/**
 * The plan's open desk requests (a hold, or a change to a table) are dropped: after a cancel or a
 * re-open nobody should still be asked to act on a table that is gone.
 */
async function dropDeskRequests(tx: Tx, planId: string): Promise<void> {
  await tx`update public.booking_desk_requests set status = 'dropped', updated_at = now()
            where plan_id = ${planId} and status = 'open'`;
}

async function announceCancel(tx: Tx, planId: string, by: string): Promise<void> {
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body) values (${planId}, 'system', 'cancelled', 'The organiser called this Plan off.')`;
  await tx`insert into public.notifications (user_id, type, payload)
           select user_id, 'plan_cancelled', ${tx.json({ planId })} from public.plan_members
            where plan_id = ${planId} and join_approved and user_id <> ${by}`;
}

/**
 * The organiser calls the Plan off. On a group-loop Plan this returns the texts to send for its
 * self-route bookings (none for a walk-in); on an older Plan it returns undefined.
 */
export async function closePlan(tx: Tx, planId: string, userId: string): Promise<ToSend[] | undefined> {
  const row = await lockPlanRow(tx, planId, true);
  await requireOrganiser(tx, row, userId);
  if (END_STATES.includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is already closed.");

  if (!isLoop(row)) {
    await tx`update public.plans set status = 'cancelled', state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
    await tx`update public.job_timers set fired_at = now(), result = 'cancelled', updated_at = now()
              where target_id = ${row.id} and kind in ('plan_deadline', 'plan_nudge') and fired_at is null`;
    await announceCancel(tx, row.id, userId);
    return undefined;
  }

  const [arrived] = await tx`select 1 from public.bookings where plan_id = ${row.id} and arrived_at is not null limit 1`;
  if (arrived) throw new ApiError(409, "plan_closed", "You have checked in. This Plan can't be cancelled now.");
  const live = await liveBookings(tx, row.id);
  if (live.some((b) => !isSelfRoute(b.route))) throw bookingSheet();

  const toSend: ToSend[] = [];
  for (const b of live) {
    await changeBooking(tx, b, { state: "cancelled_by_user", awaitingApproval: null, approvalReasons: null }, "cancelled");
    if (b.route !== "walk_in")
      toSend.push({ bookingId: b.id, placeId: b.placeId, messageToSend: cancelText(b, row.timeZone ?? "Africa/Nairobi") });
  }
  await tx`update public.plans set status = 'cancelled', state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
  await stopAllTimers(tx, row.id, "cancelled");
  await dropDeskRequests(tx, row.id);
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
           values (${row.id}, 'cancel', ${userId}, 'The organiser called this Plan off.')`;
  await announceCancel(tx, row.id, userId);
  return toSend;
}

/**
 * "Re-open the vote" (T10) on a group-loop Plan: locked back to open, with no decided place or lock
 * reason, a cutoff in the future and fresh K1 and K2 timers. The caller has locked the Plan row and
 * checked that this is the organiser.
 *
 * With no deadline asked, the K1 rule sets the cutoff; when that time has passed or is too near, the
 * cutoff is one hour from now, never after the table time.
 */
export async function reopenLoop(tx: Tx, row: PlanRow, userId: string, askedDeadline?: string): Promise<ToSend[]> {
  if (row.shape === "rsvp") throw new ApiError(409, "conflict", "This plan has one place and no vote. Cancel it or start a new one.");
  const booked = () =>
    new ApiError(409, "plan_closed", "There is a booking on this Plan. Cancel the booking first, then open the vote again.");
  if (row.status === "booking") throw booked();
  if (row.status !== "locked" && row.status !== "booked") throw new ApiError(409, "plan_closed", "Only a decided Plan can be opened again.");
  // A locked Plan can still have a live booking (one waiting for the organiser's OK).
  const live = await liveBookings(tx, row.id);
  if (live.some((b) => !isSelfRoute(b.route))) throw bookingSheet();
  // Chosen on purpose: a locked Plan whose booking is still a draft (waiting for the organiser's OK)
  // keeps this refusal and changes nothing; the message says what to do. A booked Plan's confirmed
  // table is ended for the organiser below, because there the table exists with the venue.
  if (row.status === "locked" && live.length > 0) throw booked();
  if (row.status === "booked") {
    const [arrived] = await tx`select 1 from public.bookings where plan_id = ${row.id} and arrived_at is not null limit 1`;
    if (arrived) throw new ApiError(409, "plan_closed", "You have checked in. This Plan can't be opened again now.");
  }
  // Same end as a cancel: the booking is cancelled with its log row, and the text goes back to the
  // organiser to send. Nothing goes to the venue. A walk-in has no text.
  const toSend: ToSend[] = [];
  for (const b of live) {
    await changeBooking(tx, b, { state: "cancelled_by_user", awaitingApproval: null, approvalReasons: null }, "cancelled");
    if (b.route !== "walk_in")
      toSend.push({ bookingId: b.id, placeId: b.placeId, messageToSend: cancelText(b, row.timeZone ?? "Africa/Nairobi") });
  }

  const loop = await loadLoop(tx, row.id, { forUpdate: true });
  const now = loop.state.now;
  const table = loop.plan.tableTime;
  const unset = { ...loop.plan };
  delete unset.cutoffOverride;
  const rule = v2.cutoffOf(unset);
  /** Null: the K1 rule's cutoff, which `settleLoop` stores. */
  let cutoff: number | null = null;
  // K2 (the lock) comes after the cutoff, so the cutoff leaves room for it before the table time.
  const latest = table - v2.k2LockAt(0);
  if (askedDeadline !== undefined) cutoff = Math.min(Date.parse(askedDeadline), latest);
  else if (rule === undefined || rule < now + MIN_RULE_CUTOFF_MS || rule > latest) cutoff = Math.min(now + 3600_000, latest);
  // Known limit: an asked deadline later than `latest` is moved earlier to `latest`, without a word.
  if (cutoff !== null && cutoff <= now + 60_000) {
    if (askedDeadline === undefined || latest <= now + 60_000) throw bad("The table is too soon to open the vote again.");
    throw bad("The new deadline must be at least a minute from now, before the time starts.");
  }

  await stopAllTimers(tx, row.id, "replaced");
  await dropDeskRequests(tx, row.id);
  if (!KEEP_VOTES_ON_REOPEN) await tx`delete from public.votes where plan_id = ${row.id}`;
  await tx`update public.plans set status = 'voting', decided_pitch_id = null, lock_reason = null, repick_close_at = null,
             extended = false, deadline = ${cutoff === null ? null : new Date(cutoff)},
             settings = settings || ${tx.json({ custom_deadline: cutoff !== null })}::jsonb,
             state_version = state_version + 1, updated_at = now()
           where id = ${row.id}`;
  await settleLoop(tx, row.id);
  // plan_changes has no "reopen" value: this is a change of the lock.
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
           values (${row.id}, 'lock', ${userId}, 'The organiser opened the vote again.')`;
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
           values (${row.id}, 'system', 'reopened', 'The organiser opened the vote again. Vote before the new deadline.')`;
  await tx`insert into public.notifications (user_id, type, payload)
           select user_id, 'plan_reopened', ${tx.json({ planId: row.id })} from public.plan_members
            where plan_id = ${row.id} and join_approved and state <> 'out' and user_id <> ${userId}`;
  return toSend;
}

/**
 * Everyone but the organiser is out: a line on the Plan asks "keep or cancel?" (plan/12 2.7). There
 * is no push, and nothing is cancelled by itself. Asked once; asked again only if someone new joined
 * after the last time and is out too. The caller holds the Plan row lock.
 *
 * TODO: this is a chat line every member sees. The type `plan_keep_or_cancel` exists (plg3n1);
 * send it from here and clear `later` in services/notify/src/catalogue.ts.
 */
export async function askKeepOrCancel(tx: Tx, row: PlanRow): Promise<void> {
  if (!isLoop(row) || !row.organiserId || END_STATES.includes(row.status)) return;
  await tx`
    with others as (
      select state, created_at from public.plan_members
       where plan_id = ${row.id} and join_approved and user_id <> ${row.organiserId}
      union all
      select state, created_at from public.plan_guests where plan_id = ${row.id} and join_approved
    )
    insert into public.plan_messages (plan_id, author_kind, kind, body)
    select ${row.id}, 'system', 'keep_or_cancel', 'Everyone else is out. Organiser: keep this Plan, or cancel it?'
     where exists (select 1 from others)
       and not exists (select 1 from others where state <> 'out')
       and not exists (select 1 from public.plan_messages m
                        where m.plan_id = ${row.id} and m.kind = 'keep_or_cancel'
                          and m.created_at > (select max(created_at) from others))`;
}
