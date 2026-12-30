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
 *
 * While staff have paused the agent, the venue or the city (console, Agents): no message leaves (the send
 * guard), a request waiting for 9am and the follow-up wait, and a venue's reply is not read by a model or acted on. It is kept, the desk
 * is asked to look, and the agent reads it once the pause is lifted. A STOP and the hard stop still count.
 * The note that tells a venue the table is not needed waits too: it goes once after the lift, while the table is still
 * ahead and the plan has no table there again. Until it has gone, nothing says the venue was told.
 *
 * A reply nobody has read may be a stop (`venue-word.ts`). Before a timer's message goes, every kept reply of that venue is
 * read, also one to a request that is over. While the reader is down, or no host may read, the message waits and the desk is asked.
 * A new reply is stored in a step of its own before it is read (`storeReply`), so it counts as unread for every other group at once.
 */
import type { Deps } from "../../../deps";
import { anyPause, pausesOn } from "../../../lib/agent-pause";
import type { Tx } from "../../../lib/db";
import type { Job } from "../../../worker/queue";
import { tillyBooking as TB } from "../../ask/agents";
import { askDeskFor, holdOf, tellOrganiser } from "../handoff";
import { ownTableHere, planMoved, sameTable, yesKept } from "./plan-moved";
import { FOR_DESK, keepReading, leaveToDesk, readKeptReplies, readWords, wordsNow } from "./venue-word";
import { AGENT_ENDED_STATES, contextFor, replyModel, runAgentEvent, settleIfMovedElsewhere, venueWrote, type AgentRow } from "./store";

const str = (v: unknown): string => {
  if (typeof v !== "string") throw new Error("payload field missing");
  return v;
};

/**
 * Locks the plan row, then the booking, the same order as the routes, so a tap and a venue reply never
 * deadlock. Another module may have moved it (a check-in): it is settled first, and what the venue writes still counts.
 * Null when the booking is gone.
 */
async function lockById(tx: Tx, bookingId: string): Promise<AgentRow | null> {
  const [owner] = await tx<{ planId: string | null }[]>`select plan_id from public.bookings where id = ${bookingId}`;
  if (!owner) return null;
  if (owner.planId) await tx`select id from public.plans where id = ${owner.planId} for update`;
  const [row] = await tx<AgentRow[]>`select b.id, b.plan_id, b.place_id, p.name as place_name, b.state, b.code, b.state_version,
      b.agent_memory, b.updated_at from public.bookings b join public.places p on p.id = b.place_id
     where b.id = ${bookingId} and b.agent_memory is not null and b.demo for update of b`;
  if (!row) return null;
  return settleIfMovedElsewhere(tx, row);
}

async function timerPayload(tx: Tx, timerRowId: string): Promise<Record<string, unknown> | null> {
  const [t] = await tx<{ payload: Record<string, unknown> | null }[]>`select payload from public.job_timers where id = ${timerRowId}`;
  return t?.payload ?? null;
}

/** How long a paused step waits before it asks again whether the pause is over. */
const PAUSED_RETRY_MS = 5 * 60_000;

const agentPaused = async (tx: Tx, row: AgentRow) => anyPause(await pausesOn(tx, "booking", { placeId: row.placeId }));

/** The step waits: the same timer again, a little later. */
async function waitForLift(tx: Tx, bookingId: string, timerRowId: string, payload: Record<string, unknown>): Promise<void> {
  await tx`insert into public.job_timers (kind, target_id, due_at, expected_version, payload)
           select kind, ${bookingId}, ${new Date(Date.now() + PAUSED_RETRY_MS)}::timestamptz, expected_version, ${tx.json(payload as never)}
             from public.job_timers where id = ${timerRowId}`;
}

/** A reply that came while the agent was paused still waits to be read. */
async function replyWaits(tx: Tx, bookingId: string): Promise<boolean> {
  const [t] = await tx`select 1 from public.job_timers where target_id = ${bookingId} and kind = 'demo_venue_delivery'
    and fired_at is null and payload ->> 'held' = 'true' limit 1`;
  return Boolean(t);
}

/**
 * Whether the plan has, or asks for, a table at this venue for that night again: the organiser's own, a newer request, or
 * one the desk was asked for. "No longer needed" would then be untrue.
 */
export async function tableWantedAgain(tx: Tx, row: AgentRow): Promise<boolean> {
  if (await ownTableHere(tx, row)) return true;
  const over = ["draft", ...AGENT_ENDED_STATES.filter((s) => s !== "confirmed" && s !== "no_reply")];
  const [asked] = await tx<{ slot: Date }[]>`select requested_slot as slot from public.bookings where id = ${row.id}`;
  const others = await tx<{ placeId: string; slot: Date }[]>`
    select place_id, requested_slot as slot from public.booking_desk_requests
     where plan_id = ${row.planId} and place_id = ${row.placeId} and status = 'open' and booking_id is distinct from ${row.id}
    union all
    select place_id, coalesce(confirmed_slot, requested_slot) as slot from public.bookings
     where plan_id = ${row.planId} and place_id = ${row.placeId} and id <> ${row.id} and agent_memory is not null
       and state <> all(${over}::text[])`;
  return others.some((o) => sameTable(o, { placeId: row.placeId, slot: asked!.slot }));
}

/**
 * The note to a venue that has not gone yet. It is not the desk's: nobody but the agent knows it is still owed. While
 * paused it waits, until the table's time: then the machine gives it up.
 */
async function fireNote(tx: Tx, row: AgentRow, timerRowId: string, payload: Record<string, unknown>, held: TB.TimerRow): Promise<Record<string, unknown>> {
  const now = new Date(Math.max(Date.now(), new Date(held.dueAt).getTime()));
  const ahead = now.getTime() < new Date(row.agentMemory.closingNote!.until).getTime();
  if (ahead) {
    const paused = await agentPaused(tx, row);
    if (paused || !(await readKeptReplies(tx, replyModel(), row, now))) {
      await waitForLift(tx, row.id, timerRowId, payload);
      return { action: paused ? "paused" : "reply_unread" };
    }
  }
  const r = await runAgentEvent(tx, row, { type: "timer_fired", timerId: held.id, tellVenue: !(await tableWantedAgain(tx, row)) }, { cause: "timer", by: null, now });
  return { action: r.first.outcome, state: r.row.state };
}

export async function fireAgentTimer(tx: Tx, bookingId: string, timerRowId: string): Promise<Record<string, unknown>> {
  const payload = await timerPayload(tx, timerRowId);
  const row = await lockById(tx, bookingId);
  if (!row || !payload) return { action: "gone" };
  const timerId = str(payload.timerId);
  const held = row.agentMemory.timers.find((t) => t.id === timerId);
  if (!held) return { action: "not_held" };
  if (TB.isNoteTimer(row.agentMemory, held)) return fireNote(tx, row, timerRowId, payload, held);
  const { withDesk } = await holdOf(tx, row.id);
  if (withDesk && held.kind !== "hard_stop") return { action: "with_desk" };
  // These two are messages: while paused they wait instead. The organiser hears once that the request has not gone.
  const paused = await agentPaused(tx, row);
  if ((held.kind === "queued_send" || held.kind === "reply_window") && paused) {
    if (held.kind === "queued_send" && payload.held !== true) await tellOrganiser(tx, row.planId, row, "not_sent_yet");
    await waitForLift(tx, row.id, timerRowId, { ...payload, held: true });
    return { action: "paused" };
  }
  const now = new Date(Math.max(Date.now(), new Date(held.dueAt).getTime()));
  // The venue may have written a stop that waits to be read, to this group or another.
  if (!paused && !(await readKeptReplies(tx, replyModel(), row, now)) && ["queued_send", "reply_window", "send_retry"].includes(held.kind)) {
    if (held.kind === "queued_send" && payload.held !== true) await tellOrganiser(tx, row.planId, row, "not_sent_yet");
    await waitForLift(tx, row.id, timerRowId, { ...payload, held: true });
    return { action: "reply_unread" };
  }
  // At the hard stop: a yes that was kept (the plan had moved, or the desk had the booking) and never acted on.
  const hardStop = held.kind === "hard_stop";
  const why = hardStop ? await planMoved(tx, row.id) : null;
  const keptYes = hardStop && (withDesk || (await replyWaits(tx, row.id)) ? await repliedYes(tx, row.id) : await yesKept(tx, row.id));
  // Every venue that has the request is told it is over, whatever it answered, unless the plan wants a table there again.
  const ownTable = hardStop && (await ownTableHere(tx, row));
  let state: string;
  let action: string;
  let noteWent = false;
  if (withDesk && row.state === "send_failed") {
    await expireFailed(tx, row);
    [state, action] = ["expired", "moved"];
  } else {
    const r = await runAgentEvent(tx, row, { type: "timer_fired", timerId, ctx: await contextFor(tx, row), ...(hardStop ? { keptYes, tellVenue: !(await tableWantedAgain(tx, row)) } : {}) }, { cause: "timer", by: null, now });
    [state, action] = [r.row.state, r.first.outcome];
    noteWent = r.row.agentMemory.closingNote?.state === "sent";
  }
  // The desk ran out of time: the organiser hears it, so they can call or walk in. A venue that replied
  // yes is never reported as not confirming. The same when a kept yes waited for the desk and the plan wants that
  // table again. If the plan went elsewhere, they were told of the yes when it came. Nor when they have their own table there.
  // Nor one that wrote back in words nobody has read yet: they may be a yes.
  const wrote = hardStop && !keptYes && (await venueWrote(tx, row.id));
  if (state === "expired" && !ownTable && (withDesk || ((keptYes || wrote) && !why)))
    await tellOrganiser(tx, row.planId, row, keptYes ? (noteWent ? "desk_expired_yes" : "desk_expired_yes_not_told") : wrote ? "desk_expired_unread" : "desk_expired");
  // The request never left: the pause was not lifted in time, or when it was the request could no longer go.
  else if (!row.agentMemory.requestKey && !why && (state === "expired" || (state === "send_failed" && payload.held === true))) await tellOrganiser(tx, row.planId, row, "not_sent");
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

/**
 * A reply nobody may act on now: the desk is asked, once, and it waits, also when the request is over (it may be a stop).
 * `again: false`: no reader can ever see all of it, so it waits for a person and is not tried again.
 */
async function keepReply(tx: Tx, row: AgentRow, messageId: string, what: "venue_reply_paused" | "venue_reply_unread", timerRowId: string,
  payload: Record<string, unknown>, again = true): Promise<void> {
  if (payload.held !== true) {
    await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
             values (${row.id}, ${row.planId}, ${row.state}, ${row.state}, 'venue', jsonb_build_object('what', ${what}::text, 'messageId', ${messageId}::text))`;
    await tx`update public.bookings set state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
    await askDeskFor(tx, row.id);
  }
  if (again) await waitForLift(tx, row.id, timerRowId, { ...payload, held: true });
}

/**
 * A venue's reply while the agent is paused. Only the fixed rules look at it, to obey a STOP (null: the
 * caller goes on). Anything else waits for the pause to be lifted. Words the rules can not read stay marked as unread.
 */
async function keepWhilePaused(tx: Tx, row: AgentRow, d: Extract<TB.DemoDelivery, { kind: "reply" }>, at: Date, timerRowId: string,
  payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  if (payload.held !== true) {
    const { event } = await TB.readVenueReply(replyModel(), row.agentMemory, d.messageId, d.text, at, { mayCallModel: () => false });
    if (event.answer === "STOP") return null;
    if (event.answer !== "UNCLEAR") await keepReading(tx, d.messageId, event);
  }
  await keepReply(tx, row, d.messageId, "venue_reply_paused", timerRowId, payload);
  return { action: "paused" };
}

/** The booking went another way while the venue's words waited. They still count for the venue: a stop is a stop. */
async function readForVenue(tx: Tx, bookingId: string, timerRowId: string, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const [row] = await tx<AgentRow[]>`select id, place_id from public.bookings where id = ${bookingId}`;
  if (!row) return { action: "gone" };
  if (!(await agentPaused(tx, row))) await readKeptReplies(tx, replyModel(), row, new Date());
  const now = await wordsNow(tx, str((payload.delivery as { messageId?: unknown } | undefined)?.messageId));
  if (now !== "waits") return { action: now };
  await waitForLift(tx, bookingId, timerRowId, payload);
  return { action: "reply_unread" };
}

type Reading = Parameters<typeof keepReading>[2];
/** Answers the agent may write back to at once. */
const MAY_WRITE_BACK: readonly string[] = ["NEEDS_INFO", "YES_UNSURE", "UNCLEAR"];

/**
 * Stores a venue's reply, once by its message id, before anybody reads it: from then on it counts as unread. The timer that
 * stored it carries the mark, so a repeat of the message does nothing, and a run that broke off after this step goes on.
 */
export async function storeReply(tx: Tx, bookingId: string, timerRowId: string): Promise<void> {
  const payload = await timerPayload(tx, timerRowId);
  const d = payload?.delivery as TB.DemoDelivery | undefined;
  if (!d || typeof d !== "object" || d.kind !== "reply" || payload!.held === true || payload!.reply) return;
  const stored = await tx`insert into public.booking_messages (booking_id, direction, wa_message_id, body)
    select id, 'inbound', ${d.messageId}, ${d.text} from public.bookings where id = ${bookingId} and agent_memory is not null and demo
    on conflict (wa_message_id) do nothing returning id`;
  if (stored.length) await tx`update public.job_timers set payload = payload || '{"reply": "stored"}' where id = ${timerRowId}`;
}

/** Takes a stored reply to act on it, once. False: a repeat. */
async function takeReply(tx: Tx, bookingId: string, timerRowId: string): Promise<boolean> {
  await storeReply(tx, bookingId, timerRowId);
  const taken = await tx`update public.job_timers set payload = payload || '{"reply": "taken"}'
    where id = ${timerRowId} and payload ->> 'reply' = 'stored' returning id`;
  return taken.length > 0;
}

export async function deliverDemo(tx: Tx, bookingId: string, timerRowId: string): Promise<Record<string, unknown>> {
  const payload = await timerPayload(tx, timerRowId);
  const row = await lockById(tx, bookingId);
  if (!row || !payload) return payload?.held === true ? readForVenue(tx, bookingId, timerRowId, payload) : { action: "gone" };
  const d = payload.delivery as TB.DemoDelivery | undefined;
  if (!d || typeof d !== "object") return { action: "bad_payload" };
  const at = new Date(Math.max(Date.now(), new Date(d.at).getTime()));
  const { withDesk } = await holdOf(tx, row.id);
  if (d.kind === "status") {
    await tx`update public.booking_messages set status = ${d.status}, updated_at = now()
              where booking_id = ${row.id} and dedupe_key = ${d.key} and status is distinct from 'read'`;
    // Whether the venue got the note that the table is not needed counts whoever has the booking.
    if (withDesk && d.key !== row.agentMemory.closingNote?.action?.key) return { action: "with_desk" };
    const r = await runAgentEvent(tx, row, { type: "message_status", key: d.key, status: d.status }, { cause: "venue", by: null, now: at });
    return { action: r.first.outcome, state: r.row.state };
  }
  // One that waited was stored then.
  if (payload.held !== true && !(await takeReply(tx, row.id, timerRowId))) return { action: "repeat" };
  if (!withDesk && (await agentPaused(tx, row))) {
    const kept = await keepWhilePaused(tx, row, d, at, timerRowId, payload);
    if (kept) return kept;
  }
  // A reading that waits for other words of the venue came with the timer: no reader is asked twice for it.
  const read = payload.reading ? { event: payload.reading as Reading, by: "kept" }
    : (await wordsNow(tx, d.messageId)) === FOR_DESK ? FOR_DESK : await readWords(replyModel(), row.agentMemory, d.messageId, d.text, at);
  if (!read || read === FOR_DESK) {
    if (read) await leaveToDesk(tx, d.messageId);
    await keepReply(tx, row, d.messageId, "venue_reply_unread", timerRowId, payload, !read);
    return { action: read ?? "reply_unread" };
  }
  const { by } = read;
  // It asks for an answer, and the venue may have written more that nobody has read: that is read first. All is saved in one order.
  const othersRead = withDesk || !MAY_WRITE_BACK.includes(read.event.answer) || (await readKeptReplies(tx, replyModel(), row, at, read.event));
  const event = await keepReading(tx, d.messageId, read.event);
  // The desk may have taken the booking while this waited: it has the words already.
  if (withDesk && payload.held === true && event.answer !== "STOP") return { action: "with_desk" };
  // The desk decides what the venue said. An opt-out is not theirs to decide: it applies at once.
  if (withDesk && event.answer !== "STOP") {
    await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
             values (${row.id}, ${row.planId}, ${row.state}, ${row.state}, 'venue',
                     jsonb_build_object('what', 'venue_reply_kept', 'messageId', ${d.messageId}::text))`;
    // A desk page opened before this reply is out of date: its buttons ask for a reload.
    await tx`update public.bookings set state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
    return { action: "with_desk" };
  }
  if (!othersRead && MAY_WRITE_BACK.includes(event.answer)) {
    await keepReply(tx, row, d.messageId, "venue_reply_unread", timerRowId, { ...payload, reading: event });
    return { action: "reply_unread" };
  }
  const r = await runAgentEvent(tx, row, event, { cause: "venue", by: null, now: at });
  if (withDesk && r.row.state === "venue_opted_out") await tellOrganiser(tx, row.planId, row, "desk_venue_stop");
  return { action: r.first.outcome, state: r.row.state, readBy: by };
}

export const agentJobHandlers: Record<string, (deps: Deps, job: Job) => Promise<Record<string, unknown>>> = {
  /** pb5: one of the booking machine's timers. The sweep names the booking `planId` in the payload. */
  "booking.agent_timer": (deps, job) => deps.db.service(null, (tx) => fireAgentTimer(tx, str(job.payload.planId), str(job.payload.timerId))),
  /** pb5: a demo venue's status or reply. */
  "booking.demo_delivery": async (deps, job) => {
    const [bookingId, timerId] = [str(job.payload.planId), str(job.payload.timerId)];
    // A step of its own: reading takes seconds, and until it is done the words may be a stop to everybody else.
    await deps.db.service(null, (tx) => storeReply(tx, bookingId, timerId));
    return deps.db.service(null, (tx) => deliverDemo(tx, bookingId, timerId));
  },
};
