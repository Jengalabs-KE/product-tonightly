/**
 * The organiser's booking routes (B29 part 3; plan/03 section 8; DESIGN.md "Part 3").
 *
 * Each route checks who is asking, builds one event for the booking machine and runs it through the
 * store in one transaction (`store.ts`). A refused step (a failed 8.1 check, an approval that does not
 * match) is written to the agent log first and then answered with 409: nothing is sent and the
 * approval stays unspent, so the organiser can tap again.
 */
import { randomInt, randomUUID } from "node:crypto";
import type { Deps } from "../../deps";
import type { Tx } from "../../lib/db";
import { ApiError, bad, forbidden, notFound } from "../../lib/errors";
import type { AuthInfo } from "../../lib/http";
import { mayApprove } from "../approvals/gate";
import { organiserPlanRow } from "./access";
import { agentHandler, type AgentHandlers } from "./binder";
import type { AgentBooking } from "./contract";
import { bookingOf, newMemory, readRow, runBooking, utcOffsetMinutes, WakeRefused, type BookingRow, type BookingTx } from "./store";
import type { ApprovalRecord } from "../../../../../services/agents/src/booking/rules";
import { createBooking, holdApprovalDetails, requestApprovalDetails, trackerText, type Booking, type BookingEvent } from "../../../../../services/agents/src/booking/state-machine";
import type { StepReport } from "../../../../../services/agents/src/booking/executor";

/** Approval failures (rules.ts `ApprovalFailure`): the tap does not cover this step. */
const APPROVAL_FAILURES = ["no_approval", "wrong_action", "wrong_target", "wrong_user", "expired", "used", "details_mismatch"];

/** States the one-active-attempt index counts as finished (G2's `bookings_one_active_per_plan`). */
const INDEX_FINISHED = ["confirmed", "declined", "no_reply", "expired", "send_failed", "withdrawn", "cancelled_by_user",
  "cancelled_by_venue", "venue_opted_out", "completed", "no_show", "released"];

// ---------- who may act ----------

/** An agent booking the caller may read: they are an approved member of its Plan. */
export async function memberBooking(tx: Tx, bookingId: string, userId: string): Promise<BookingRow> {
  const row = await readRow(tx, bookingId);
  if (!row || !row.agentMemory || !row.planId) throw notFound("No such booking.");
  const [m] = await tx<{ ok: boolean }[]>`
    select exists (select 1 from public.plan_members where plan_id = ${row.planId} and user_id = ${userId} and join_approved) as ok`;
  if (!m?.ok) throw notFound("No such booking.");
  return row;
}

/** An agent booking the caller may act on: they are its Plan's organiser (`mayApprove`). */
export async function organiserBooking(tx: Tx, bookingId: string, userId: string): Promise<BookingRow> {
  const row = await memberBooking(tx, bookingId, userId);
  if (!(await mayApprove(tx, userId, "bookings", bookingId))) throw forbidden("Only the organiser can do that.");
  return row;
}

// ---------- what the app sees ----------

export function viewOf(row: BookingRow): AgentBooking {
  const b = bookingOf(row);
  if (!b || !row.planId) throw notFound("No such booking.");
  const mem = row.agentMemory!;
  const c = b.counter && !b.counter.acceptKey && b.state === "counter_offered" ? b.counter : null;
  return {
    id: b.id,
    planId: row.planId,
    placeId: b.details.placeId,
    code: row.code,
    state: b.state,
    tracker: trackerText(b),
    version: b.version,
    attempt: row.attempt,
    slot: b.details.slot,
    windowFrom: b.details.windowFrom,
    windowTo: b.details.windowTo,
    partySize: b.details.partySize,
    confirmed: b.confirmed ? { slot: b.confirmed.slot, partySize: b.confirmed.partySize, by: b.confirmed.by } : null,
    counter: b.counter ? { slot: b.counter.slot, partySize: b.counter.partySize, expiresAt: b.counter.expiresAt } : null,
    deposit: b.deposit ? { amountMinor: b.deposit.amountMinor, currency: b.deposit.currency, paidByUser: b.deposit.paidByUser } : null,
    venueNotTold: b.venueNotTold,
    notices: (mem.notices ?? []).map((n) => ({ notice: n.notice, options: n.options, at: n.at, quoteMessageId: n.quoteMessageId })),
    sheets: {
      send: b.state === "draft" ? (b.intent === "hold" ? holdApprovalDetails(b) : requestApprovalDetails(b)) : null,
      acceptCounter: c ? { placeId: b.details.placeId, slot: c.slot, partySize: c.partySize, tableName: b.details.tableName } : null,
      cancel: b.state === "confirmed" && b.confirmed ? { placeId: b.details.placeId, slot: b.confirmed.slot, partySize: b.confirmed.partySize } : null,
    },
  };
}

export async function bookingResponse(deps: Deps, bookingId: string, step: StepReport | null) {
  const row = await deps.db.service(null, (tx) => readRow(tx, bookingId));
  if (!row) throw notFound("No such booking.");
  return {
    booking: viewOf(row),
    step: step && step.outcome !== "refused" ? { outcome: step.outcome, reason: step.reason ?? null } : null,
  };
}

/** A refused step, after its refusal rows are committed. */
export function refusedError(reason: string | undefined): ApiError {
  if (reason && APPROVAL_FAILURES.includes(reason))
    return new ApiError(409, "approval_refused", "That tap does not match this booking, or it has expired. Check the details and tap again.");
  return new ApiError(409, "conflict", `Not possible now (${reason ?? "refused"}).`);
}

function wakeError(): ApiError {
  return new ApiError(409, "conflict", "A newer attempt for this Plan is open. Withdraw it first.");
}

/**
 * Runs one organiser event: the organiser check, the event, the step. Throws 409 for a refused step
 * (after its refusal rows are committed).
 */
export async function organiserStep(deps: Deps, user: AuthInfo, bookingId: string, build: (x: BookingTx, b: Booking) => Promise<BookingEvent> | BookingEvent) {
  let reports: StepReport[];
  try {
    reports = await runBooking(deps, user.userId, async (x) => {
      await organiserBooking(x.tx, bookingId, user.userId);
      const b = await x.store.load(bookingId);
      if (!b) throw notFound("No such booking.");
      return x.executor.dispatch(bookingId, await build(x, b), x.rt.now());
    });
  } catch (e) {
    if (e instanceof WakeRefused) throw wakeError();
    throw e;
  }
  const first = reports[0] ?? null;
  if (first?.outcome === "refused") throw refusedError(first.reason);
  return bookingResponse(deps, bookingId, first);
}

/** The approval named by the tap. The executor replaces it with the stored row (one not on file is none). */
const tap = (approvalId: string) => ({ id: approvalId }) as ApprovalRecord;

// ---------- making a draft ----------

function newCode(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += abc[randomInt(0, abc.length)];
  return `TNL-${s}`;
}

async function createDraft(x: BookingTx, userId: string, body: {
  planId: string; placeId: string; slot: string; windowFrom?: string; windowTo?: string; partySize: number; tableName: string; notes?: string | null;
}): Promise<string> {
  const { tx } = x;
  const now = x.rt.now();
  const plan = await organiserPlanRow(tx, body.planId, userId);
  if (plan.status !== "locked" && plan.status !== "booking")
    throw new ApiError(409, "conflict", "Book a table once the Plan is decided.");
  const slot = new Date(body.slot);
  const windowFrom = new Date(body.windowFrom ?? body.slot);
  const windowTo = new Date(body.windowTo ?? body.slot);
  if (slot.getTime() <= now.getTime()) throw bad("The time has already passed.");
  if (windowFrom.getTime() > slot.getTime() || windowTo.getTime() < slot.getTime()) throw bad("The time must sit inside the window.");
  const [place] = await tx<{ id: string }[]>`select id from public.places where id = ${body.placeId} and listing_status <> 'removed'`;
  if (!place) throw notFound("No such place.");

  // The index counts a draft as the Plan's active attempt: a left-behind agent draft is withdrawn first.
  const drafts = await tx<{ id: string; agent: boolean }[]>`
    select id, agent_memory is not null as agent from public.bookings where plan_id = ${plan.id} and state = 'draft' order by created_at`;
  for (const d of drafts) {
    if (!d.agent) throw new ApiError(409, "conflict", "Another booking for this Plan is being prepared.");
    await x.executor.dispatch(d.id, { type: "withdraw", reason: "organiser" }, now);
  }
  const [open] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.bookings where plan_id = ${plan.id} and state <> all(${INDEX_FINISHED}::text[])`;
  if (open!.n > 0) throw new ApiError(409, "conflict", "Another attempt for this Plan is still open. Withdraw it first.");

  const [sent] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.bookings where plan_id = ${plan.id} and agent_memory -> 'machine' ->> 'approvedAt' is not null`;
  const attempt = Math.min(4, sent!.n + 1);
  const id = randomUUID();
  const b = createBooking({
    id,
    planId: plan.id,
    organiserId: userId,
    attempt,
    utcOffsetMinutes: utcOffsetMinutes(plan.timeZone, slot),
    details: {
      placeId: body.placeId,
      slot: slot.toISOString(),
      windowFrom: windowFrom.toISOString(),
      windowTo: windowTo.toISOString(),
      partySize: body.partySize,
      tableName: body.tableName,
      notes: body.notes ?? null,
    },
  });
  for (let i = 0; i < 5; i++) {
    const rows = await tx`
      insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, acceptable_window,
                                   party_size, table_name, notes, code, hard_stop_at, intent, agent_memory)
      values (${id}, ${plan.id}, ${body.placeId}, ${userId}, ${attempt}, 'whatsapp', 'draft', ${slot},
              tstzrange(${windowFrom}, ${windowTo}, '[]'), ${body.partySize}, ${body.tableName}, ${body.notes ?? null}, ${newCode()},
              ${new Date(slot.getTime() - 2 * 3_600_000)}, 'request', ${tx.json(newMemory(b) as never)})
      on conflict (code) do nothing
      returning id`;
    if (rows.length === 1) {
      x.logEvent(id, null, "draft", "user", { event: "create", attempt });
      return id;
    }
  }
  throw new ApiError(500, "internal", "Could not make a booking reference. Try again.");
}

// ---------- the handlers ----------

export const agentOrganiserHandlers: AgentHandlers = {
  agentCreateBooking: agentHandler("agentCreateBooking", async ({ deps, user, body }) => {
    const id = await runBooking(deps, user.userId, (x) => createDraft(x, user.userId, body));
    return bookingResponse(deps, id, null);
  }),

  agentGetBooking: agentHandler("agentGetBooking", async ({ deps, user, params }) => {
    const row = await deps.db.service(user.userId, (tx) => memberBooking(tx, params.bookingId, user.userId));
    return { booking: viewOf(row), step: null };
  }),

  /** The tap. The 8.1 facts are read fresh (pauses, the venue's opt-in, the Plan's other attempts). */
  agentSendBooking: agentHandler("agentSendBooking", ({ deps, user, params, body }) =>
    organiserStep(deps, user, params.bookingId, async (x, b) => ({ type: "approve", approval: tap(body.approvalId), ctx: await x.sendContext(b) }))),

  agentAcceptCounter: agentHandler("agentAcceptCounter", ({ deps, user, params, body }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "accept_counter", approval: tap(body.approvalId) }))),

  agentDeclineCounter: agentHandler("agentDeclineCounter", ({ deps, user, params }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "decline_counter" }))),

  agentAnswerVenue: agentHandler("agentAnswerVenue", ({ deps, user, params, body }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "organiser_answer", approval: tap(body.approvalId), text: body.text }))),

  agentDepositPaid: agentHandler("agentDepositPaid", ({ deps, user, params }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "deposit_paid" }))),

  agentKeepWaiting: agentHandler("agentKeepWaiting", ({ deps, user, params }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "keep_waiting" }))),

  agentWithdraw: agentHandler("agentWithdraw", ({ deps, user, params }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "withdraw", reason: "organiser" }))),

  agentCancel: agentHandler("agentCancel", ({ deps, user, params, body }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "cancel", approval: tap(body.approvalId) }))),

  agentChange: agentHandler("agentChange", ({ deps, user, params, body }) => {
    if (body.slot === undefined && body.partySize === undefined) throw bad("Give a new time or a new head count.");
    return organiserStep(deps, user, params.bookingId, () => ({
      type: "change",
      approval: tap(body.approvalId),
      ...(body.slot !== undefined ? { slot: new Date(body.slot).toISOString() } : {}),
      ...(body.partySize !== undefined ? { partySize: body.partySize } : {}),
    }));
  }),

  agentRunningLate: agentHandler("agentRunningLate", ({ deps, user, params, body }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "running_late", approval: tap(body.approvalId), minutes: body.minutes }))),

  agentTheySaidYes: agentHandler("agentTheySaidYes", ({ deps, user, params }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "user_reported_confirmed" }))),

  agentToldVenue: agentHandler("agentToldVenue", ({ deps, user, params }) =>
    organiserStep(deps, user, params.bookingId, () => ({ type: "organiser_told_venue" }))),
};
