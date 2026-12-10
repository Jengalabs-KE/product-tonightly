/**
 * ps34 T45: the counts behind the booking rules in @tonightly/huddle-engine (booking-trust.ts, B1 to B4). The server
 * enforces them when a booking is recorded; the app only shows the answer.
 */
import { BOOKING_TRUST, mayBook, venueRecord, type MayBook, type OrganiserRecord, type VenueRecord } from "@tonightly/huddle-engine";
import type { Tx } from "../../../lib/db";
import { ApiError } from "../../../lib/errors";

const FINAL = ["declined", "no_reply", "expired", "send_failed", "withdrawn", "cancelled_by_user", "cancelled_by_venue",
  "venue_opted_out", "completed", "no_show", "released"];

/**
 * B1 and B2 for one organiser, leaving out the plan being booked. A table counts as held (B1) only while they are
 * still that plan's organiser: after a hand-over, or once the last person has left, they cannot free it.
 */
export async function organiserRecord(tx: Tx, userId: string, exceptPlanId: string): Promise<OrganiserRecord> {
  const since = new Date(Date.now() - BOOKING_TRUST.noShowWindowMs);
  const [row] = await tx<{ open: number; noShows: number }[]>`
    select count(*) filter (where b.plan_id <> ${exceptPlanId} and p.organiser_id = b.requested_by and b.arrived_at is null
                              and b.state <> all(${FINAL}::text[])
                              and (b.state <> 'confirmed' or coalesce(b.confirmed_slot, b.requested_slot) > now()))::int as open,
           count(*) filter (where b.state = 'no_show' and b.updated_at >= ${since})::int as no_shows
      from public.bookings b left join public.plans p on p.id = b.plan_id
     where b.requested_by = ${userId}`;
  return { openBookings: row?.open ?? 0, noShows: row?.noShows ?? 0 };
}

/** B3 and B4: every agent request sent to the venue in the last 180 days, and its first answer. */
export async function venueReplyRecord(tx: Tx, placeId: string): Promise<VenueRecord & { placeId: string }> {
  const asks = await tx<{ sentAt: Date; repliedAt: Date | null }[]>`
    select s.sent_at, (select min(v.created_at) from public.booking_events v
                        where v.booking_id = s.booking_id and v.cause = 'venue' and v.created_at >= s.sent_at) as replied_at
      from (select e.booking_id, min(e.created_at) as sent_at
              from public.booking_events e join public.bookings b on b.id = e.booking_id
             where b.place_id = ${placeId} and e.to_state = 'sent' and e.created_at >= now() - interval '180 days'
             group by e.booking_id) s`;
  return { placeId, ...venueRecord(asks) };
}

/** Refuses a booking the rules do not allow (409, with the reason as the message). */
export async function enforceMayBook(tx: Tx, userId: string, planId: string, walkIn: boolean): Promise<void> {
  // One check at a time per person, held to the end of the transaction: two plans booked at once cannot both pass.
  await tx`select pg_advisory_xact_lock(hashtextextended(${"booking_cap:" + userId}, 0))`;
  const verdict: MayBook = mayBook(await organiserRecord(tx, userId, planId), walkIn);
  if (!verdict.ok) throw new ApiError(409, "conflict", verdict.message);
}

/** "Wrong booking, undo" is open this long after the booking was recorded. */
export const UNDO_WINDOW_MS = 30 * 60_000;
