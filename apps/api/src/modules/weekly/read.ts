/**
 * One row per plan started in the week. No plan or person id, no name, phone number, message or
 * place leaves the database: only the facts the counts need (summary.ts).
 */
import type { Tx } from "../../lib/db";
import type { PlanFacts, Week } from "./summary";

/** A booking in one of these states has gone to the venue (or the desk, or the organiser to send). */
const ASKED = [
  "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info", "counter_offered", "deposit_info",
  "human_review", "handed_off", "held", "released", "confirmed", "declined", "no_reply", "cancelled_by_venue",
  "venue_opted_out", "completed", "no_show",
];
const CONFIRMED = ["confirmed", "completed", "no_show"];

export async function readWeek(tx: Tx, week: Week): Promise<PlanFacts[]> {
  // A booking counts if it is in one of the states now or was ever (the booking log). Walk-ins ask
  // the venue for nothing, so they are left out.
  const bookings = (states: string[]) => tx`(
    select count(*)::int from public.bookings b
     where b.plan_id = p.id and b.route <> 'walk_in'
       and (b.state = any(${states}::text[])
            or exists (select 1 from public.booking_events e where e.booking_id = b.id and e.to_state = any(${states}::text[]))))`;
  return tx<PlanFacts[]>`
    select p.mode, p.shape, p.status,
           coalesce(p.settings ->> 'loop' = 'v2', false) as loop,
           p.settings ? 'i_decide' as i_decide,
           p.created_at,
           (select min(r.created_at) from public.plan_results r where r.plan_id = p.id) as on_at,
           (select count(*)::int from public.plan_members m where m.plan_id = p.id and m.join_approved)
             + (select count(*)::int from public.plan_guests g where g.plan_id = p.id and g.join_approved) as people,
           (select count(*)::int from public.plan_guests g
             where g.plan_id = p.id and g.join_approved and g.token_hash is not null) as guests_joined,
           (f.voted or f.said
             or exists (select 1 from public.plan_members m where m.plan_id = p.id
                          and m.user_id is distinct from p.organiser_id and (m.state <> 'invited' or m.answered_at is not null))
             or exists (select 1 from public.plan_guests g where g.plan_id = p.id and g.join_approved and g.token_hash is not null)
           ) as friend_answered,
           -- On "I decide" and an RSVP there is no vote: a yes or a no is the answer.
           (f.voted or (f.said and (p.settings ? 'i_decide' or p.shape = 'rsvp'))) as friend_voted,
           exists (select 1 from public.pitches x where x.plan_id = p.id and x.status = 'active') as has_place,
           ${bookings(ASKED)} as bookings_asked,
           ${bookings(CONFIRMED)} as bookings_confirmed
      from public.plans p
      cross join lateral (
        select (exists (select 1 from public.votes v where v.plan_id = p.id
                          and (v.guest_id is not null or v.user_id is distinct from p.organiser_id))
                or exists (select 1 from public.plan_slot_answers s where s.plan_id = p.id
                             and (s.guest_id is not null or s.user_id is distinct from p.organiser_id))) as voted,
               (exists (select 1 from public.plan_members m where m.plan_id = p.id
                          and m.user_id is distinct from p.organiser_id and m.state in ('in', 'out'))
                or exists (select 1 from public.plan_guests g where g.plan_id = p.id and g.join_approved
                             and g.token_hash is not null and g.state in ('in', 'out'))) as said
      ) f
     where p.kind = 'plan' and p.created_at >= ${week.from} and p.created_at < ${week.to}`;
}
