/**
 * pf25: what happens to a plan's bookings when its organiser leaves (`plans/handover.ts` calls this,
 * with the plan row locked).
 *
 * A new organiser takes them over: the booking agent now answers to them, an unsent request goes under
 * their name, a table already asked for or held is flagged so they tell the venue the new name, and
 * they are told. When nobody is left, a request the venue has not confirmed is withdrawn.
 *
 * pxL2: when the organiser deletes their account, their name and their note leave the request at that moment
 * (`wordsLeave`), so nothing the new organiser approves can hold them.
 */
import type { Tx } from "../../../lib/db";
import { tellOrganiser } from "../handoff";
import { sameTable } from "./plan-moved";
import { loadAgentBooking, runAgentEvent } from "./store";
import { keepReadingAfterClose } from "./venue-word";

/** States after which nothing more can happen at the venue. */
export const OVER = ["declined", "expired", "withdrawn", "cancelled_by_user", "cancelled_by_venue", "venue_opted_out", "completed",
  "no_show", "released"];

/**
 * pxL2: takes the words of an account that is being deleted out of the plan's bookings that are not over: a name of
 * theirs becomes the organiser's, a note of theirs goes, and the organiser is told so before they send
 * (`handoffView`). A table somebody booked at the venue themselves has no name until the venue is told the new one
 * (`confirmNameTold`): it still has the old one. Words of anybody else stay. What is over keeps them until the account goes: nobody approves it
 * again. `goneId` is null when the account is gone already; a request then has no name. Call with the plan locked.
 */
export async function wordsLeave(tx: Tx, planId: string, goneId: string | null, organiserId: string): Promise<void> {
  const open = tx`b.plan_id = ${planId} and b.state <> all(${OVER}::text[])`;
  // Where nothing on record tells whose name it is (`name_could_be`), it stays for anybody of those who stays. Only
  // what changed here is marked for the line.
  await tx`
    update public.bookings b set table_name = case when b.agent_memory is not null then o.first_name end, state_version = b.state_version + 1, updated_at = now(),
           name_taken_over = true,
           agent_memory = case when b.agent_memory is not null
             then jsonb_set(b.agent_memory, '{details,tableName}', to_jsonb(coalesce(o.first_name, ''))) end
      from public.users o
     where o.id = ${organiserId} and ${open}
       and case when b.table_name is null then b.agent_memory is not null
                when b.name_by is not null then b.name_by = ${goneId}::uuid
                else not exists (select 1 from public.users u where u.id = any(b.name_could_be) and u.deleted_at is null) end`;
  await tx`
    update public.bookings b set name_taken_over = true, notes = null, updated_at = now()
     where ${open} and b.requested_by = ${goneId}::uuid and b.notes is not null`;
}

/**
 * The role has already moved. `noTableStates` are those in which the venue has no table for the group,
 * or was never asked. Returns true when a booking was flagged for the name change.
 * `deleted` is set when the last organiser is deleting their account (its `id` is null once it is gone).
 */
export async function bookingsChangeHands(
  tx: Tx, planId: string, organiserId: string, noTableStates: readonly string[], deleted: { id: string | null } | null = null,
): Promise<boolean> {
  const [who] = await tx<{ firstName: string; closed: boolean }[]>`
    select u.first_name, p.status in ('cancelled', 'expired', 'happened') as closed
      from public.plans p join public.users u on u.id = ${organiserId} where p.id = ${planId}`;
  if (!who) return false;
  if (deleted) await wordsLeave(tx, planId, deleted.id, organiserId);
  // The agent takes orders from the organiser it has on record: without this the new one is refused.
  await tx`update public.bookings set agent_memory = jsonb_set(agent_memory, '{organiserId}', to_jsonb(${organiserId}::text)), updated_at = now()
            where plan_id = ${planId} and agent_memory is not null`;
  // The venue never got it (a draft, tapped and waiting for 9am, or failed, also after sending): it goes
  // under the new organiser's name, and an open desk page is out of date. Not once the desk has it: a person may already have rung the venue.
  const unsent = tx`((state in ('draft', 'send_failed') or (state = 'approved' and message_count = 0))
    and not exists (select 1 from public.booking_handoffs d where d.booking_id = bookings.id and d.with_desk))`;
  await tx`update public.bookings set table_name = ${who.firstName}, state_version = state_version + 1,
             name_taken_over = name_taken_over or (${deleted !== null} and table_name is distinct from ${who.firstName} and name_by is distinct from ${organiserId}),
             agent_memory = jsonb_set(agent_memory, '{details,tableName}', to_jsonb(${who.firstName}::text))
            where plan_id = ${planId} and agent_memory is not null and ${unsent}`;
  if (who.closed) return false;

  // No reply, or a failed send the desk has, can still end in a table (a late yes, or the desk rings), so those are
  // flagged too.
  const settled = noTableStates.filter((s) => s !== "no_reply" && s !== "send_failed");
  const flagged = await tx`
    insert into public.booking_handoffs as h (booking_id, name_change_due)
    select id, true from public.bookings
     where plan_id = ${planId} and not ${unsent}
       and state <> all(case when agent_memory is null then ${noTableStates as string[]}::text[] else ${settled}::text[] end)
    on conflict (booking_id) do update set name_change_due = true, updated_at = now()
    returning booking_id`;

  const [booking] = await tx<{ id: string; placeId: string }[]>`
    select id, place_id from public.bookings
     where plan_id = ${planId} and state <> all(${[...OVER, "draft"]}::text[])
     order by created_at desc, id limit 1`;
  if (booking) await tellOrganiser(tx, planId, booking, "you_organise");
  return flagged.length > 0;
}

/**
 * The plan is called off, or nobody is left to run it: every request the agent still has open is withdrawn, with its closing
 * note to the venue. A confirmed table stays (plans/handover.ts; plans/close.ts refuses the cancel while there is one).
 */
export async function bookingsLeftBehind(tx: Tx, planId: string): Promise<void> {
  const open = await tx<{ id: string }[]>`
    select id from public.bookings
     where plan_id = ${planId} and agent_memory is not null and state <> all(${[...OVER, "confirmed"]}::text[])
     order by id for update`;
  for (const b of open) {
    const row = await loadAgentBooking(tx, planId, b.id, true);
    await runAgentEvent(tx, row, { type: "withdraw", reason: "plan_moved_on" }, { cause: "agent", by: null });
  }
  await keepReadingAfterClose(tx, planId);
}

/**
 * The organiser books a table themselves: the agent's open request makes way, and its venue is told in the same transaction.
 * A request with no answer yet is told too, but stays as it is: the desk may still have it. A venue where the
 * organiser's own table is that same night hears nothing: "no longer needed" would be untrue. Call with the plan row locked.
 */
export async function bookingsMakeWay(tx: Tx, planId: string, own: { placeId: string; slot: Date }, by: string): Promise<void> {
  const open = await tx<{ id: string; state: string; placeId: string; slot: Date }[]>`
    select id, state, place_id, requested_slot as slot from public.bookings
     where plan_id = ${planId} and agent_memory is not null and state <> all(${[...OVER, "confirmed", "send_failed"]}::text[])
     order by id for update`;
  for (const b of open) {
    const row = await loadAgentBooking(tx, planId, b.id, true);
    const same = sameTable(b, own);
    if (b.state !== "no_reply")
      await runAgentEvent(tx, row, { type: "withdraw", reason: "organiser", ...(same ? { tellVenue: false as const } : {}) }, { cause: "user", by });
    else if (!same) await runAgentEvent(tx, row, { type: "own_table_booked" }, { cause: "user", by });
  }
}
