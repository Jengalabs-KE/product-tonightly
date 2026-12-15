/**
 * "Move to another day" (plan/12 T13, part plg3m1b).
 *
 * The organiser gives a group-loop Plan a new date and window. People are asked In or Out again;
 * the places and votes stay. A booking is never moved or cancelled silently (plan/12 2.5):
 *
 *   - no live booking: the Plan moves at once;
 *   - a live self-route booking (call or message): the first call changes nothing and returns the
 *     text the organiser sends to the venue themselves. The second call says what the venue
 *     answered. "yes" moves the Plan and the booking together; "no" changes nothing;
 *   - an agent booking, a hold, a walk-in, a booking waiting for the organiser's OK, or a booking
 *     that is checked in: refused, nothing changes (G8 owns the agent route and the hold).
 *
 * Nothing is sent to a venue from here: the text is returned for the organiser to send.
 *
 * Needs no schema change: the new date and window are the Plan's own columns, "asked" is the
 * `invited` state, and the booking moves through G4's `changeBooking`, which writes the log row.
 */
import type { z } from "zod";
import type { MovePlanBody } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { changeBooking, FINAL_STATES, scheduleSelfChecks, stopSelfChecks, type BookingRow } from "../bookings/self/routes";
import { dropDeskRequests } from "./close";
import { isLoop, isOpen, lockPlanRow, type PlanRow } from "./engine";
import { requireSameTime } from "./from-item";
import { repickCloseAtFor, settleLoop } from "./loop";
import { readPlanView, requireOrganiser } from "./read";

type Body = z.infer<typeof MovePlanBody>;

const MAX_WINDOW_HOURS = 18;
const CLOSED = ["cancelled", "expired", "happened"];
const SELF_ROUTES = ["call_self", "self_whatsapp"];

export interface MoveResult {
  moved: boolean;
  messageToSend: string | null;
}

type LiveBooking = BookingRow & { intent: string };

/** "Sat 7 Dec, 8:00pm" in the city's time. */
function dayAndTime(at: Date, zone: string): string {
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short" }).format(at);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true })
    .format(at).replace(/\s/g, "").toLowerCase();
  return `${day}, ${time}`;
}

/** The text the organiser sends to the venue. The table name already on the booking is the only name in it. */
export function moveText(b: BookingRow, to: Date, zone: string): string {
  const from = b.confirmedSlot ?? b.requestedSlot;
  const name = b.tableName ? ` Name: ${b.tableName}.` : "";
  return `Hi, can we move our table for ${b.partySize} from ${dayAndTime(from, zone)} to ${dayAndTime(to, zone)}?${name} Ref ${b.code}. Thank you.`;
}

const SLOT_PAST_MS = 2 * 3600_000;
const SLOT_AHEAD_MS = 90 * 86_400_000;

/**
 * The booking's new table time: the new window's start plus the table's old distance from the old
 * window's start, kept inside the new window (a distance that does not fit gives the window's start).
 */
function newSlot(b: BookingRow, row: PlanRow, start: Date, end: Date): Date {
  const oldStart = row.aStart ?? row.wStart;
  const offset = oldStart ? (b.confirmedSlot ?? b.requestedSlot).getTime() - oldStart.getTime() : 0;
  const at = start.getTime() + offset;
  return offset > 0 && at < end.getTime() ? new Date(at) : start;
}

/** The calendar date of an instant in the city's time zone, as YYYY-MM-DD. */
function localDate(at: Date, zone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** "Fri 7:30pm–10:00pm" in the city's time (same words as the plan card). */
function windowWords(start: Date, end: Date, zone: string): string {
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short" }).format(start);
  const t = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(d).replace(" ", "").toLowerCase();
  return `${day} ${t(start)}–${t(end)}`;
}

async function dbNow(tx: Tx): Promise<number> {
  const [r] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  return r!.now;
}

/** The checks on the Plan itself. Everything here is read only. */
function checkPlan(row: PlanRow): void {
  if (!isLoop(row)) throw bad("Moving to another day is for group-loop Plans only.");
  if (CLOSED.includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is already closed. Start a new one.");
  if (!isOpen(row.status) && !["locked", "booking", "booked"].includes(row.status))
    throw new ApiError(409, "plan_closed", "This Plan can't move right now.");
  if (row.shape === "pick_time" || row.shape === "pick_both")
    throw new ApiError(409, "conflict", "A Plan with time choices can't move to another day yet. Start a new Plan for the new day.");
}

function checkWindow(w: Body["proposedWindow"], nowMs: number): void {
  const s = Date.parse(w.start);
  const e = Date.parse(w.end);
  if (e - s > MAX_WINDOW_HOURS * 3600_000) throw bad(`A time window can be at most ${MAX_WINDOW_HOURS} hours.`);
  if (e <= nowMs) throw bad("The time window is already over.");
}

/**
 * What the Plan's bookings say about moving: the one booking that can move, or a refusal in plain
 * words. A live booking is any state outside the final ones, and also a confirmed one.
 */
async function bookingForMove(tx: Tx, planId: string): Promise<LiveBooking | null> {
  const [arrived] = await tx<{ n: number }[]>`select count(*)::int as n from public.bookings where plan_id = ${planId} and arrived_at is not null`;
  if (arrived!.n > 0) throw new ApiError(409, "conflict", "You have checked in, so this Plan can't move.");
  const live = await tx<LiveBooking[]>`
    select * from public.bookings
     where plan_id = ${planId} and (state not in ${tx(FINAL_STATES as unknown as string[])} or state = 'confirmed')
     order by created_at desc, id for update`;
  if (live.length === 0) return null;
  for (const b of live) {
    if (b.awaitingApproval) throw new ApiError(409, "conflict", "A booking is waiting for your OK. Answer that first, then move the Plan.");
    if (b.intent === "hold" || b.state === "held")
      throw new ApiError(409, "conflict", "A table is on hold. Release the hold first, then move the Plan.");
    if (b.route === "walk_in") throw new ApiError(409, "conflict", "A walk-in is recorded. Cancel the walk-in first, then move the Plan.");
    if (!SELF_ROUTES.includes(b.route))
      throw new ApiError(409, "conflict", "The booking assistant has a booking on this Plan. Cancel it from its sheet first, then move the Plan.");
    if (b.state !== "handed_off" && b.state !== "confirmed")
      throw new ApiError(409, "conflict", "The booking is in a step that can't move. Cancel it first, then move the Plan.");
  }
  return live[0]!;
}

/**
 * Moves the Plan (or, with a live self booking, returns the text to send first). Runs in the
 * caller's transaction with the Plan row locked.
 */
export async function movePlan(tx: Tx, planId: string, by: string, body: Body): Promise<MoveResult> {
  const row = await lockPlanRow(tx, planId, true);
  // A stranger gets "no such Plan"; a member who is not the organiser (the co-organiser too) is refused.
  await requireOrganiser(tx, row, by);
  checkPlan(row);
  // pbp63: a plan made from an event stays on the event's date.
  requireSameTime(row, body.proposedWindow);
  const zone = row.timeZone ?? "Africa/Nairobi";
  const start = new Date(body.proposedWindow.start);
  const end = new Date(body.proposedWindow.end);
  checkWindow(body.proposedWindow, await dbNow(tx));
  if (body.planDate !== localDate(start, zone) && body.planDate !== start.toISOString().slice(0, 10))
    throw bad("The date must be the day the time window starts.");
  if (row.wStart && row.wEnd && row.wStart.getTime() === start.getTime() && row.wEnd.getTime() === end.getTime())
    throw bad("That is the time the Plan already has. Choose another day or time.");

  const booking = await bookingForMove(tx, planId);
  if (!booking && body.venueSaid !== undefined) throw bad("There is no booking, so there is no venue answer. Leave venueSaid out.");
  // The table keeps its place in the window (a table one hour after the start stays one hour after it).
  const slot = booking ? newSlot(booking, row, start, end) : start;
  if (booking) {
    // The same limits as a new self booking, whatever the venue said: 2 hours ago to 90 days ahead.
    const now = await dbNow(tx);
    if (slot.getTime() < now - SLOT_PAST_MS || slot.getTime() > now + SLOT_AHEAD_MS)
      throw bad("The table time must be from 2 hours ago to 90 days ahead.");
    if (body.venueSaid === undefined) return { moved: false, messageToSend: moveText(booking, slot, zone) };
    if (body.venueSaid === "no") return { moved: false, messageToSend: null };
  }

  // Move the booking first: it writes its own log row and keeps its state (the Plan keeps its status).
  if (booking) {
    const moved = await changeBooking(
      tx,
      booking,
      { requestedSlot: slot, ...(booking.state === "confirmed" ? { confirmedSlot: slot } : {}) },
      "moved",
      { fromSlot: (booking.confirmedSlot ?? booking.requestedSlot).toISOString(), toSlot: slot.toISOString() },
    );
    // K12: the old "Did they say yes?" checks go; a table still waiting for a yes gets them again from this move.
    await stopSelfChecks(tx, booking.id, "replaced");
    if (moved.state === "handed_off") await scheduleSelfChecks(tx, moved);
  }

  // The new day. The organiser's own cutoff and "join and pitch until" were for the old day, so they go:
  // K1 is worked out afresh.
  // `moved_at` makes K1 count from now, not from the day the Plan was made (see `loadLoop`).
  const movedAt = new Date(await dbNow(tx)).toISOString();
  const window = tx`tstzrange(${start}::timestamptz, ${end}::timestamptz, '[)')`;
  await tx`update public.plans set
             plan_date = ${body.planDate},
             proposed_window = ${window},
             agreed_window = case when agreed_window is null then null else ${window} end,
             settings = jsonb_set(settings - 'custom_deadline' - 'pitch_until', '{moved_at}', to_jsonb(${movedAt}::text)),
             rsvp_by = null,
             state_version = state_version + 1,
             updated_at = now()
           where id = ${planId}`;
  // Everyone but the organiser is asked again. Old answers about the old day go with them.
  await tx`update public.plan_members set state = 'invited', answered_at = null, updated_at = now()
            where plan_id = ${planId} and user_id <> ${by}`;
  await tx`update public.plan_members set state = 'in', answered_at = coalesce(answered_at, now()), updated_at = now()
            where plan_id = ${planId} and user_id = ${by}`;
  // Guests who can answer for themselves (they hold a link) are asked again. A named guest the
  // organiser added has no link and cannot reply, so they keep the answer the organiser gave.
  await tx`update public.plan_guests set state = 'invited', answered_at = null, updated_at = now()
            where plan_id = ${planId} and token_hash is not null`;
  await tx`delete from public.plan_availability where plan_id = ${planId}`;
  // Reminders and "Still coming?" answers were about the old day: both are asked afresh.
  await tx`delete from public.plan_reminders_sent where plan_id = ${planId}`;
  await tx`delete from public.plan_still_coming where plan_id = ${planId}`;
  await tx`delete from public.plan_guest_still_coming where plan_id = ${planId}`;
  // And a "Home safe?" ask belonged to the old night.
  await tx`delete from public.plan_night_asks where plan_id = ${planId}`;
  await dropDeskRequests(tx, planId);
  // So were the asks for another place. They lapse, and K16 is set again for the new table time.
  await tx`update public.plan_repick_asks set status = 'lapsed', closed_at = now(), updated_at = now()
            where plan_id = ${planId} and status = 'open'`;
  await tx`update public.job_timers set fired_at = now(), result = 'replaced', updated_at = now()
            where target_id = ${planId} and kind = 'repick_ask_lapse' and fired_at is null`;
  const closeAt = isOpen(row.status) ? null : await repickCloseAtFor(tx, await lockPlanRow(tx, planId, true), await dbNow(tx));
  await tx`update public.plans set repick_close_at = ${closeAt === null ? null : new Date(closeAt)} where id = ${planId}`;

  const words = windowWords(start, end, zone);
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
           values (${planId}, 'date', ${by}, ${`Moved to ${words}.`.slice(0, 200)})`;
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
           values (${planId}, 'system', 'moved', ${`The organiser moved this plan to ${words}. Please say In or Out again.`})`;
  // TODO(plg3n2): a date-change notification type, with its own words. Until then the group hears it
  // as `plan_place_changed` ("The plan changed. See the plan."), the one type for a change of place or time.
  await tx`insert into public.notifications (user_id, type, payload)
           select user_id, 'plan_place_changed', ${tx.json({ planId, change: "date", planDate: body.planDate })}
             from public.plan_members where plan_id = ${planId} and join_approved and user_id <> ${by}`;

  // K1 and K2 (open plan), K4 (shape D), K13 and K22 (decided plan) for the new table time.
  await settleLoop(tx, planId);
  return { moved: true, messageToSend: null };
}

export const moveHandlers: Handlers = {
  movePlan: handler("movePlan", async ({ deps, user, params, body }) => {
    const result = await deps.db.service(user.userId, (tx) => movePlan(tx, params.planId, user.userId, body));
    const view = await readPlanView(deps, params.planId, user.userId);
    return { plan: view.plan, moved: result.moved, messageToSend: result.messageToSend };
  }),
};
