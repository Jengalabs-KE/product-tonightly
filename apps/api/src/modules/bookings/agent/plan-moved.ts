/**
 * pxagent: the booking agent acts on a request only while the plan still wants that table.
 *
 * The rule is the desk's own, in one place: `private.pf25_plan_moved`. `runAgentEvent` (store.ts) asks it
 * in the transaction of the confirm, with the plan row locked, before the booking machine sees the event.
 * While the plan has moved (another place, day or time, the group votes again, or it has a table):
 * - a venue's yes, other time or question is kept for the desk, and the organiser is told. A no and a
 *   STOP still count.
 * - nothing that asks for the table goes out: no request, no reminder, no answer, no acceptance.
 * A plan that is called off or over closes the request, with a closing note if the venue has it. If the
 * group picks the same place and time again, the next yes counts, and the desk can confirm a kept one.
 */
import type { Tx } from "../../../lib/db";
import { tillyBooking as TB } from "../../ask/agents";

export type PlanMoved = "over" | "booked" | "voting" | "changed";

/** Why the plan no longer wants this table, or null. Call with the plan row locked to act on the answer. */
export async function planMoved(tx: Tx, bookingId: string): Promise<PlanMoved | null> {
  const [r] = await tx<{ why: PlanMoved | null }[]>`select private.pf25_plan_moved(${bookingId}) as why`;
  return r?.why ?? null;
}

/** The venue may still answer, or the organiser may still act, before a table is confirmed. */
const OPEN: readonly string[] = ["approved", "sending", "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info",
  "counter_offered", "deposit_info", "human_review", "no_reply"];

/** Whether this event could confirm the table or ask the venue for it. Everything else goes on as before. */
export function asksForTable(m: TB.Booking, ev: TB.BookingEvent): boolean {
  if (ev.type === "approve") return true;
  if (!OPEN.includes(m.state)) return false;
  switch (ev.type) {
    case "venue_reply": return ev.answer !== "NO" && ev.answer !== "STOP";
    case "message_status": return m.state === "counter_offered" && ev.key === m.counter?.acceptKey && ev.status !== "failed";
    case "timer_fired": return ["queued_send", "send_retry", "reply_window"].includes(m.timers.find((t) => t.id === ev.timerId)?.kind ?? "");
    case "accept_counter":
    case "keep_waiting": return true;
    default: return false;
  }
}

/** The log row (`booking_events.detail ->> 'what'`) of an answer kept because the plan had moved. */
export const KEPT = "kept_plan_moved";

/**
 * Whether the last clear answer kept for a person was a yes, the desk's rule (`repliedYes` in jobs.ts): a question or another
 * time sent after a yes does not hide it; only a no does.
 */
export async function yesKept(tx: Tx, bookingId: string): Promise<boolean> {
  const [last] = await tx<{ yes: boolean }[]>`
    select coalesce((detail ->> 'saidYes')::boolean, false) as yes from public.booking_events
     where booking_id = ${bookingId}
       and ((detail ->> 'what' = ${KEPT} and (detail ->> 'saidYes')::boolean)
            or (detail ->> 'what' in (${KEPT}, 'venue_reply') and detail ->> 'answer' = 'NO'))
     order by seq desc limit 1`;
  return last?.yes ?? false;
}

/** Two bookings are for the same night out when their tables are closer than this. */
const SAME_NIGHT_MS = 12 * 3600_000;
export const sameTable = (a: { placeId: string; slot: Date }, b: { placeId: string; slot: Date }): boolean =>
  a.placeId === b.placeId && Math.abs(a.slot.getTime() - b.slot.getTime()) < SAME_NIGHT_MS;

/** Whether the organiser booked their own table at this venue for that night. The venue must not hear it is not needed. */
export async function ownTableHere(tx: Tx, b: { id: string; planId: string; placeId: string }): Promise<boolean> {
  const [asked] = await tx<{ slot: Date }[]>`select requested_slot as slot from public.bookings where id = ${b.id}`;
  const own = await tx<{ placeId: string; slot: Date }[]>`
    select place_id, coalesce(confirmed_slot, requested_slot) as slot from public.bookings
     where plan_id = ${b.planId} and place_id = ${b.placeId} and route in ('call_self', 'self_whatsapp', 'walk_in')
       and state not in ('declined', 'expired', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue', 'no_show', 'released')`;
  return own.some((o) => sameTable(o, { placeId: b.placeId, slot: asked!.slot }));
}

/** What the booking screen says about a plan that moved, or about a yes that came while it had. */
export async function movedLine(tx: Tx, b: { id: string; state: string; placeName: string }, organiser = true): Promise<{ why: PlanMoved | null; headline: string; line: string; saidYes: boolean } | null> {
  if (!OPEN.includes(b.state)) return null;
  const why = await planMoved(tx, b.id);
  const saidYes = await yesKept(tx, b.id);
  if (!why) {
    // The plan wants this table again and the venue has since made an offer or asked for a deposit: that is the organiser's to answer.
    if (b.state === "counter_offered" || b.state === "deposit_info") return null;
    return saidYes
      ? { why, headline: "Our desk is checking the venue’s yes", line: `${b.placeName} said yes while your plan was changing. Our desk checks it with them. Nothing is booked yet.`, saidYes }
      : null;
  }
  const now = {
    over: "this plan is called off or over",
    booked: "your plan already has a table",
    voting: "the group is choosing again",
    changed: "your plan’s place or time has changed since",
  }[why];
  // The note has not gone, or the host has not said yet that it arrived: say so, and not that a tap would send it.
  const [kept] = await tx<{ m: TB.Booking }[]>`select agent_memory as m from public.bookings where id = ${b.id}`;
  const owed = kept && TB.noteLine(kept.m);
  if (owed) return saidYes
    ? { why, headline: "The venue said yes, but your plan changed", line: `${b.placeName} said yes, but ${now}. Nothing is booked there. ${owed}`, saidYes }
    : { why, headline: "Your plan changed after we asked", line: `We asked ${b.placeName} for a table, but ${now}. A yes from them books nothing now. ${owed}`, saidYes };
  // Read from what went out: a note stopped by a staff pause was not told, and one that came back as failed was not either.
  // It is "told" only once the host said that it arrived.
  const [told] = await tx`select 1 from public.booking_messages where booking_id = ${b.id} and direction = 'outbound' and status in ('delivered', 'read')
    and split_part(dedupe_key, ':', 2) in ('closing', 'counter_release') limit 1`;
  const next = told ? "We told them you don’t need the table." : null;
  // Only the organiser can withdraw, and only theirs is "your request".
  const withdraw = organiser ? " If you don’t need the table, withdraw the request." : "";
  const Whose = organiser ? "Your" : "The";
  // Nothing has gone out: do not say that we asked. The next timer takes it back.
  if (b.state === "approved") return { why, headline: `${Whose} request has not gone out`, line: `${Whose} request to ${b.placeName} has not gone out, and ${now}. Nothing is booked.${withdraw}`, saidYes };
  // Going out right now: we do not know yet if they got it.
  if (b.state === "sending") return { why, headline: "Your plan changed", line: `${Whose} request to ${b.placeName} may have gone out, but ${now}. A yes from them books nothing now.${withdraw}`, saidYes };
  return saidYes
    ? { why, headline: "The venue said yes, but your plan changed", line: `${b.placeName} said yes, but ${now}. Nothing is booked there.${next ? ` ${next}` : organiser ? " If you don’t need the table, withdraw the request and we tell them." : ""}`, saidYes }
    : { why, headline: "Your plan changed after we asked", line: `We asked ${b.placeName} for a table, but ${now}. A yes from them books nothing now.${next ? ` ${next}` : withdraw}`, saidYes };
}
