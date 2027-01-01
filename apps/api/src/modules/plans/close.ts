/**
 * Cancel (T12) and "Re-open the vote" (T10) on a Plan, and the "keep or cancel?" question
 * (plan/12 sections 2.5 and 2.7).
 *
 * Group-loop Plans only get the new rules. An older (B09) Plan is cancelled as before, and its
 * re-open stays in modules/votes/routes.ts. For a booking the organiser made, nothing here goes to the
 * venue: they get the text to send. A request of the booking agent gets its closing note from the agent.
 *
 * Lock order, as in the booking routes: the Plan row first, then its bookings.
 */
import { effectiveDeadline, v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import { bookingsLeftBehind } from "../bookings/agent/handover";
import { cancelText, changeBooking, COLUMNS, FINAL_STATES, isSelfRoute, type BookingRow } from "../bookings/self/routes";
import { CALL_OFF_ON_ITS_PAGE } from "../parties/off";
import { isLoop, loadPlanState, lockPlanRow, OPEN_STATUSES, type PlanRow } from "./engine";
import { isIDecide, noVoteHere } from "./i-decide-state";
import { scheduleTimers } from "./lock";
import { loadLoop, repickCloseAtFor, scheduleLoopTimers, settleLoop, storeFreshCutoff } from "./loop";
import { requireOrganiser } from "./read";
import { takeOutBlockedBy } from "./take-out";
import { lapseOpenAsks } from "./timers";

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
export async function liveBookings(tx: Tx, planId: string): Promise<BookingRow[]> {
  return tx<BookingRow[]>`
    select ${COLUMNS(tx)} from public.bookings
     where plan_id = ${planId} and (state = 'confirmed' or state not in ${tx(FINAL_STATES as unknown as string[])})
     order by created_at, id for update`;
}

/** An agent or desk booking: its cancel sheet and tap are G8's. */
const bookingSheet = () =>
  new ApiError(409, "conflict", "The booking assistant has this booking. Cancelling it goes through the booking sheet.");

/** The booking agent's own timers and the demo venue's answers (`bookings/agent/jobs.ts`). */
const AGENT_TIMERS = ["booking_agent", "demo_venue_delivery"];

/**
 * Stops every pending timer of the Plan and of its bookings, whatever the kind. When the vote is opened
 * again ("replaced"), a request the venue may still answer stays open, so the booking agent's timers stay
 * too: its hard stop is what ends the request and tells the venue. The agent asks the plan before it acts.
 * After a cancel only the note that tells a venue the table is not needed goes on: its own timer, and word that it arrived.
 */
async function stopAllTimers(tx: Tx, planId: string, result: "cancelled" | "replaced"): Promise<void> {
  await tx`update public.job_timers set fired_at = now(), result = ${result}, updated_at = now()
            where fired_at is null
              and not (${result === "replaced"} and kind = any(${AGENT_TIMERS}::text[]))
              and not (kind = any(${AGENT_TIMERS}::text[]) and exists (
                select 1 from public.bookings b, lateral (select b.agent_memory #>> '{closingNote,action,key}' as key) note
                 where b.id = job_timers.target_id and note.key is not null
                   and (job_timers.payload #>> '{delivery,key}' = note.key or exists (
                     select 1 from jsonb_array_elements(b.agent_memory -> 'timers') t
                      where t ->> 'id' = job_timers.payload ->> 'timerId' and t ->> 'key' = note.key))))
              and (target_id = ${planId} or target_id in (select id from public.bookings where plan_id = ${planId}))`;
}

/**
 * The plan's open desk requests (a hold, or a change to a table) are dropped: after a cancel, a
 * re-open or a move to another day nobody should still be asked to act on a table that is gone.
 */
export async function dropDeskRequests(tx: Tx, planId: string): Promise<void> {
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
  // A party's guests are not plan members, so this would tell none of them: only `cancelParty` ends a party.
  if (row.kind === "party") throw new ApiError(409, "conflict", CALL_OFF_ON_ITS_PAGE);
  if (END_STATES.includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is already closed.");

  if (!isLoop(row)) {
    await tx`update public.plans set status = 'cancelled', settings = settings || ${tx.json(calledOff(row.status, false))}::jsonb,
               state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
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
  await tx`update public.plans set status = 'cancelled', settings = settings || ${tx.json(calledOff(row.status, live.length > 0))}::jsonb,
             state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
  await stopAllTimers(tx, row.id, "cancelled");
  // A request with no answer yet, or one that failed, is still open: it is closed now, and the venue is told if it has it.
  await bookingsLeftBehind(tx, row.id);
  await lapseOpenAsks(tx, row.id);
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
  noVoteHere(row);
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
  await lapseOpenAsks(tx, row.id);
  await dropDeskRequests(tx, row.id);
  if (!KEEP_VOTES_ON_REOPEN) await tx`delete from public.votes where plan_id = ${row.id}`;
  await tx`update public.plans set status = 'voting', decided_pitch_id = null, lock_reason = null, repick_close_at = null,
             extended = false, deadline = ${cutoff === null ? null : new Date(cutoff)},
             settings = settings || ${tx.json({ custom_deadline: cutoff !== null, reopened_at: new Date(now).toISOString() })}::jsonb,
             state_version = state_version + 1, updated_at = now()
           where id = ${row.id}`;
  // The new vote has its own half-time and last-hour reminders. The once-an-hour limit on the
  // organiser's own nudge ("manual") stays.
  await tx`delete from public.plan_reminders_sent where plan_id = ${row.id} and slot in ('half_time', 'hour_before')`;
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

// ---------------------------------------------------------------------------------------------
// "Bring it back" (F17): Undo right after calling a Plan off, and "Bring it back" later.
// ---------------------------------------------------------------------------------------------

/** What a cancel keeps in `plans.settings.called_off`, so the Plan can be brought back. */
type CalledOff = {
  /** The status the Plan had when it was called off. */
  from: string;
  /** The cancel ended a booking. It stays ended: the venue may already have the message. */
  bookingCancelled: boolean;
};

function calledOff(from: string, bookingCancelled: boolean): { called_off: CalledOff } {
  return { called_off: { from, bookingCancelled } };
}

/** An open Plan that comes back gets a cutoff at least this far ahead, so nothing fires at once. */
const MIN_RESTORE_CUTOFF_MS = 20 * 60_000;
const DECIDED = ["locked", "booking", "booked"];

export interface Restored {
  /** The status it had when it was called off. */
  from: string;
  /** The status it has now. */
  to: string;
  /** It was booking or booked: it comes back decided, and the venue booking stays cancelled. */
  bookingStaysCancelled: boolean;
}

/**
 * The organiser brings a Plan they called off back. The same route serves the few-second Undo and
 * "Bring it back" later.
 *
 * Only the organiser, only a Plan (not a party) they called off, and only before its time. It
 * returns to the stage it was in, with its members, places and votes. A booking the cancel ended
 * stays ended, so a Plan that was booking or booked comes back decided and not booked. Timers and an
 * open Plan's cutoff are rebuilt in the future, so nothing fires at once. Everyone who was told it
 * was off is told it is back on. A Plan cancelled before this change (no `called_off` kept) comes
 * back to voting. The caller runs this in one transaction; the Plan row lock makes a double tap safe.
 */
export async function restorePlan(tx: Tx, planId: string, userId: string): Promise<Restored> {
  const row = await lockPlanRow(tx, planId, true);
  if (row.kind !== "plan") throw new ApiError(409, "conflict", "A party that was called off stays off. Start a new one.");
  // A Plan emptied by its last member leaving has no organiser: nobody can bring it back.
  if (!row.organiserId) throw new ApiError(403, "forbidden", "Only the organiser can bring this Plan back.");
  await requireOrganiser(tx, row, userId);
  if (row.status !== "cancelled") {
    throw new ApiError(409, "plan_closed", row.status === "expired" || row.status === "happened"
      ? "This Plan is over. Start a new one."
      : "This Plan is already on.");
  }
  const [clock] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  const now = clock!.now;
  const table = (row.aStart ?? row.wStart)?.getTime();
  if (table === undefined || table <= now + 60_000)
    throw new ApiError(409, "plan_closed", "Its time has passed, so it can't be brought back. Start a new one.");

  const kept = row.settings.called_off as Partial<CalledOff> | undefined;
  const from = typeof kept?.from === "string" ? kept.from : "voting";
  let to: string;
  if ((OPEN_STATUSES as readonly string[]).includes(from)) to = from;
  else if (DECIDED.includes(from)) {
    // A booking the cancel ended stays ended. An older Plan's cancel left its booking as it was, so
    // a booking still standing keeps the Plan booking or booked.
    const [standing] = await tx`select 1 from public.bookings
                                 where plan_id = ${row.id} and (state = 'confirmed' or state not in ${tx(FINAL_STATES as unknown as string[])}) limit 1`;
    to = standing ? from : "locked";
  } else to = "voting";
  const bookingStaysCancelled = kept?.bookingCancelled === true && to === "locked";

  const open = (OPEN_STATUSES as readonly string[]).includes(to);
  if (open) await freshCutoff(tx, row, now, table);
  await tx`update public.plans set status = ${to}, settings = settings - 'called_off',
             state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
  // Somebody the organiser blocked while the Plan was off does not come back with it.
  await takeOutBlockedBy(tx, row.id, userId);

  if (isLoop(row)) {
    if (open) await settleLoop(tx, row.id);
    else {
      const closeAt = await repickCloseAtFor(tx, row, now);
      await tx`update public.plans set repick_close_at = ${closeAt === null ? null : new Date(closeAt)} where id = ${row.id}`;
      await scheduleLoopTimers(tx, await loadLoop(tx, row.id, { forUpdate: true }));
    }
  } else if (open) {
    await scheduleTimers(tx, await loadPlanState(tx, row.id, { forUpdate: true }));
  }

  const line = bookingStaysCancelled
    ? "The organiser brought this Plan back. The venue booking stays cancelled: book again if you still want the table."
    : "The organiser brought this Plan back. It's on again.";
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
           values (${row.id}, 'lock', ${userId}, 'The organiser brought this Plan back.')`;
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body) values (${row.id}, 'system', 'restored', ${line})`;
  // The same people the cancel told: everyone let in but the organiser.
  await tx`insert into public.notifications (user_id, type, payload)
           select user_id, 'plan_restored', ${tx.json({ planId: row.id, bookingStaysCancelled })}
             from public.plan_members where plan_id = ${row.id} and join_approved and user_id <> ${userId}`;
  return { from, to, bookingStaysCancelled };
}

/**
 * An open Plan coming back keeps its cutoff when that is still at least 20 minutes ahead. Otherwise
 * the cutoff is one hour from now, and at least 15 minutes (K2) before its time starts, or half-way
 * there when it starts within 30 minutes. The one-off extension is given back.
 */
async function freshCutoff(tx: Tx, row: PlanRow, now: number, table: number): Promise<void> {
  let current: number | undefined;
  if (isLoop(row)) {
    const loop = await loadLoop(tx, row.id, { forUpdate: true });
    current = v2.cutoffOf(loop.plan);
  } else {
    current = effectiveDeadline((await loadPlanState(tx, row.id, { forUpdate: true })).plan);
  }
  if (current !== undefined && current >= now + MIN_RESTORE_CUTOFF_MS && current <= (v2.lastCutoff(now, table) ?? table)) return;
  if (isLoop(row) && (row.shape === "rsvp" || isIDecide(row))) return;
  await storeFreshCutoff(tx, row.id, now, table);
}
