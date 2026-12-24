/**
 * The booking agent's two timer kinds (pb5), fired by the worker's job_timers sweep.
 *
 * - `booking_agent`: one of the machine's own timers (reply window, follow-up, hard stop, counter hold...).
 *   The timer row is the clock: when the sweep fires it, it is due, so the machine is run at the later of
 *   now and the timer's due time. The machine ignores a timer it no longer holds.
 * - `demo_venue_delivery`: the demo venue's side, as a gateway's webhooks would bring it: a delivered or
 *   read status, or a reply. A reply is stored (made-up words only), read by rules and then the reply
 *   model, and handed to the machine as its reading only.
 *
 * Each runs in one transaction with the booking row locked; a repeat does nothing new.
 *
 * pf25: once a person on the desk has taken the booking (put back or not), the agent does nothing with
 * it: only the hard stop still runs, and a venue's reply is kept for the desk to read, with one log row
 * (a STOP is obeyed at once).
 */
import type { Deps } from "../../../deps";
import type { Tx } from "../../../lib/db";
import type { Job } from "../../../worker/queue";
import { tillyBooking as TB } from "../../ask/agents";
import { holdOf, tellOrganiser } from "../handoff";
import { ownTableHere, planMoved, yesKept } from "./plan-moved";
import { AGENT_ENDED_STATES, contextFor, replyModel, runAgentEvent, settleIfMovedElsewhere, type AgentRow } from "./store";

const str = (v: unknown): string => {
  if (typeof v !== "string") throw new Error("payload field missing");
  return v;
};

/**
 * Locks the plan row, then the booking, the same order as the routes, so a tap and a venue reply never
 * deadlock. Null when the booking is gone or another module already moved it (its timers are cancelled).
 */
async function lockById(tx: Tx, bookingId: string): Promise<AgentRow | null> {
  const [owner] = await tx<{ planId: string | null }[]>`select plan_id from public.bookings where id = ${bookingId}`;
  if (!owner) return null;
  if (owner.planId) await tx`select id from public.plans where id = ${owner.planId} for update`;
  const [row] = await tx<AgentRow[]>`select b.id, b.plan_id, b.place_id, p.name as place_name, b.state, b.code, b.state_version,
      b.agent_memory, b.updated_at from public.bookings b join public.places p on p.id = b.place_id
     where b.id = ${bookingId} and b.agent_memory is not null and b.demo for update of b`;
  if (!row) return null;
  if (row.state !== row.agentMemory.state) {
    await settleIfMovedElsewhere(tx, row);
    return null;
  }
  return row;
}

async function timerPayload(tx: Tx, timerRowId: string): Promise<Record<string, unknown> | null> {
  const [t] = await tx<{ payload: Record<string, unknown> | null }[]>`select payload from public.job_timers where id = ${timerRowId}`;
  return t?.payload ?? null;
}

export async function fireAgentTimer(tx: Tx, bookingId: string, timerRowId: string): Promise<Record<string, unknown>> {
  const payload = await timerPayload(tx, timerRowId);
  const row = await lockById(tx, bookingId);
  if (!row || !payload) return { action: "gone" };
  const timerId = str(payload.timerId);
  const held = row.agentMemory.timers.find((t) => t.id === timerId);
  if (!held) return { action: "not_held" };
  const { withDesk } = await holdOf(tx, row.id);
  if (withDesk && held.kind !== "hard_stop") return { action: "with_desk" };
  const now = new Date(Math.max(Date.now(), new Date(held.dueAt).getTime()));
  // At the hard stop: a yes that was kept (the plan had moved, or the desk had the booking) and never acted on.
  const hardStop = held.kind === "hard_stop";
  const why = hardStop ? await planMoved(tx, row.id) : null;
  const keptYes = hardStop && (withDesk ? await repliedYes(tx, row.id) : await yesKept(tx, row.id));
  // Every venue that has the request is told it is over, whatever it answered, unless the organiser booked their own table there.
  const ownTable = hardStop && (await ownTableHere(tx, row));
  let state: string;
  let action: string;
  if (withDesk && row.state === "send_failed") {
    await expireFailed(tx, row);
    [state, action] = ["expired", "moved"];
  } else {
    const r = await runAgentEvent(tx, row, { type: "timer_fired", timerId, ctx: await contextFor(tx, row), ...(hardStop ? { keptYes, tellVenue: !ownTable } : {}) }, { cause: "timer", by: null, now });
    [state, action] = [r.row.state, r.first.outcome];
  }
  // The desk ran out of time: the organiser hears it, so they can call or walk in. A venue that replied
  // yes is never reported as not confirming. The same when a kept yes waited for the desk and the plan wants that
  // table again. If the plan went elsewhere, they were told of the yes when it came. Nor when they have their own table there.
  if (state === "expired" && !ownTable && (withDesk || (keptYes && !why)))
    await tellOrganiser(tx, row.planId, row, keptYes ? "desk_expired_yes" : "desk_expired");
  return { action, state };
}

/**
 * The hard stop of a held request that failed to send. The booking machine has no hard stop in this
 * state, so the row, its copy of the state and the plan are ended here.
 */
async function expireFailed(tx: Tx, row: AgentRow): Promise<void> {
  const memory = { ...row.agentMemory, state: "expired", timers: [] };
  await tx`update public.bookings set state = 'expired', state_version = state_version + 1, agent_memory = ${tx.json(memory as never)},
             updated_at = now() where id = ${row.id}`;
  await tx`update public.plans set status = 'locked', state_version = state_version + 1, updated_at = now()
            where id = ${row.planId} and status = 'booking' and not exists (
              select 1 from public.bookings o where o.plan_id = ${row.planId} and o.id <> ${row.id}
                 and o.state <> all(${["draft", ...AGENT_ENDED_STATES.filter((s) => s !== "confirmed")]}::text[]))`;
  await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
           values (${row.id}, ${row.planId}, 'send_failed', 'expired', 'timer', jsonb_build_object('what', 'hard_stop'))`;
}

/** Whether the last clear answer kept for the desk was a yes. */
async function repliedYes(tx: Tx, bookingId: string): Promise<boolean> {
  const [last] = await tx<{ answer: string }[]>`select parsed_answer as answer from public.booking_messages
    where booking_id = ${bookingId} and direction = 'inbound' and parsed_answer in ('yes', 'yes_unsure', 'no')
    order by created_at desc, id limit 1`;
  return last !== undefined && last.answer !== "no";
}

export async function deliverDemo(tx: Tx, bookingId: string, timerRowId: string): Promise<Record<string, unknown>> {
  const payload = await timerPayload(tx, timerRowId);
  const row = await lockById(tx, bookingId);
  if (!row || !payload) return { action: "gone" };
  const d = payload.delivery as TB.DemoDelivery | undefined;
  if (!d || typeof d !== "object") return { action: "bad_payload" };
  const at = new Date(Math.max(Date.now(), new Date(d.at).getTime()));
  const { withDesk } = await holdOf(tx, row.id);
  if (d.kind === "status") {
    await tx`update public.booking_messages set status = ${d.status}, updated_at = now()
              where booking_id = ${row.id} and dedupe_key = ${d.key} and status is distinct from 'read'`;
    if (withDesk) return { action: "with_desk" };
    const r = await runAgentEvent(tx, row, { type: "message_status", key: d.key, status: d.status }, { cause: "venue", by: null, now: at });
    return { action: r.first.outcome, state: r.row.state };
  }
  // A reply: stored once by its message id (a repeat changes nothing), then read.
  const stored = await tx`insert into public.booking_messages (booking_id, direction, wa_message_id, body)
    values (${row.id}, 'inbound', ${d.messageId}, ${d.text}) on conflict (wa_message_id) do nothing returning id`;
  if (!stored.length) return { action: "repeat" };
  const { event, by } = await TB.readVenueReply(replyModel(), row.agentMemory, d.messageId, d.text, at);
  await tx`update public.booking_messages set parsed_answer = ${event.answer.toLowerCase()}, parse_confidence = ${event.confidence},
            updated_at = now() where wa_message_id = ${d.messageId}`;
  // The desk decides what the venue said. An opt-out is not theirs to decide: it applies at once.
  if (withDesk && event.answer !== "STOP") {
    await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
             values (${row.id}, ${row.planId}, ${row.state}, ${row.state}, 'venue',
                     jsonb_build_object('what', 'venue_reply_kept', 'messageId', ${d.messageId}::text))`;
    // A desk page opened before this reply is out of date: its buttons ask for a reload.
    await tx`update public.bookings set state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
    return { action: "with_desk" };
  }
  const r = await runAgentEvent(tx, row, event, { cause: "venue", by: null, now: at });
  if (withDesk && r.row.state === "venue_opted_out") await tellOrganiser(tx, row.planId, row, "desk_venue_stop");
  return { action: r.first.outcome, state: r.row.state, readBy: by };
}

export const agentJobHandlers: Record<string, (deps: Deps, job: Job) => Promise<Record<string, unknown>>> = {
  /** pb5: one of the booking machine's timers. The sweep names the booking `planId` in the payload. */
  "booking.agent_timer": (deps, job) => deps.db.service(null, (tx) => fireAgentTimer(tx, str(job.payload.planId), str(job.payload.timerId))),
  /** pb5: a demo venue's status or reply. */
  "booking.demo_delivery": (deps, job) => deps.db.service(null, (tx) => deliverDemo(tx, str(job.payload.planId), str(job.payload.timerId))),
};
