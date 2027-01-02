/**
 * The booking agent on the database (pb5; services/agents/src/booking/DESIGN.md part 3).
 *
 * One event at a time, in the caller's transaction, with the booking row locked:
 * 1. Load the row and the machine's state (`bookings.agent_memory`).
 * 2. Run the executor: `next` for the event, then each action in order.
 * 3. For every step that moved or stayed, write in this order: the `bookings` row (state, version,
 *    counters, the machine's state), one `booking_events` row, then the step's sends
 *    (`booking_messages`, `agent_actions`), its timers, and `audit_log` last.
 *
 * Demo venues only (the database refuses anything else). A send goes to the demo venue: its statuses
 * and its reply are written as `demo_venue_delivery` timers and arrive through the worker, as a real
 * gateway's webhooks would. The venue's words are read by rules, then the reply model: the recorded
 * stand-in unless `TILLY_BOOKING_READER=live` switches to the configured provider.
 */
import { randomInt } from "node:crypto";
import type { Tx } from "../../../lib/db";
import { isoReq } from "../../../lib/db";
import { ApiError, notFound } from "../../../lib/errors";
import { anyPause, bookingOffLine, pausesOn } from "../../../lib/agent-pause";
import { venueVerdicts } from "../../../lib/venue-guard";
import { alertChange } from "../../plans/night";
import type { BookingHandoff } from "@tonightly/contracts";
import { askDeskFor, handoffView, tellOrganiser } from "../handoff";
import { venueWord } from "./venue-word";
import { asksForTable, KEPT, movedLine, planMoved, type PlanMoved } from "./plan-moved";
import { tillyBooking as TB, providerFromEnv, withRedaction, type ModelProvider } from "../../ask/agents";

type Machine = TB.Booking;

export interface AgentRow {
  id: string;
  planId: string;
  placeId: string;
  placeName: string;
  state: TB.BookingState;
  code: string;
  stateVersion: number;
  agentMemory: Machine;
  updatedAt: Date;
}

/** States after which the plan has no live booking attempt (as the G4 routes count them). */
const ENDED: readonly string[] = ["confirmed", "declined", "no_reply", "expired", "send_failed", "withdrawn", "cancelled_by_user",
  "cancelled_by_venue", "venue_opted_out", "completed", "no_show", "released"];
/** States in which the venue has, or may get, the request: the plan is "booking". */
const LIVE: readonly string[] = ["approved", "sending", "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info",
  "counter_offered", "deposit_info", "human_review"];

/** The reply reader's model: the recorded stand-in, or the configured provider when switched on. */
let readerOverride: ModelProvider | null = null;
/** Built once: the chain remembers which hosts are resting or struck off, so it must outlive one reply. */
let liveReader: ModelProvider | null = null;
export function replyModel(): ModelProvider {
  if (readerOverride) return readerOverride;
  if (process.env.TILLY_BOOKING_READER !== "live") return TB.demoReplyModel();
  return (liveReader ??= withRedaction(providerFromEnv()));
}
/** Tests only: read replies with this model. Pass null to go back to the default. */
export function setReplyModelForTests(m: ModelProvider | null): void {
  readerOverride = m;
  liveReader = null;
}

export function newCode(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += abc[randomInt(0, abc.length)];
  return `TNL-${s}`;
}

const SELECT = (tx: Tx) => tx`b.id, b.plan_id, b.place_id, p.name as place_name, b.state, b.code, b.state_version, b.agent_memory, b.updated_at`;

export async function loadAgentBooking(tx: Tx, planId: string, bookingId: string, forUpdate: boolean): Promise<AgentRow> {
  const rows = forUpdate
    ? await tx<AgentRow[]>`select ${SELECT(tx)} from public.bookings b join public.places p on p.id = b.place_id
        where b.id = ${bookingId} and b.plan_id = ${planId} and b.agent_memory is not null for update of b`
    : await tx<AgentRow[]>`select ${SELECT(tx)} from public.bookings b join public.places p on p.id = b.place_id
        where b.id = ${bookingId} and b.plan_id = ${planId} and b.agent_memory is not null`;
  if (!rows[0]) throw notFound("No such booking.");
  return forUpdate ? settleIfMovedElsewhere(tx, rows[0]) : rows[0];
}

/**
 * Another module moved this booking (G4's self booking withdraws it; a check-in completes it) without the
 * machine. The row's state wins: the machine is told it is over and its timers and the venue's scripted
 * answers are cancelled, so nothing writes the old state back. Call with the booking row locked.
 */
export async function settleIfMovedElsewhere(tx: Tx, row: AgentRow): Promise<AgentRow> {
  if (row.state === row.agentMemory.state) return row;
  await tx`update public.job_timers set fired_at = now(), result = 'cancelled', updated_at = now()
            where target_id = ${row.id} and kind in ('booking_agent', 'demo_venue_delivery') and fired_at is null
              and not (kind = 'demo_venue_delivery' and coalesce(payload ->> 'held', '') = 'true')`; // words that wait to be read count for the venue, not for this booking
  const memory = { ...row.agentMemory, state: row.state, timers: [] };
  await tx`update public.bookings set agent_memory = ${tx.json(memory as never)} where id = ${row.id}`;
  return { ...row, agentMemory: memory as Machine };
}

/** The plan's latest Tilly booking, or null. */
export async function latestAgentBooking(tx: Tx, planId: string): Promise<AgentRow | null> {
  const [row] = await tx<AgentRow[]>`select ${SELECT(tx)} from public.bookings b join public.places p on p.id = b.place_id
    where b.plan_id = ${planId} and b.agent_memory is not null order by b.created_at desc, b.id desc limit 1`;
  return row ?? null;
}

/** Writes a new draft: the machine's state and the row together. */
export async function insertDraft(tx: Tx, input: {
  planId: string; placeId: string; userId: string; attempt: number; details: TB.RequestDetails;
}): Promise<AgentRow> {
  const id = (await tx<{ id: string }[]>`select gen_random_uuid() as id`)[0]!.id;
  const machine = TB.createBooking({ id, planId: input.planId, organiserId: input.userId, attempt: input.attempt, details: input.details });
  await tx`
    insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, acceptable_window,
                                 party_size, table_name, notes, code, demo, agent_memory)
    values (${id}, ${input.planId}, ${input.placeId}, ${input.userId}, ${input.attempt}, 'whatsapp', 'draft',
            ${new Date(input.details.slot)}, tstzrange(${new Date(input.details.windowFrom)}, ${new Date(input.details.windowTo)}, '[]'),
            ${input.details.partySize}, ${input.details.tableName}, ${input.details.notes}, ${newCode()}, true, ${tx.json(machine as never)})`;
  await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
           values (${id}, ${input.planId}, null, 'draft', 'user', jsonb_build_object('what', 'tilly_draft', 'demo', true, 'by', private.actor()))`;
  return loadAgentBooking(tx, input.planId, id, true);
}

export interface RunOptions {
  cause: "user" | "venue" | "timer" | "agent";
  /** Who tapped, for the group alert; null for the venue or a timer. */
  by: string | null;
  now?: Date;
  /**
   * The new tap this event carries (the request, a counter acceptance, a cancel). The caller spends it
   * with `useApproval` in the same transaction once the step used it; until then the send port lets
   * only this one through unspent. Every other send must go out under an approval already spent.
   */
  freshApprovalId?: string;
}

/**
 * The send context of 8.1 for a demo venue, read right before each message: opted in while it is still on the demo list,
 * the venue's own stop, and the staff pauses. Words of the venue that nobody has read yet may be a stop: they pause it.
 */
async function demoFacts(tx: Tx, placeId: string): Promise<{ venue: TB.VenueOptIn; pauses: TB.Pauses }> {
  const [d] = await tx<{ n: number }[]>`select count(*)::int as n from public.demo_venues where place_id = ${placeId}`;
  const word = await venueWord(tx, placeId);
  return { venue: { exists: (d?.n ?? 0) > 0, optedOut: word.stopped, paused: word.unread }, pauses: await pausesOn(tx, "booking", { placeId }) };
}

async function scriptOf(tx: Tx, placeId: string): Promise<TB.DemoScript | null> {
  const [d] = await tx<{ script: string }[]>`select script from public.demo_venues where place_id = ${placeId}`;
  return d && TB.isDemoScript(d.script) ? d.script : null;
}

async function sendContext(tx: Tx, m: Machine): Promise<TB.SendContext> {
  const f = await demoFacts(tx, m.details.placeId);
  const others = await tx<{ id: string; intent: "request" | "hold"; state: string }[]>`
    select id, intent, state from public.bookings where plan_id = ${m.planId} and id <> ${m.id}`;
  return { venue: { ...f.venue, openNow: true }, pauses: f.pauses, attempt: m.attempt, others: others.map((o) => ({ bookingId: o.id, kind: o.intent, state: o.state })) };
}

/** The machine's state for an approve or timer event, read from the database now. */
export async function contextFor(tx: Tx, row: AgentRow): Promise<TB.SendContext> {
  return sendContext(tx, row.agentMemory);
}

/** Only ids, states and names of steps leave the machine for the log: never words or names. */
function eventDetail(ev: TB.BookingEvent, r: TB.StepResult): Record<string, unknown> {
  const d: Record<string, unknown> = { what: ev.type, outcome: r.outcome };
  if ("key" in ev) d.key = ev.key;
  if (ev.type === "venue_reply") Object.assign(d, { messageId: ev.messageId, answer: ev.answer, confidence: ev.confidence });
  if (ev.type === "timer_fired") d.timerId = ev.timerId;
  if ("approval" in ev && ev.approval) d.approvalId = ev.approval.id;
  const notices = r.actions.filter((a) => a.type === "notify_organiser").map((a) => (a as { notice: string }).notice);
  if (notices.length) d.notices = notices;
  if (r.reason) d.reason = r.reason.slice(0, 120);
  return d;
}

function confirmedBy(m: Machine): "venue" | "user_reported" | "human" | null {
  return m.confirmed?.by ?? null;
}

export interface RunResult {
  row: AgentRow;
  first: TB.StepResult;
  steps: TB.StepRecord[];
}

/**
 * The gate before the booking machine (`plan-moved.ts`): null lets the event through. Otherwise the plan no
 * longer wants this table, and what happens instead is done here. The callers hold the plan row's lock.
 */
async function holdBack(tx: Tx, row: AgentRow, event: TB.BookingEvent, opts: RunOptions): Promise<RunResult | null> {
  const m = row.agentMemory;
  // The note that says the table is not needed asks for nothing: it goes because the plan moved.
  if (event.type === "timer_fired" && TB.isNoteTimer(m, m.timers.find((t) => t.id === event.timerId))) return null;
  if (!asksForTable(m, event)) return null;
  const without = (outcome: "ignored" | "refused", reason: string, r = row): RunResult =>
    ({ row: r, first: { outcome, booking: r.agentMemory, actions: [], reason }, steps: [] });
  if (event.type === "approve" && (await deskHasOne(tx, row.planId, row.id))) return without("refused", "desk_has_one");
  const why = await planMoved(tx, row.id);
  // A draft is asked for as the plan is at the tap, so only a plan with no pick, a table or an end refuses it.
  if (!why || (event.type === "approve" && why === "changed")) return null;
  if (event.type === "approve" || event.type === "accept_counter" || event.type === "keep_waiting") return without("refused", `plan_moved:${why}`);

  const answered = event.type === "venue_reply" || event.type === "message_status";
  // The delivered acceptance of the venue's other time is a yes too.
  const saidYes = event.type === "message_status" || (event.type === "venue_reply" && event.answer === "YES" && !event.changesDetails);
  if (answered) await keepAnswer(tx, row, event, why, saidYes);

  // The request is over when the plan is, or when it was still waiting to go out. A deposit marked paid is never closed.
  const unsent = !answered && !m.firstSentAt;
  if (why === "over" || unsent) {
    const r = await runAgentEvent(tx, (await reload(tx, row.id))!, { type: "withdraw", reason: "plan_moved_on" }, { cause: "agent", by: null, now: opts.now });
    if (r.first.outcome === "moved") {
      if (unsent) await tellOrganiser(tx, row.planId, row, "plan_moved_unsent");
      return r;
    }
  }
  if (answered) {
    await askDeskFor(tx, row.id);
    const notice = saidYes ? "plan_moved_yes" : "plan_moved_reply";
    const [told] = await tx`select 1 from public.notifications where type = 'plan_booking_handoff'
      and payload ->> 'bookingId' = ${row.id} and payload ->> 'handoff' = ${notice} limit 1`;
    if (!told) await tellOrganiser(tx, row.planId, row, notice);
  }
  return without("ignored", `plan_moved:${why}`, (await reload(tx, row.id))!);
}

/** Logs an answer the machine did not get. An open desk page is then out of date. */
async function keepAnswer(tx: Tx, row: AgentRow, event: TB.BookingEvent, why: PlanMoved, saidYes: boolean): Promise<void> {
  const detail = event.type === "venue_reply" ? { messageId: event.messageId, answer: event.answer } : {};
  await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
           values (${row.id}, ${row.planId}, ${row.state}, ${row.state}, 'venue', ${tx.json({ what: KEPT, why, saidYes, ...detail })})`;
  await tx`update public.bookings set state_version = state_version + 1, updated_at = now() where id = ${row.id}`;
}

async function reload(tx: Tx, bookingId: string): Promise<AgentRow | undefined> {
  const [r] = await tx<AgentRow[]>`select ${SELECT(tx)} from public.bookings b join public.places p on p.id = b.place_id where b.id = ${bookingId}`;
  return r;
}

/** Whether the desk still works on a request of this plan (a failed one frees the plan for a new draft). */
export async function deskHasOne(tx: Tx, planId: string, exceptId: string | null = null): Promise<boolean> {
  const [r] = await tx`select 1 from public.bookings b join public.booking_handoffs h on h.booking_id = b.id
    where b.plan_id = ${planId} and h.with_desk and b.id is distinct from ${exceptId}::uuid limit 1`;
  return Boolean(r);
}

/** The machine knows a stop said in its own request. One said in another group's request, or a START since, is told to it here. */
async function withVenueStop(tx: Tx, row: AgentRow): Promise<AgentRow> {
  const word = await venueWord(tx, row.placeId);
  const venueOptedOut = word.stopped || (row.agentMemory.venueOptedOut && !word.freed);
  return venueOptedOut === row.agentMemory.venueOptedOut ? row : { ...row, agentMemory: { ...row.agentMemory, venueOptedOut } };
}

/**
 * Runs one event and everything it sets off, in the caller's transaction. The row must have been
 * loaded `for update`. Returns the row as it now is, and the first step's outcome.
 */
export async function runAgentEvent(tx: Tx, loaded: AgentRow, event: TB.BookingEvent, opts: RunOptions): Promise<RunResult> {
  const row = await withVenueStop(tx, loaded);
  const held = await holdBack(tx, row, event, opts);
  if (held) return held;
  const now = opts.now ?? new Date();
  let version = row.stateVersion;
  const script = await scriptOf(tx, row.placeId);
  const startState = row.state;
  const promised = TB.noteWaiting(row.agentMemory);

  const ports: TB.ExecutorPorts = {
    sendFacts: (b) => demoFacts(tx, b.details.placeId),
    send: async (b, a) => {
      // pt4: the last point before the agent's message leaves. Made-up venue, made-up contacts, in every setting.
      if ((await venueVerdicts(tx, [b.details.placeId])).get(b.details.placeId) !== true) {
        await tx`insert into public.agent_actions (actor, on_behalf_of, action, target_table, target_id, approval_id, result, refusal_reason)
                 values ('booking_agent', ${b.organiserId}, ${"send:" + a.step}, 'bookings', ${b.id}, ${a.approvalId}, 'refused', 'not a made-up venue')`;
        return "failed_perm";
      }
      // A covered send goes out under the request's spent tap: that tap must exist, be this booking's, and be
      // spent. It may be a previous organiser's (pf25); a new, unspent tap must be the organiser's own.
      const fresh = a.approvalId === opts.freshApprovalId;
      const [ap] = await tx<{ ok: boolean }[]>`select exists (select 1 from public.user_approvals where id = ${a.approvalId}
        and target_table = 'bookings' and target_id = ${b.id}
        and (used_at is not null or (${fresh} and user_id = ${b.organiserId}))) as ok`;
      if (!ap?.ok) {
        await tx`insert into public.agent_actions (actor, on_behalf_of, action, target_table, target_id, approval_id, result, refusal_reason)
                 values ('booking_agent', ${b.organiserId}, ${"send:" + a.step}, 'bookings', ${b.id}, ${a.approvalId}, 'refused', 'no spent approval')`;
        return "failed_perm";
      }
      const inserted = await tx`insert into public.booking_messages (booking_id, direction, template_name, dedupe_key, status)
        values (${b.id}, 'outbound', ${a.template ?? "freeform"}, ${a.key}, 'sent') on conflict (dedupe_key) do nothing returning id`;
      await tx`insert into public.agent_actions (actor, on_behalf_of, action, target_table, target_id, approval_id, request_digest, result)
               values ('booking_agent', ${b.organiserId}, ${"send:" + a.step}, 'bookings', ${b.id}, ${a.approvalId},
                       ${a.key + (a.sequence > 1 ? ":covered_by:" + a.coveredBy : "")}, 'done')`;
      // A repeat key sends nothing new: the venue's side was already scheduled for it.
      if (inserted.length && script) {
        for (const d of TB.demoDeliveries(script, b, a, now)) {
          await tx`insert into public.job_timers (kind, target_id, due_at, payload)
                   values ('demo_venue_delivery', ${b.id}, ${new Date(d.at)}, ${tx.json({ delivery: d } as never)})`;
        }
      }
      return "accepted";
    },
    schedule: async (b, t) => {
      await tx`insert into public.job_timers (kind, target_id, due_at, expected_version, payload)
               values ('booking_agent', ${b.id}, ${new Date(t.dueAt)}, ${t.expectedVersion}, ${tx.json({ timerId: t.id, kind: t.kind } as never)})`;
    },
    cancelTimer: async (b, timerId) => {
      await tx`update public.job_timers set fired_at = now(), result = 'cancelled', updated_at = now()
                where target_id = ${b.id} and kind = 'booking_agent' and fired_at is null and payload ->> 'timerId' = ${timerId}`;
    },
    record: async (b, a) => {
      if (a.type === "log_refusal") {
        await tx`insert into public.agent_actions (actor, on_behalf_of, action, target_table, target_id, approval_id, result, refusal_reason)
                 values ('booking_agent', ${b.organiserId}, 'send', 'bookings', ${b.id}, ${a.approvalId}, 'refused', ${a.reason.slice(0, 200)})`;
        return;
      }
      if (a.type === "notify_organiser" && a.notice === "venue_not_told" && promised) await tellNotTold(tx, row);
      const detail: Record<string, unknown> = { action: a.type, demo: true };
      if (a.type === "notify_organiser") Object.assign(detail, { notice: a.notice, options: a.options });
      if (a.type === "hand_to_desk" || a.type === "replan" || a.type === "offer_self_route" || a.type === "flag_venue_ops") detail.reason = a.reason.slice(0, 160);
      // pf25: into the desk queue, where a person can take it over.
      if (a.type === "hand_to_desk") await askDeskFor(tx, b.id);
      await tx`select private.log(${"booking_agent." + a.type}, 'bookings', ${b.id}, ${tx.json(detail as never)})`;
    },
  };

  const result = await TB.drive(row.agentMemory, event, now, ports, {
    onStep: async (s) => {
      if (s.result.outcome !== "moved" && s.result.outcome !== "stayed") {
        if (s.result.outcome === "refused")
          await tx`select private.log('booking_agent.refused', 'bookings', ${row.id}, ${tx.json(eventDetail(s.event, s.result) as never)})`;
        return;
      }
      const m = s.result.booking;
      // The last word before a table is confirmed: no path may confirm one the plan has moved away from.
      if (m.state === "confirmed" && s.before.state !== "confirmed" && (await planMoved(tx, row.id)))
        throw new Error("invariant: a table is confirmed only while the plan still wants it");
      const updated = await tx`
        update public.bookings set
          state = ${m.state}, state_version = state_version + 1, agent_memory = ${tx.json(m as never)},
          message_count = ${m.messagesSent}, party_size = ${m.details.partySize}, requested_slot = ${new Date(m.details.slot)},
          confirmed_slot = ${m.confirmed ? new Date(m.confirmed.slot) : null}, confirmed_by = ${confirmedBy(m)},
          deposit_asked_minor = ${m.deposit?.amountMinor ?? null}, currency = ${m.deposit?.currency ?? null},
          hard_stop_at = ${new Date(new Date(m.details.slot).getTime() - TB.LIMITS.hardStopBeforeMs)}, updated_at = now()
        where id = ${row.id} and state_version = ${version} returning id`;
      if (!updated.length) throw new ApiError(409, "conflict", "This booking changed. Try again.");
      version += 1;
      await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
               values (${row.id}, ${row.planId}, ${s.before.state}, ${m.state}, ${opts.cause}, ${tx.json(eventDetail(s.event, s.result) as never)})`;
    },
  });

  const end = result.booking.state;
  if (end !== startState) await syncPlan(tx, row.planId, startState, end, opts.by);
  return { row: (await reload(tx, row.id))!, first: result.first, steps: result.steps };
}

/**
 * The booking said "we tell them as soon as we can", and the note will not go: the organiser gets "Booking changed", which
 * opens the booking, where the words are. Not when the plan has a newer booking: that one would open, and it has not changed.
 */
async function tellNotTold(tx: Tx, row: AgentRow): Promise<void> {
  await tx`insert into public.notifications (user_id, type, payload)
    select p.organiser_id, 'plan_changed', jsonb_build_object('planId', p.id, 'change', 'booking', 'bookingState', ${row.state}::text)
      from public.plans p
     where p.id = ${row.planId} and p.organiser_id is not null and p.status not in ('cancelled', 'expired', 'happened')
       and not exists (select 1 from public.bookings o join public.bookings b on b.id = ${row.id}
                        where o.plan_id = p.id and o.id <> b.id and o.created_at >= b.created_at)`;
}

/** The plan follows its booking: booking while the venue has it, booked when confirmed, back to locked when it ends. */
async function syncPlan(tx: Tx, planId: string, from: string, to: string, by: string | null): Promise<void> {
  const [p] = await tx<{ status: string }[]>`select status from public.plans where id = ${planId} for update`;
  if (!p) return;
  let status: string | null = null;
  if (to === "confirmed" && (p.status === "locked" || p.status === "booking")) status = "booked";
  else if (LIVE.includes(to) && p.status === "locked") status = "booking";
  else if (ENDED.includes(to) && to !== "confirmed" && to !== "completed" && (p.status === "booking" || p.status === "booked")) {
    // An old request that ends leaves the plan's table, or its newer request, elsewhere alone.
    const [other] = await tx`select 1 from public.bookings where plan_id = ${planId}
      and state <> all(${["draft", ...ENDED.filter((s) => s !== "confirmed")]}::text[]) limit 1`;
    if (!other) status = "locked";
  }
  if (status && status !== p.status)
    await tx`update public.plans set status = ${status}, state_version = state_version + 1, updated_at = now() where id = ${planId}`;
  // The group hears when the table is booked, and when a booked table is lost.
  if (to === "confirmed" || (from === "confirmed" && to !== "completed"))
    await alertChange(tx, planId, "booking", by, { bookingState: to });
}

// ---------- what leaves the server ----------

export function approvalDetailsFor(m: Machine): { booking_send: TB.ApprovalDetails | null; counter_accept: TB.ApprovalDetails | null; booking_cancel: TB.ApprovalDetails | null } {
  const c = m.counter && !m.counter.acceptKey ? m.counter : null;
  return {
    booking_send: m.state === "draft" ? TB.requestApprovalDetails(m) : null,
    counter_accept: m.state === "counter_offered" && c ? { placeId: m.details.placeId, slot: c.slot, partySize: c.partySize, tableName: m.details.tableName } : null,
    booking_cancel: m.state === "confirmed" && m.confirmed ? { placeId: m.details.placeId, slot: m.confirmed.slot, partySize: m.confirmed.partySize } : null,
  };
}

/** A request that waits for the sending hours while staff have paused booking, or while words of the venue wait to be read: the pause's line, or null. */
async function heldByPause(tx: Tx, row: AgentRow): Promise<string | null> {
  if (row.state !== "approved" || !row.agentMemory.timers.some((t) => t.kind === "queued_send")) return null;
  const p = await pausesOn(tx, "booking", { placeId: row.placeId });
  if (anyPause(p)) return bookingOffLine(p);
  return (await venueWord(tx, row.placeId)).unread ? bookingOffLine({ ...p, venue: true }) : null;
}

/** The booking as one person sees it, with any hand-off (desk or new organiser). */
export async function presentBooking(tx: Tx, row: AgentRow, isOrganiser: boolean) {
  return bookingOut(row, isOrganiser, await handoffView(tx, row, isOrganiser), await movedLine(tx, row, isOrganiser), await heldByPause(tx, row), await wroteForScreen(tx, row));
}

/** The same, for the screen. A venue that wrote and was not read before the end still wrote, also when its words are read later. After the desk's own yes only later words count. */
async function wroteForScreen(tx: Tx, row: AgentRow): Promise<boolean> {
  const { confirmed, venueAnswered } = row.agentMemory;
  const ended = row.state === "expired" && !venueAnswered;
  const deskYes = row.state === "confirmed" && confirmed?.by === "human" ? confirmed.at : null;
  if (!ended && !deskYes) return venueWrote(tx, row.id);
  const [w] = await tx`select 1 from public.booking_messages where booking_id = ${row.id} and direction = 'inbound'
                          and (${ended} or (parsed_answer is null and created_at > ${deskYes ?? new Date().toISOString()}::timestamptz)) limit 1`;
  return Boolean(w);
}

/** Whether the venue wrote something in this request that nobody has read, or that waits to be acted on. The desk was asked. */
export async function venueWrote(tx: Tx, bookingId: string): Promise<boolean> {
  const [w] = await tx`select 1 where exists (select 1 from public.booking_messages
                         where booking_id = ${bookingId} and direction = 'inbound' and parsed_answer is null)
      or exists (select 1 from public.job_timers where target_id = ${bookingId} and kind = 'demo_venue_delivery' and fired_at is null
                   and payload -> 'held' = 'true')`;
  return Boolean(w);
}

export function bookingOut(row: AgentRow, isOrganiser: boolean, handoff: BookingHandoff | null = null, moved: Awaited<ReturnType<typeof movedLine>> = null, held: string | null = null, wrote = false) {
  // Moved by another module and not yet settled: show the row's state, not the machine's.
  const m = row.state === row.agentMemory.state ? row.agentMemory : ({ ...row.agentMemory, state: row.state, timers: [] } as Machine);
  let status = TB.bookingStatus(m, { wrote });
  if (held) status = { ...status, headline: "Your request has not gone out yet", detail: `${held} If it is back on in time, your request goes then.`, actions: ["call_yourself", ...status.actions] };
  // With the desk, the agent's buttons are off: the organiser can call it off, and when the desk has a
  // question they can call the venue.
  const withDesk = handoff?.withDesk ?? false;
  if (withDesk) {
    status = {
      ...status,
      tone: m.state === "needs_info" && isOrganiser ? "action" : "waiting",
      headline: "Our desk has this booking",
      detail: handoff!.line,
      counter: null,
      actions: [
        ...(m.state === "needs_info" ? (["call_yourself"] as const) : []),
        ...(TB.WITHDRAWABLE.includes(m.state) ? (["withdraw"] as const) : []),
      ],
    };
  }
  // The plan moved away from this request (or a yes came while it had): only calling it off is left.
  const away = withDesk ? null : moved;
  if (away) status = { ...status, tone: "action", headline: away.headline, detail: away.line, counter: null, actions: ["withdraw"] };
  return {
    id: row.id,
    planId: row.planId,
    placeId: row.placeId,
    placeName: row.placeName,
    demo: true as const,
    // Old screens show a counter-offer as one to answer; while the desk has it, or the plan moved, there is
    // nothing to tap. They also say "didn't reply" for `no_reply`, which a kept yes makes untrue.
    // The same for "no answer yet" while an answer waits to be read.
    state: ((withDesk || away) && row.state === "counter_offered") || away?.saidYes || (wrote && TB.AWAITS_ANSWER.includes(m.state)) ? ("human_review" as const) : row.state,
    code: row.code,
    slot: m.confirmed?.slot ?? m.details.slot,
    partySize: m.confirmed?.partySize ?? m.details.partySize,
    status: { ...status, actions: isOrganiser ? status.actions : [] },
    approvalDetails: isOrganiser && !withDesk && !away ? approvalDetailsFor(m) : null,
    handoff,
    updatedAt: isoReq(row.updatedAt),
  };
}

export { ENDED as AGENT_ENDED_STATES };
/**
 * States that free the plan for a new draft. Not `no_reply` (the venue may still answer, and the
 * organiser can keep waiting or withdraw) and not `confirmed` or `completed` (the plan has its table).
 */
export const AGENT_FREE_FOR_DRAFT: readonly string[] = ENDED.filter((s) => !["no_reply", "confirmed", "completed"].includes(s));
