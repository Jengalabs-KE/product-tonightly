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
import type { tillyBooking as TB } from "../../ask/agents";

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

/** What the booking screen says about a plan that moved, or about a yes that came while it had. */
export async function movedLine(tx: Tx, b: { id: string; state: string; placeName: string }): Promise<{ why: PlanMoved | null; headline: string; line: string; saidYes: boolean } | null> {
  if (!OPEN.includes(b.state)) return null;
  const why = await planMoved(tx, b.id);
  // The venue's latest answer: a kept one still waits for a person; one the machine read is in the state.
  const [last] = await tx<{ kept: boolean; yes: boolean }[]>`
    select detail ->> 'what' = ${KEPT} as kept, coalesce((detail ->> 'saidYes')::boolean, false) as yes
      from public.booking_events where booking_id = ${b.id} and detail ->> 'what' in (${KEPT}, 'venue_reply') order by seq desc limit 1`;
  const saidYes = Boolean(last?.kept && last.yes);
  if (!why) {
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
  return saidYes
    ? { why, headline: "The venue said yes, but your plan changed", line: `${b.placeName} said yes, but ${now}. Nothing is booked there. If you don’t need the table, withdraw the request and we tell them.`, saidYes }
    : { why, headline: "Your plan changed after we asked", line: `We asked ${b.placeName} for a table, but ${now}. A yes from them books nothing now. If you don’t need the table, withdraw the request.`, saidYes };
}
