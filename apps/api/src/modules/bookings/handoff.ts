/**
 * pf25: booking hand-offs. Who has a booking now (the booking agent, a person on the desk, a new
 * organiser), what the screens say about it, and how the organiser is told.
 *
 * `booking_handoffs` holds it. The desk writes it through the console's SQL actions (take over,
 * put back, resolve); this file reads it for the API and records what the API itself does. The
 * organiser is told by a row in their Activity; services/notify writes the words. Nothing here
 * sends a message to a venue or a person.
 *
 * Lock the plan row before calling anything that writes.
 */
import type { BookingHandoff } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { ApiError, notFound } from "../../lib/errors";
import { movedLine } from "./agent/plan-moved";

export const DESK_LINE = "Our desk is handling this booking. Nothing is booked until the venue says yes.";
export const NAME_CHANGE_LINE = "You run this plan now. The venue still has the old name for the table. Tell them, then tap the button.";
/** pxL2: the last organiser deleted their account, and their name and note went with it. */
export const NEW_NAME_LINE = "Your name is on this now. Add a note if the place should know something.";
export const deskAsks = (question: string) => `Our desk asks: ${question}`;

export interface Hold {
  /** The staff member who has it, or null. */
  holder: string | null;
  /** A person has taken it (put back or not): the agent and the organiser's agent buttons stay off. */
  withDesk: boolean;
  question: string | null;
  nameChangeDue: boolean;
}

const NONE: Hold = { holder: null, withDesk: false, question: null, nameChangeDue: false };

export async function holdOf(tx: Tx, bookingId: string): Promise<Hold> {
  const [h] = await tx<Hold[]>`select holder, with_desk, question, name_change_due from public.booking_handoffs where booking_id = ${bookingId}`;
  return h ?? NONE;
}

/** The booking agent handed this to the desk: it goes into the desk queue. */
export async function askDeskFor(tx: Tx, bookingId: string): Promise<void> {
  await tx`insert into public.booking_handoffs as h (booking_id, asked_at) values (${bookingId}, now())
           on conflict (booking_id) do update set asked_at = coalesce(h.asked_at, excluded.asked_at), updated_at = now()`;
}

export type HandoffNotice = "desk" | "desk_expired" | "desk_expired_yes" | "desk_expired_yes_not_told" | "desk_expired_unread" | "desk_venue_stop" | "plan_moved_yes" | "plan_moved_reply"
  | "plan_moved_unsent" | "not_sent_yet" | "not_sent" | "you_organise";

/** A row in the organiser's Activity. None on a plan that is called off or over. */
export async function tellOrganiser(tx: Tx, planId: string, booking: { id: string; placeId: string }, what: HandoffNotice): Promise<void> {
  await tx`insert into public.notifications (user_id, type, payload)
    select p.organiser_id, 'plan_booking_handoff',
           jsonb_build_object('planId', p.id, 'bookingId', ${booking.id}::uuid, 'placeId', ${booking.placeId}::uuid, 'handoff', ${what}::text)
      from public.plans p
     where p.id = ${planId} and p.organiser_id is not null and p.status not in ('cancelled', 'expired', 'happened')`;
}

/** "Fri 6 Dec at 8:00pm" in the plan's city. */
function when(at: Date, zone: string): string {
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short" }).format(at);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true })
    .format(at).replace(/\s/g, "").toLowerCase();
  return `${day} at ${time}`;
}

interface Row extends Hold {
  state: string;
  placeName: string;
  agent: boolean;
  partySize: number;
  code: string;
  slot: Date;
  timeZone: string | null;
  firstName: string | null;
  newName: boolean;
}

/** What the screens show about a hand-off, or null when there is nothing to say. */
export async function handoffView(tx: Tx, booking: { id: string }, isOrganiser: boolean): Promise<BookingHandoff | null> {
  const [r] = await tx<Row[]>`
    select h.holder, coalesce(h.with_desk, false) as with_desk, h.question, coalesce(h.name_change_due, false) as name_change_due,
           b.state, b.agent_memory is not null as agent, pl.name as place_name, b.party_size, b.code,
           coalesce(b.confirmed_slot, b.requested_slot) as slot, c.time_zone, u.first_name,
           -- Until it goes out, or this organiser has tapped send themselves. Not over a first name they had before.
           b.name_taken_over and b.table_name = u.first_name and b.agent_memory is not null and b.state in ('draft', 'approved') and b.message_count = 0
             and not exists (select 1 from public.user_approvals a where a.target_table = 'bookings' and a.target_id = b.id
                              and a.action = 'booking_send' and a.user_id = p.organiser_id and a.used_at is not null) as new_name
      from public.bookings b
      left join public.booking_handoffs h on h.booking_id = b.id
      join public.places pl on pl.id = b.place_id
      join public.plans p on p.id = b.plan_id
      left join public.cities c on c.id = p.city_id
      left join public.users u on u.id = p.organiser_id
     where b.id = ${booking.id}`;
  if (!r) return null;
  const nameChange = isOrganiser && r.nameChangeDue && r.firstName
    ? {
        name: r.firstName,
        messageToSend: `Hi, about our table for ${r.partySize} on ${when(r.slot, r.timeZone ?? "Africa/Nairobi")}, ref ${r.code}: please put it under ${r.firstName} now. Thank you.`,
      }
    : null;
  if (r.withDesk) {
    // The desk's question is for the organiser; friends see only that the desk has it.
    const line = isOrganiser && r.state === "needs_info" && r.question ? deskAsks(r.question) : DESK_LINE;
    return { withDesk: true, line, nameChange };
  }
  // A plan that moved comes first: the venue is not asked to rename a table the group may not want.
  const moved = r.agent ? await movedLine(tx, { id: booking.id, state: r.state, placeName: r.placeName }, isOrganiser) : null;
  // A plan that is called off or over has nothing to hand on; the booking's own status says it.
  if (moved) return moved.why === "over" ? null : { withDesk: false, line: moved.line, nameChange: null };
  if (nameChange) return { withDesk: false, line: NAME_CHANGE_LINE, nameChange };
  return isOrganiser && r.newName ? { withDesk: false, line: NEW_NAME_LINE, nameChange: null, newName: true } : null;
}

/**
 * The new organiser tapped "I told the venue": the table goes under their name. Call with the plan
 * locked and the caller already checked as its organiser.
 */
export async function confirmNameTold(tx: Tx, plan: { id: string; status: string }, bookingId: string, userId: string): Promise<void> {
  if (["cancelled", "expired", "happened"].includes(plan.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
  const [b] = await tx<{ state: string }[]>`select state from public.bookings where id = ${bookingId} and plan_id = ${plan.id} for update`;
  if (!b) throw notFound("No such booking.");
  const cleared = await tx`update public.booking_handoffs set name_change_due = false, updated_at = now()
                            where booking_id = ${bookingId} and name_change_due returning booking_id`;
  if (!cleared.length) throw new ApiError(409, "conflict", "The venue already has the right name.");
  const [u] = await tx<{ firstName: string }[]>`select first_name from public.users where id = ${userId}`;
  // The booking agent keeps its own copy of the name: both change together.
  await tx`update public.bookings set table_name = ${u!.firstName},
             agent_memory = case when agent_memory is null then null else jsonb_set(agent_memory, '{details,tableName}', to_jsonb(${u!.firstName}::text)) end,
             state_version = state_version + 1, updated_at = now()
            where id = ${bookingId}`;
  await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
           values (${bookingId}, ${plan.id}, ${b.state}, ${b.state}, 'user', jsonb_build_object('what', 'name_change_told', 'by', private.actor()))`;
}
