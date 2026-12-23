/**
 * The end of a night (plan/12 1.3, T11): the one place that moves a Plan to `happened`. "We're here",
 * "Yes, we went", a booking check-in and a light guest's "We're here" all come here.
 *
 * - From `locked`, `booking` or `booked` the Plan happens: an unanswered self-route booking is closed
 *   as `completed`, "user_reported", its self-checks stop, and every timer still pending on the Plan
 *   (K13 walk-in offer, K22 expiry) stops.
 * - A signed-in member gets one `visits` row per Plan, also when someone else ended the night first.
 *   Without a user (a light guest's tap) the Plan happens and no row is written.
 * - Any other status (still open, cancelled, expired) changes nothing.
 *
 * This file, plans/timers.ts and bookings/self/routes.ts import each other. That is safe only while
 * none of them uses the others' exports at load time: keep them inside functions.
 */
import type { Tx } from "../../lib/db";
import { changeBooking, FINAL_STATES, stopSelfChecks, type BookingRow } from "../bookings/self/routes";
import { nightIsOpen } from "./night-window";
import { lapseOpenAsks, LOOP_TIMER_KINDS } from "./timers";

export interface Night {
  planId: string;
  /** Null for a person with no account. */
  userId: string | null;
  evidence: "booking" | "self";
}

const ENDS_FROM = ["locked", "booking", "booked"];

export async function markHappened(tx: Tx, { planId, userId, evidence }: Night): Promise<void> {
  // The row lock makes two taps at once take turns, so neither writes a second visit.
  const [plan] = await tx<{ status: string }[]>`select status from public.plans where id = ${planId} for update`;
  if (!plan) return;
  if (ENDS_FROM.includes(plan.status)) await endNight(tx, planId);
  else if (plan.status !== "happened") return;
  if (userId) await recordVisit(tx, planId, userId, evidence);
}

/**
 * Has this Plan's night opened (2 hours before the table time)? Call it under the Plan row lock.
 * A live booking's slot is the table time, else the plan's windows, else the start of the plan date
 * in the city's time zone (see night-window.ts). A Plan that already happened counts as open.
 */
export async function nightHasOpened(tx: Tx, planId: string): Promise<boolean> {
  const [r] = await tx<{ status: string; confirmedSlot: Date | null; requestedSlot: Date | null; agreedFrom: Date | null;
    proposedFrom: Date | null; planDate: string | null; timeZone: string | null }[]>`
    select p.status, b.confirmed_slot as "confirmedSlot", b.requested_slot as "requestedSlot",
           lower(p.agreed_window) as "agreedFrom", lower(p.proposed_window) as "proposedFrom",
           p.plan_date::text as "planDate", c.time_zone as "timeZone"
      from public.plans p
      left join public.cities c on c.id = p.city_id
      left join lateral (select bk.confirmed_slot, bk.requested_slot from public.bookings bk
                          where bk.plan_id = p.id and (bk.state = 'confirmed' or bk.state not in ${tx(FINAL_STATES as unknown as string[])})
                          order by bk.updated_at desc limit 1) b on true
     where p.id = ${planId}`;
  if (!r || r.status === "happened") return true;
  return nightIsOpen({ ...r, confirmedSlot: r.confirmedSlot && new Date(r.confirmedSlot), requestedSlot: r.requestedSlot && new Date(r.requestedSlot),
    agreedFrom: r.agreedFrom && new Date(r.agreedFrom), proposedFrom: r.proposedFrom && new Date(r.proposedFrom) }, new Date());
}

async function endNight(tx: Tx, planId: string): Promise<void> {
  const unanswered = await tx<BookingRow[]>`
    select * from public.bookings
     where plan_id = ${planId} and state = 'handed_off' and route in ('call_self', 'self_whatsapp', 'walk_in')
       and awaiting_approval is null and arrived_at is null
       for update`;
  for (const b of unanswered) {
    await stopSelfChecks(tx, b.id, "happened");
    await changeBooking(tx, b, { state: "completed", confirmedBy: "user_reported", confirmedSlot: b.requestedSlot }, "night_happened");
  }
  await tx`update public.plans set status = 'happened', state_version = state_version + 1, updated_at = now() where id = ${planId}`;
  await tx`update public.job_timers set fired_at = now(), result = 'happened', updated_at = now()
            where target_id = ${planId} and kind = any(${[...LOOP_TIMER_KINDS]}::text[]) and fired_at is null`;
  await lapseOpenAsks(tx, planId);
}

/**
 * One row per member per Plan, for the place or event the Plan decided on (none decided: no row).
 * The day is the night's own, in the city's time, so "Yes, we went" the next morning gives the same
 * day as "We're here". It is never later than today.
 */
async function recordVisit(tx: Tx, planId: string, userId: string, evidence: Night["evidence"]): Promise<void> {
  await tx`
    insert into public.visits (user_id, place_id, event_id, plan_id, visit_date, evidence)
    select ${userId}, pi.place_id, case when pi.place_id is null then pi.event_id end, p.id,
           least(
             coalesce((coalesce(b.confirmed_slot, lower(p.agreed_window), lower(p.proposed_window)) at time zone z.zone)::date, p.plan_date),
             (now() at time zone z.zone)::date),
           ${evidence}
      from public.plans p
      join public.pitches pi on pi.id = p.decided_pitch_id
      left join public.cities c on c.id = p.city_id
      cross join lateral (select coalesce(c.time_zone, 'Africa/Nairobi') as zone) z
      left join lateral (select bk.confirmed_slot from public.bookings bk
                          where bk.plan_id = p.id and bk.state in ('confirmed', 'completed') and bk.confirmed_slot is not null
                          order by bk.updated_at desc limit 1) b on true
     where p.id = ${planId}
       -- A visit is to a place or an event: a thing to do records none.
       and (pi.place_id is not null or pi.event_id is not null)
       and not exists (select 1 from public.visits v where v.plan_id = p.id and v.user_id = ${userId})`;
}
