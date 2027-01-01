/**
 * The organiser leaves ("Can't make it"): who runs the Plan now (plan/12 1.4).
 *
 * The role goes to the co-organiser first. If there is none, it goes to the member who joined first.
 * People who are out come last, and a person whose join the organiser has not approved is never
 * chosen. Nor is an account that is not active (suspended, or being deleted), or a person the leaver or a
 * member who stays has blocked. Somebody who has themself blocked a member who stays comes after the others; if
 * they take over all the same, the people they blocked are taken out without a word (take-out.ts), as when they
 * blocked them. If nobody is left, the Plan is called off and its timers stop. A confirmed table stays;
 * a request the booking agent still has open is withdrawn (pf25).
 *
 * The leaver's standing approval ("book inside these limits", G4) stops with them, so nothing is
 * booked on their limits afterwards. The new organiser sets their own. Their open desk requests (a
 * hold, or a change to a table) are dropped, so the desk does not act for them.
 *
 * The new organiser takes the bookings over (`bookings/agent/handover.ts`, pf25): the booking agent
 * answers to them and they are told. The name on a table is the organiser's. When the organiser
 * changes while a booking stands, this records that the venue has to be told (a `plan_changes` row,
 * `what = 'booking'`, written by the system). Nothing is sent to the venue: the new organiser tells
 * them, then taps to say so (`bookings/handoff.ts`).
 *
 * `afterMemberLeaves` (plans/fork.ts) calls this, so "Can't make it" in `removeMember` and
 * "Leave the first plan?" follow one rule. The leaver's membership row is already deleted when this
 * runs. An organiser who deletes their account goes through the same rule (plans/organiser-gone.ts).
 * This file does not import routes.ts or fork.ts.
 */
import type { Tx } from "../../lib/db";
import { bookingsChangeHands, bookingsLeftBehind } from "../bookings/agent/handover";
import { dropDeskRequests } from "./close";
import type { PlanRow } from "./engine";
import { bumpVersion } from "./lock";
import { takeOutBlockedBy } from "./take-out";
import { lapseOpenAsks } from "./timers";

/** Booking states in which the venue has no table for the group any more, or was never asked. */
const NO_TABLE_AT_VENUE = [
  "draft", "declined", "no_reply", "expired", "send_failed", "withdrawn", "cancelled_by_user",
  "cancelled_by_venue", "venue_opted_out", "completed", "no_show", "released",
];

/** The line on the card, and the marker a later part reads to send the change message. */
export const TABLE_NAME_CHANGE_LINE =
  "The organiser changed. The name on the table changes once the new organiser confirms it.";

export interface HandOverResult {
  /** The new organiser, or null when nobody was left and the Plan was called off. */
  organiserId: string | null;
  /** Why this person: the co-organiser, or the member who joined first. Null when nobody was left. */
  via: "co_organiser" | "first_joined" | null;
  /** A booking stands, so the name on the table is flagged for the venue (nothing is sent). */
  tableNameFlagged: boolean;
}

/** Who takes over, by the rule at the top of this file. `leaverId` is null when that account is already gone. */
export async function nextOrganiser(tx: Tx, planId: string, leaverId: string | null): Promise<{ userId: string; role: string } | null> {
  const [next] = await tx<{ userId: string; role: string }[]>`
    select m.user_id, m.role from public.plan_members m join public.users u on u.id = m.user_id
     where m.plan_id = ${planId} and m.join_approved and m.user_id is distinct from ${leaverId}::uuid
       and u.status = 'active' and u.deleted_at is null
       and not private.is_blocked_between(${leaverId}::uuid, m.user_id)
       and not exists (select 1 from public.blocks k join public.plan_members o on o.user_id = k.blocker_id
                        where k.blocked_id = m.user_id and o.plan_id = m.plan_id and o.join_approved)
     order by (m.role = 'co_organiser') desc, (m.state = 'out'),
              exists (select 1 from public.blocks k join public.plan_members o on o.user_id = k.blocked_id
                       where k.blocker_id = m.user_id and o.plan_id = m.plan_id and o.user_id is distinct from ${leaverId}::uuid),
              m.created_at, m.user_id limit 1`;
  return next ?? null;
}

/**
 * Hands the organiser role on. Call it only when the organiser's membership row has just been deleted, or
 * has just become an ordinary member's (an account being deleted: plans/organiser-gone.ts, with `accountDeleted`,
 * so that their words leave the bookings too).
 */
export async function handOverOrganiser(tx: Tx, row: PlanRow, leaverId: string | null, accountDeleted = false): Promise<HandOverResult> {
  const ended = await tx<{ id: string }[]>`
    update public.booking_standing_approvals set stopped_at = now()
     where plan_id = ${row.id} and stopped_at is null returning id`;
  for (const a of ended) {
    await tx`select private.log('standing_approval.stopped', 'booking_standing_approvals', ${a.id}, ${tx.json({ planId: row.id })})`;
  }

  await dropDeskRequests(tx, row.id);

  const next = await nextOrganiser(tx, row.id, leaverId);

  if (!next) {
    await tx`update public.plans set status = 'cancelled', organiser_id = null, state_version = state_version + 1,
               updated_at = now() where id = ${row.id}`;
    await tx`update public.job_timers set fired_at = now(), result = 'cancelled' where target_id = ${row.id} and fired_at is null`;
    await lapseOpenAsks(tx, row.id);
    await bookingsLeftBehind(tx, row.id);
    // Members who may not run it can still be in it: they hear it is off, as on any cancel.
    await tx`insert into public.notifications (user_id, type, payload)
             select user_id, 'plan_cancelled', ${tx.json({ planId: row.id })} from public.plan_members
              where plan_id = ${row.id} and join_approved and user_id is distinct from ${leaverId}::uuid`;
    return { organiserId: null, via: null, tableNameFlagged: false };
  }

  // The role first: the database clears plans.co_organiser_id when a co-organiser's role changes. Setting
  // plans.organiser_id alone would leave the new organiser's role as "co_organiser".
  await tx`update public.plan_members set role = 'organiser', updated_at = now() where plan_id = ${row.id} and user_id = ${next.userId}`;
  await tx`update public.plans set organiser_id = ${next.userId}, updated_at = now() where id = ${row.id}`;

  // The version goes up so members' cards refresh. The Plan's own timers are for the same Plan as before,
  // so they move to the new version instead of going stale (an older Plan drops a nudge from an old version).
  const version = await bumpVersion(tx, row.id);
  await tx`update public.job_timers set expected_version = ${version}, updated_at = now()
            where target_id = ${row.id} and fired_at is null and expected_version is not null
              and expected_version <> ${version} and expected_version >= ${row.stateVersion}`;

  // pf25: the new organiser takes the bookings over, and is told.
  const flagged = await bookingsChangeHands(tx, row.id, next.userId, NO_TABLE_AT_VENUE, accountDeleted ? { id: leaverId } : null);

  // A booking the organiser made themselves stands while the venue has a table or a request for it.
  const [own] = await tx<{ id: string }[]>`
    select id from public.bookings
     where plan_id = ${row.id} and agent_memory is null and state <> all(${NO_TABLE_AT_VENUE}::text[]) limit 1`;
  const booking = flagged || Boolean(own);
  if (booking) {
    await tx`insert into public.plan_changes (plan_id, what, by_kind, summary)
             values (${row.id}, 'booking', 'system', ${TABLE_NAME_CHANGE_LINE})`;
  }
  await takeOutBlockedBy(tx, row.id, next.userId);
  return { organiserId: next.userId, via: next.role === "co_organiser" ? "co_organiser" : "first_joined", tableNameFlagged: booking };
}
