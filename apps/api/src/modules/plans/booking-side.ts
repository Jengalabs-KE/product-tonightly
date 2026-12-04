/**
 * The plan's side of booking (plan/12 G3, part plg3x): when a hold may be offered, the cutoff
 * guard while a hold exists, the head count after the lock, and the way back to `locked` when a
 * table is lost (T25).
 *
 * Nothing here sends a message to a venue. The hold itself, its confirm and release, and the
 * venue's own messages are G8's; they call `markTableLost` when a venue cancels or a K14 release
 * happens. The rules each function keeps are in plan/12: 1.4 (head count), 1.6 K6 to K8, 2.3, T25.
 *
 * Left out on purpose (the data is not on this branch): the desk-hours check of K24 for a person
 * standing in for the agent. There is no flag that says a person stands in, so none is invented.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { changeBooking, FINAL_STATES, type BookingRow } from "../bookings/self/routes";
import { isOpen, lockPlanRow, type PlanRow } from "./engine";
import type { Loop } from "./loop";

const ZONE_FALLBACK = "Africa/Nairobi";
const ENDED_PLAN = ["cancelled", "expired", "happened"];
/** Attempts that are over. A `confirmed` one is not over: it is the table. */
const ENDED_ATTEMPT = FINAL_STATES.filter((s) => s !== "confirmed");
/** Before the venue has heard anything. */
const NOT_ASKED = ["draft", "approved"];

export type HoldOfferReason =
  | "offered"
  | "not_open"
  | "has_hold"
  | "hold_tonight"
  | "outside_window"
  | "no_place"
  | "number_not_confirmed";

export interface HoldOffer {
  offered: boolean;
  reason: HoldOfferReason;
  /** K7 as an ISO time: the live hold's, or the one a new hold would get. Null when none applies. */
  confirmBy: string | null;
}

const iso = (n: number) => new Date(n).toISOString();

/** "5:30pm" in the city's time. */
function clock(at: number, zone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(at).replace(" ", "").toLowerCase();
}

/** The plan's night as a local date (the same day the bookings table keeps in `night`). */
function nightOf(row: PlanRow, tableMs: number, zone: string): string {
  if (row.planDate) return row.planDate;
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(tableMs);
}

/** This plan's one live hold, if it has one. */
export async function liveHold(tx: Tx, planId: string): Promise<{ id: string; placeId: string; confirmBy: Date } | null> {
  const [h] = await tx<{ id: string; placeId: string; confirmBy: Date }[]>`
    select id, place_id, confirm_by from public.bookings
     where plan_id = ${planId} and intent = 'hold' and state not in ${tx(FINAL_STATES as unknown as string[])} limit 1`;
  return h ?? null;
}

/** Another plan of the same crew (no crew: the same organiser) that holds a table the same night. */
async function holdsTonight(tx: Tx, row: PlanRow, night: string): Promise<boolean> {
  const states = FINAL_STATES as unknown as string[];
  const rows = row.crewId
    ? await tx`select 1 from public.bookings where intent = 'hold' and plan_id <> ${row.id} and night = ${night}::date
                 and crew_id = ${row.crewId} and state not in ${tx(states)} limit 1`
    : await tx`select 1 from public.bookings where intent = 'hold' and plan_id <> ${row.id} and night = ${night}::date
                 and crew_id is null and organiser_id = ${row.organiserId} and state not in ${tx(states)} limit 1`;
  return rows.length > 0;
}

/** The place a hold would be for: the one the plan locked on, else the one leading the vote. */
async function holdPlaceId(tx: Tx, loop: Loop): Promise<string | null> {
  const pitchId = loop.row.decidedPitchId ?? v2.decidePlan(loop.input).place.placeId;
  if (!pitchId) return null;
  const [p] = await tx<{ placeId: string | null }[]>`select place_id from public.pitches where id = ${pitchId}`;
  return p?.placeId ?? null;
}

/** GD-18: the desk has confirmed this venue's number by a call, and it is not wrong, paused or opted out. */
async function numberConfirmed(tx: Tx, placeId: string): Promise<boolean> {
  const rows = await tx`select 1 from public.venue_messaging_optins
                         where place_id = ${placeId} and desk_confirmed_at is not null and opted_out_at is null
                           and not paused and not wrong_number limit 1`;
  return rows.length > 0;
}

/**
 * T22 and 2.3: may "Ask them to hold a table" be offered, and with what K7? The plan must be open
 * (or shape D, locked from the start), have no live hold, and no other plan of its crew (else its
 * organiser) may hold a table that night. K7 is K1 plus 20 minutes (shape D: K4) and must fall
 * inside K6 and still ahead of the clock; the venue's number must be confirmed by the desk.
 */
export async function holdOffer(tx: Tx, loop: Loop): Promise<HoldOffer> {
  const { row, plan } = loop;
  const zone = row.timeZone ?? ZONE_FALLBACK;
  const open = isOpen(row.status) || (row.shape === "rsvp" && row.status === "locked");
  if (!open) return { offered: false, reason: "not_open", confirmBy: null };

  const held = await liveHold(tx, row.id);
  if (held) return { offered: false, reason: "has_hold", confirmBy: held.confirmBy.toISOString() };
  if (await holdsTonight(tx, row, nightOf(row, plan.tableTime, zone))) return { offered: false, reason: "hold_tonight", confirmBy: null };

  const base = row.shape === "rsvp" ? (row.rsvpBy?.getTime() ?? v2.rsvpByOf(plan)) : v2.cutoffOf(plan);
  const k7 = base === undefined ? undefined : v2.k7HoldConfirmBy(base, plan.tableTime, plan.utcOffsetMin);
  if (k7 === undefined) return { offered: false, reason: "outside_window", confirmBy: null };
  // The clock: a K7 that has passed can't be confirmed by, and a request sent now must still be
  // more than 2 hours before the table (the last part of K6). Shape D stays `locked` all evening,
  // so without this the offer would never close.
  const now = loop.input.now;
  if (now >= k7 || now > v2.k6SendUntil(plan.tableTime)) return { offered: false, reason: "outside_window", confirmBy: null };

  const placeId = await holdPlaceId(tx, loop);
  if (!placeId) return { offered: false, reason: "no_place", confirmBy: null };
  if (!(await numberConfirmed(tx, placeId))) return { offered: false, reason: "number_not_confirmed", confirmBy: iso(k7) };
  return { offered: true, reason: "offered", confirmBy: iso(k7) };
}

/**
 * K8: while the plan has a live hold, a new cutoff may not be later than K7 minus 20 minutes. (Moving
 * it further needs the venue's yes to a "may we confirm by X instead?" message: that is G8's, so
 * here it is refused.) With no hold the cutoff is free.
 */
export async function guardCutoff(tx: Tx, row: PlanRow, cutoffMs: number): Promise<void> {
  const held = await liveHold(tx, row.id);
  if (!held) return;
  const latest = v2.k8LatestCutoffWithHold(held.confirmBy.getTime());
  if (cutoffMs <= latest) return;
  const zone = row.timeZone ?? ZONE_FALLBACK;
  throw new ApiError(409, "conflict",
    `A table is on hold until ${clock(held.confirmBy.getTime(), zone)}, so the cutoff can't be later than ${clock(latest, zone)}. ` +
    "To go later, ask the venue to confirm by a later time first.");
}

// Head count -----------------------------------------------------------------------------------

/** Everyone who is in, members and guests: what the head count defaults to. */
export function peopleIn(loop: Loop): number {
  return loop.input.people.filter((p) => p.in).length;
}

async function countIn(tx: Tx, planId: string): Promise<number> {
  const [r] = await tx<{ n: number }[]>`
    select (select count(*) from public.plan_members where plan_id = ${planId} and join_approved and state = 'in')
         + (select count(*) from public.plan_guests where plan_id = ${planId} and join_approved and state = 'in') as n`;
  return Number(r?.n ?? 0);
}

/** The party size the venue was given: the plan's latest table that has been asked for and not ended. */
async function givenToVenue(tx: Tx, planId: string): Promise<number | null> {
  const [b] = await tx<{ partySize: number }[]>`
    select party_size from public.bookings
     where plan_id = ${planId} and state not in ${tx([...ENDED_ATTEMPT, ...NOT_ASKED])}
     order by created_at desc, id limit 1`;
  return b?.partySize ?? null;
}

/**
 * 1.4: measured from the count the venue was given, not from the last change. A difference of 1 is
 * told to the venue on arrival; 2 or more needs a message after one tap. Null before any table has
 * been asked for: nothing is flagged.
 */
export function compareHeadCount(given: number | null, count: number) {
  if (given === null) return null;
  return { given, count, needsMessage: Math.abs(count - given) >= v2.LIMITS.headCountSendFrom };
}

export async function venueHeadCount(tx: Tx, loop: Loop) {
  const given = await givenToVenue(tx, loop.row.id);
  return compareHeadCount(given, loop.row.headCount ?? peopleIn(loop));
}

function requireHostRow(row: PlanRow, by: string): void {
  if (by !== row.organiserId && by !== row.coOrganiserId)
    throw new ApiError(403, "forbidden", "Only the organiser or co-organiser can do that.");
}

/**
 * The head count after the lock (plan/12 1.4). Saved at once, with no step to the venue: a change of
 * 1 is told on arrival, a change of 2 or more is flagged (`venueHeadCount.needsMessage`) so the
 * organiser can send it with one tap. Organiser or co-organiser only; an ended plan refuses.
 */
export async function changeHeadCount(tx: Tx, row: PlanRow, by: string, headCount: number | null): Promise<void> {
  requireHostRow(row, by);
  if (ENDED_PLAN.includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is over. The head count can't change.");
  const count = headCount ?? (await countIn(tx, row.id));
  const flag = compareHeadCount(await givenToVenue(tx, row.id), count);
  await tx`update public.plans set head_count = ${headCount}, state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
  const base = headCount === null ? "Head count: everyone who is in." : `Head count: ${headCount}.`;
  const note = flag?.needsMessage ? ` The venue has ${flag.given}: they need to be told.` : "";
  await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
           values (${row.id}, 'head_count', ${by}, ${(base + note).slice(0, 200)})`;
}

// A table is lost (T25) ------------------------------------------------------------------------

export type TableLostCause = "venue_cancelled" | "door_problem";

export interface TableLost {
  bookingId: string | null;
  walkInPlaceIds: string[];
}

const BOOKING_COLUMNS = (tx: Tx) => tx`id, plan_id, place_id, route, state, code, requested_slot, confirmed_slot, confirmed_by, party_size,
  table_name, spend_per_head_minor, awaiting_approval, approval_reasons, standing_approval_id, arrived_at, state_version, created_at`;

/** Timers that must not fire for a table that is gone. */
const TABLE_TIMERS = ["still_on_check", "booking_selfcheck", "booking_complete", "hold_confirm_by"];

/**
 * T25: a booked plan goes back to `locked` because the table is gone. The booking ends
 * `cancelled_by_venue` with its log row, the card stops saying "Booked", the organiser and
 * co-organiser get a push row at once, and walk-in places are offered. Nothing is sent to a venue.
 *
 * Callers: the two routes below, and later G7 (the venue's own cancel) and G8 (a K14 release).
 * `by` is the person who tapped, or null when the system did it. Throws 409 when the plan is not
 * `booked`, so a second tap changes nothing.
 */
export async function markTableLost(tx: Tx, planId: string, opts: { cause: TableLostCause; by: string | null }): Promise<TableLost> {
  const row = await lockPlanRow(tx, planId, true);
  return loseTable(tx, row, opts);
}

async function loseTable(tx: Tx, row: PlanRow, opts: { cause: TableLostCause; by: string | null }): Promise<TableLost> {
  if (row.status !== "booked") throw new ApiError(409, "conflict", "There is no table to lose: this Plan is not booked.");
  const [booking] = await tx<BookingRow[]>`
    select ${BOOKING_COLUMNS(tx)} from public.bookings
     where plan_id = ${row.id} and state = 'confirmed' and arrived_at is null
     order by created_at desc, id limit 1 for update`;
  if (booking) {
    await changeBooking(tx, booking, { state: "cancelled_by_venue" },
      opts.cause === "venue_cancelled" ? "they_cancelled_on_us" : "problem_at_door", { cause: opts.cause });
  }
  const timerTargets = [row.id, ...(booking ? [booking.id] : [])];
  await tx`update public.job_timers set fired_at = now(), result = 'table_lost', updated_at = now()
            where target_id = any(${timerTargets}::uuid[]) and kind = any(${TABLE_TIMERS}::text[]) and fired_at is null`;
  await tx`update public.plans set status = 'locked', state_version = state_version + 1, updated_at = now() where id = ${row.id}`;

  const lostPlaceId = booking?.placeId ?? (row.decidedPitchId ? await placeOfPitch(tx, row.decidedPitchId) : null);
  const [place] = lostPlaceId ? await tx<{ name: string }[]>`select name from public.places where id = ${lostPlaceId}` : [];
  const name = place?.name ?? "the venue";
  const line = opts.cause === "venue_cancelled" ? `${name} cancelled the table.` : `The table at ${name} fell through at the door.`;
  await tx`insert into public.plan_changes (plan_id, what, by_user, by_kind, summary)
           values (${row.id}, 'booking', ${opts.by}, ${opts.by ? "user" : "system"}, ${line.slice(0, 200)})`;
  await tx`insert into public.plan_messages (plan_id, author_kind, kind, body)
           values (${row.id}, 'system', 'table_lost', ${`${line} The plan is back to choosing.`})`;

  // The organiser and co-organiser are told at once. The notify service sends this outside the
  // message cap and quiet hours (plan/12 GD-16). TODO plg3n2: confirm the type name and the bypass
  // in services/notify/src/catalogue.ts; this part does not edit that service.
  const hosts = [...new Set([row.organiserId, row.coOrganiserId].filter((id): id is string => !!id))];
  for (const userId of hosts) {
    await tx`insert into public.notifications (user_id, type, payload)
             values (${userId}, 'plan_table_lost', ${tx.json({ planId: row.id, bookingId: booking?.id ?? null, cause: opts.cause, urgent: true })})`;
  }
  // Walk-in places go to the hosts too, so they see them whoever tapped, or when the system called
  // (G7, G8). TODO plg3n2: `plan_walkin_offer` is not in services/notify/src/catalogue.ts yet.
  const walkInPlaceIds = await walkInPlaces(tx, row, lostPlaceId);
  for (const userId of hosts) {
    await tx`insert into public.notifications (user_id, type, payload)
             values (${userId}, 'plan_walkin_offer', ${tx.json({ planId: row.id, bookingId: booking?.id ?? null, placeIds: walkInPlaceIds })})`;
  }
  return { bookingId: booking?.id ?? null, walkInPlaceIds };
}

/**
 * The walk-in places of the latest table loss, for the Plan view. Only while the plan is `locked`
 * and no booking attempt has been made since the loss; otherwise null.
 */
export async function walkInOffer(tx: Tx, planId: string, status: string): Promise<{ placeIds: string[]; lostBookingId: string | null } | null> {
  if (status !== "locked") return null;
  const [offer] = await tx<{ payload: { placeIds?: string[]; bookingId?: string | null }; createdAt: Date }[]>`
    select payload, created_at from public.notifications
     where type = 'plan_walkin_offer' and payload ->> 'planId' = ${planId}
     order by created_at desc, id desc limit 1`;
  if (!offer) return null;
  const [newer] = await tx<{ id: string }[]>`
    select id from public.bookings where plan_id = ${planId} and created_at > ${offer.createdAt} limit 1`;
  if (newer) return null;
  return { placeIds: offer.payload.placeIds ?? [], lostBookingId: offer.payload.bookingId ?? null };
}

async function placeOfPitch(tx: Tx, pitchId: string): Promise<string | null> {
  const [p] = await tx<{ placeId: string | null }[]>`select place_id from public.pitches where id = ${pitchId}`;
  return p?.placeId ?? null;
}

/** Walk-in places in the plan's city, nearest the lost place first. */
async function walkInPlaces(tx: Tx, row: PlanRow, lostPlaceId: string | null): Promise<string[]> {
  const rows = await tx<{ id: string }[]>`
    select p.id from public.places p
     where p.listing_status = 'live' and p.booking_method = 'walk_in' and p.city_id is not distinct from ${row.cityId}
       ${lostPlaceId ? tx`and p.id <> ${lostPlaceId}` : tx``}
     order by ${lostPlaceId
       ? tx`extensions.st_distance(p.location, (select l.location from public.places l where l.id = ${lostPlaceId})), p.name`
       : tx`p.name`}
     limit 5`;
  return rows.map((r) => r.id);
}

/**
 * The route for "They cancelled on us" (organiser or co-organiser) and "Problem at the door" (anyone
 * who is in). `row` is the plan row, locked for update by the caller.
 */
export async function tableLostFromRoute(tx: Tx, row: PlanRow, by: string, cause: TableLostCause): Promise<TableLost> {
  const [m] = await tx<{ state: string; joinApproved: boolean }[]>`
    select state, join_approved from public.plan_members where plan_id = ${row.id} and user_id = ${by}`;
  if (!m || !m.joinApproved) throw new ApiError(404, "not_found", "No such Plan.");
  if (cause === "venue_cancelled") requireHostRow(row, by);
  else if (m.state !== "in") throw new ApiError(403, "forbidden", "Only people who are in can report a problem at the door.");
  return loseTable(tx, row, { cause, by });
}
