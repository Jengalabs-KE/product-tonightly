/**
 * One row per plan started in the week. No plan or person id, no name, phone number, message or
 * place leaves the database: only the facts the counts need (summary.ts).
 */
import type { Tx } from "../../lib/db";
import { PICTURES_SHOWN, type FeedbackRow } from "./feedback";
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

/**
 * pt5: the week's feedback from testers. No id of a person or a row leaves the database. Feedback of an
 * account that is waiting to be deleted is left out already. Only the first pictures are read.
 */
export async function readFeedback(tx: Tx, week: Week): Promise<FeedbackRow[]> {
  return tx<FeedbackRow[]>`
    select r.note as words, r.detail ->> 'screen' as screen, r.detail ->> 'mood' as mood,
           r.detail ->> 'platform' as platform, r.detail ->> 'version' as version,
           case when r.detail ? 'picture'
                 and count(*) filter (where r.detail ? 'picture') over (order by r.created_at, r.id) <= ${PICTURES_SHOWN}
                then r.detail ->> 'picture' end as picture,
           r.created_at
      from public.reports r join public.users u on u.id = r.reporter_id
     where r.target_table = 'app' and u.deleted_at is null
       and r.created_at >= ${week.from} and r.created_at < ${week.to}
     order by r.created_at, r.id
     limit ${MOST}`;
}

/** More than a test group can send in a week (20 people, 20 a day at the very most). */
const MOST = 3000;
