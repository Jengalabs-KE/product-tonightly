/**
 * The self routes (G4; plan/12 section 3, "The hand-off capture"; plan/13 section 3.1 step 7).
 *
 * The organiser books the table themselves, by phone, from their own WhatsApp, or by walking in, and
 * records it here. "Did they say yes?" closes the route: yes (Booked, "Confirmed by you"), no (the
 * plan goes back to choosing: `locked`, with no live booking, T9b) or another time (accepting it
 * confirms). Cancel gives the text for the organiser to send; Plansy sends nothing. Check-in marks
 * the table arrived, once.
 *
 * Every change of a booking writes exactly one row to the booking log (`booking_events`, append-only)
 * in the same transaction, through `changeBooking` / `insertBooking` below. Nothing here sends a
 * message to a venue or a person, and no agent acts.
 *
 * A booking outside the plan's standing approval waits for the organiser's OK (`approvalNeeded`);
 * inside it, or with none set, the organiser's own tap is enough (modules/approvals/standing.ts).
 */
import { randomInt } from "node:crypto";
import { alertChange } from "../../plans/night";
import { refuseAdultBooking } from "../../../lib/age";
import type { Tx } from "../../../lib/db";
import { iso, isoReq } from "../../../lib/db";
import { ApiError, bad, forbidden, notFound } from "../../../lib/errors";
import { requireMadeUp } from "../../../lib/venue-guard";
import { mayBook } from "@tonightly/huddle-engine";
import { checkStanding } from "../../approvals/standing";
import type { PlanRow } from "../../plans/engine";
import { bookingsMakeWay } from "../agent/handover";
import { confirmNameTold, handoffView } from "../handoff";
import { markHappened } from "../../plans/happened";
import { membership } from "../../plans/read";
import { memberPlan, organiserPlan } from "./access";
import { selfHandler, type SelfHandlers } from "./binder";
import { enforceMayBook, organiserRecord, UNDO_WINDOW_MS, venueReplyRecord } from "./trust";
import type { Booking, LimitReason, SelfRoute } from "./contract";

/** States that end an attempt (G2's index). Anything else is the plan's one live attempt. */
export const FINAL_STATES = ["confirmed", "declined", "no_reply", "expired", "send_failed", "withdrawn", "cancelled_by_user",
  "cancelled_by_venue", "venue_opted_out", "completed", "no_show", "released"] as const;
const isFinal = (s: string) => (FINAL_STATES as readonly string[]).includes(s);

const DB_ROUTE: Record<SelfRoute, string> = { call: "call_self", message: "self_whatsapp", walk_in: "walk_in" };
const API_ROUTE: Record<string, Booking["route"]> = { call_self: "call", self_whatsapp: "message", walk_in: "walk_in" };
export const isSelfRoute = (dbRoute: string) => dbRoute in API_ROUTE;

export interface BookingRow {
  id: string;
  planId: string;
  placeId: string;
  route: string;
  state: Booking["state"];
  code: string;
  requestedSlot: Date;
  confirmedSlot: Date | null;
  confirmedBy: string | null;
  partySize: number;
  tableName: string | null;
  spendPerHeadMinor: number | null;
  awaitingApproval: "handed_off" | "confirmed" | null;
  approvalReasons: LimitReason[] | null;
  standingApprovalId: string | null;
  arrivedAt: Date | null;
  stateVersion: number;
  createdAt: Date;
}

export const COLUMNS = (tx: Tx) => tx`id, plan_id, place_id, route, state, code, requested_slot, confirmed_slot, confirmed_by, party_size,
  table_name, spend_per_head_minor, awaiting_approval, approval_reasons, standing_approval_id, arrived_at, state_version, created_at`;

function labelOf(b: BookingRow): Booking["label"] {
  if (b.arrivedAt) return "Checked in";
  if (b.awaitingApproval) return "Waiting for your OK";
  switch (b.state) {
    case "confirmed":
      return b.confirmedBy === "walk_in" ? "Walk-in" : b.confirmedBy === "user_reported" ? "Confirmed by you" : "Booked with Plansy";
    case "declined":
      return "They said no";
    case "cancelled_by_user":
    case "cancelled_by_venue":
    case "withdrawn":
      return "Cancelled";
    default:
      return isFinal(b.state) ? "Ended" : "Not confirmed yet";
  }
}

/** pwfix9: "you" is true only for the person who did it. Anyone else reads who did, or who it waits for. */
async function labelFor(tx: Tx, b: BookingRow, viewer: string, organiser: string | null): Promise<Booking["label"]> {
  const label = labelOf(b);
  if (label === "Waiting for your OK") return viewer === organiser ? label : "Waiting for the organiser's OK";
  if (label !== "Confirmed by you") return label;
  const [by] = await tx<{ actor: string | null; firstName: string | null }[]>`
    select e.detail ->> 'by' as actor, u.first_name
      from public.booking_events e left join public.users u on u.id::text = e.detail ->> 'by' and u.deleted_at is null
                                                            and not private.is_blocked_between(u.id, ${viewer}::uuid)
     where e.booking_id = ${b.id} and e.detail ->> 'what' in ('recorded', 'said_yes', 'another_time', 'organiser_ok')
     order by e.seq desc limit 1`;
  return by?.actor === viewer ? label : `Confirmed by ${by?.firstName ?? "the organiser"}`;
}

export function bookingOut(b: BookingRow): Booking {
  return {
    id: b.id,
    planId: b.planId,
    placeId: b.placeId,
    route: API_ROUTE[b.route] ?? "agent",
    state: b.state,
    label: labelOf(b),
    code: b.code,
    slot: isoReq(b.requestedSlot),
    confirmedSlot: iso(b.confirmedSlot),
    partySize: b.partySize,
    spendPerHeadMinor: b.spendPerHeadMinor,
    approvalNeeded: b.awaitingApproval && b.approvalReasons ? { reasons: b.approvalReasons } : null,
    insideStandingApproval: b.standingApprovalId !== null,
    arrivedAt: iso(b.arrivedAt),
    createdAt: isoReq(b.createdAt),
  };
}

async function loadBooking(tx: Tx, planId: string, bookingId: string): Promise<BookingRow> {
  const [b] = await tx<BookingRow[]>`select ${COLUMNS(tx)} from public.bookings where id = ${bookingId} and plan_id = ${planId} for update`;
  if (!b) throw notFound("No such booking.");
  return b;
}

/** Writes one booking-log row. IDs and states only: never message text or names. */
async function logRow(tx: Tx, bookingId: string, planId: string, from: string | null, to: string, cause: "user" | "staff", what: string, extra: Record<string, unknown> = {}) {
  await tx`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
           values (${bookingId}, ${planId}, ${from}, ${to}, ${cause},
                   ${tx.json({ what, ...extra } as never)}::jsonb || jsonb_build_object('by', private.actor()))`;
}

type Change = Partial<{
  state: Booking["state"];
  confirmedBy: string | null;
  confirmedSlot: Date | null;
  requestedSlot: Date;
  awaitingApproval: "handed_off" | "confirmed" | null;
  approvalReasons: LimitReason[] | null;
  standingApprovalId: string | null;
  arrivedAt: "now";
  checkedInBy: string;
}>;

/**
 * Applies one change to a booking and writes its one log row, in the caller's transaction. Every
 * route that changes a booking goes through here, so a change without a log row cannot happen.
 */
export async function changeBooking(tx: Tx, b: BookingRow, change: Change, what: string, extra: Record<string, unknown> = {}): Promise<BookingRow> {
  const has = (k: keyof Change) => Object.prototype.hasOwnProperty.call(change, k);
  const [row] = await tx<BookingRow[]>`
    update public.bookings set
      state = ${change.state ?? b.state},
      confirmed_by = ${has("confirmedBy") ? change.confirmedBy! : b.confirmedBy},
      confirmed_slot = ${has("confirmedSlot") ? change.confirmedSlot! : b.confirmedSlot},
      requested_slot = ${change.requestedSlot ?? b.requestedSlot},
      awaiting_approval = ${has("awaitingApproval") ? change.awaitingApproval! : b.awaitingApproval},
      approval_reasons = ${has("approvalReasons") ? change.approvalReasons! : b.approvalReasons}::text[],
      standing_approval_id = ${has("standingApprovalId") ? change.standingApprovalId! : b.standingApprovalId},
      arrived_at = ${change.arrivedAt === "now" ? tx`now()` : tx`arrived_at`},
      checked_in_by = coalesce(${change.checkedInBy ?? null}::uuid, checked_in_by),
      state_version = state_version + 1,
      updated_at = now()
     where id = ${b.id}
    returning ${COLUMNS(tx)}`;
  await logRow(tx, b.id, b.planId, b.state, row!.state, "user", what, extra);
  return row!;
}

/**
 * ps34 T37: the organiser's own booking step lost a confirmed table: tell the people Going and Maybe,
 * not the organiser who did it. A table being confirmed is not announced. A plan that is called off,
 * expires or happens sends its own message instead, so those paths do not call this.
 */
async function alertBooking(tx: Tx, before: BookingRow | null, after: BookingRow, by: string): Promise<void> {
  if (before?.state !== "confirmed" || after.state === "confirmed") return;
  await alertChange(tx, after.planId, "booking", by, { bookingState: after.state });
}

/**
 * A table was just confirmed. When its time is not the one people have for the plan, tell the people
 * Going and Maybe, not the organiser who did it. The pages show the table's time from now on
 * (plans/booked-time.ts). A table at the plan's own time is still not announced.
 */
async function alertTableTime(tx: Tx, plan: PlanRow, after: BookingRow, by: string): Promise<void> {
  const told = plan.aStart ?? plan.wStart;
  if (after.state !== "confirmed" || !after.confirmedSlot || !told) return;
  if (Math.abs(after.confirmedSlot.getTime() - told.getTime()) < 60_000) return;
  await alertChange(tx, plan.id, "time", by);
}

/** Moves the plan and bumps its version (old timers go stale; the realtime trigger fires). */
async function setPlanStatus(tx: Tx, plan: PlanRow, status: string): Promise<void> {
  await tx`update public.plans set status = ${status}, state_version = state_version + 1, updated_at = now() where id = ${plan.id}`;
}

/** K12 (plan/12 1.6): "Did they say yes?" 45 minutes after the tap, a last one 2 hours later or 3 hours before the table. */
export async function scheduleSelfChecks(tx: Tx, b: BookingRow): Promise<void> {
  const now = Date.now();
  const table = b.requestedSlot.getTime();
  if (table - now <= 2 * 3600_000) return; // none when the tap is inside 2 hours of the table
  const first = now + 45 * 60_000;
  await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
           values ('booking_selfcheck', ${b.id}, ${new Date(first)}, ${b.stateVersion})`;
  const second = Math.min(first + 2 * 3600_000, table - 3 * 3600_000);
  if (second > first)
    await tx`insert into public.job_timers (kind, target_id, due_at, expected_version)
             values ('booking_selfcheck', ${b.id}, ${new Date(second)}, ${b.stateVersion})`;
}

export async function stopSelfChecks(tx: Tx, bookingId: string, result: string): Promise<void> {
  await tx`update public.job_timers set fired_at = now(), result = ${result}, updated_at = now()
            where target_id = ${bookingId} and kind = 'booking_selfcheck' and fired_at is null`;
}

function newCode(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += abc[randomInt(0, abc.length)];
  return `TNL-${s}`;
}

const CLOSED = ["cancelled", "expired", "happened"];

/**
 * The check-in window, measured from the table time: opens 60 minutes before it and closes 4 hours
 * after it. Early enough for a group that arrives ahead of time, late enough for a long dinner, and
 * never days away, so one member's tap cannot settle "Did they say yes?" long before the night.
 */
export const CHECK_IN_OPENS_BEFORE_MS = 60 * 60_000;
export const CHECK_IN_CLOSES_AFTER_MS = 4 * 3600_000;

/** "Hi, we no longer need the table for 6 on Fri 6 Dec at 8:00pm. Ref TNL-4F2K. Sorry, and thank you." */
export function cancelText(b: BookingRow, zone: string): string {
  const at = b.confirmedSlot ?? b.requestedSlot;
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short" }).format(at);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true })
    .format(at).replace(/\s/g, "").toLowerCase();
  const name = b.tableName ? ` Name: ${b.tableName}.` : "";
  return `Hi, we no longer need the table for ${b.partySize} on ${day} at ${time}.${name} Ref ${b.code}. Sorry, and thank you.`;
}

export const selfBookingHandlers: SelfHandlers = {
  planBooking: selfHandler("planBooking", async ({ deps, user, params }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await memberPlan(tx, params.planId, user.userId);
      const [b] = await tx<BookingRow[]>`select ${COLUMNS(tx)} from public.bookings where plan_id = ${plan.id}
                                          order by created_at desc, id limit 1`;
      const log = await tx<{ seq: number; bookingId: string; fromState: Booking["state"] | null; toState: Booking["state"]; cause: "user"; what: string | null; createdAt: Date }[]>`
        select seq, booking_id, from_state, to_state, cause, detail ->> 'what' as what, created_at
          from public.booking_events where plan_id = ${plan.id} order by seq`;
      return {
        booking: b ? { ...bookingOut(b), label: await labelFor(tx, b, user.userId, plan.organiserId), handoff: await handoffView(tx, b, plan.organiserId === user.userId) } : null,
        log: log.map((l) => ({ seq: l.seq, bookingId: l.bookingId, fromState: l.fromState, toState: l.toState, cause: l.cause, what: l.what ?? "", at: isoReq(l.createdAt) })),
      };
    });
  }),

  recordSelfBooking: selfHandler("recordSelfBooking", async ({ deps, user, params, body }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      if (plan.status === "booked") throw new ApiError(409, "conflict", "This Plan already has a table. Cancel it first.");
      if (plan.status !== "locked" && plan.status !== "booking")
        throw new ApiError(409, "conflict", "Pick the place first: a booking is recorded once the Plan is locked.");
      const slot = new Date(body.slot);
      if (slot.getTime() < Date.now() - 2 * 3600_000 || slot.getTime() > Date.now() + 90 * 86_400_000)
        throw bad("The table time must be from 2 hours ago to 90 days ahead.");
      const [place] = await tx<{ id: string; pricePerHeadMinor: number | null; currency: string | null }[]>`
        select id, price_per_head_minor, currency from public.places where id = ${body.placeId} and listing_status <> 'removed' and private.place_open_to_plan(id, ${plan.id})`;
      if (!place) throw notFound("No such place.");
      await requireMadeUp(deps, tx, place.id); // pt4
      await refuseAdultBooking(tx, plan.id, user.userId, place.id);

      // ps34 T45 (B1, B2): the cap on tables held at once, and the no-show count.
      await enforceMayBook(tx, user.userId, plan.id, body.route === "walk_in");

      // One live attempt per plan. An agent or desk attempt is withdrawn first (plan/12 section 4, row 34).
      let withdrewBookingId: string | null = null;
      const [live] = await tx<BookingRow[]>`select ${COLUMNS(tx)} from public.bookings where plan_id = ${plan.id}
        and state not in ${tx(FINAL_STATES as unknown as string[])} for update`;
      if (live) {
        if (isSelfRoute(live.route))
          throw new ApiError(409, "conflict", "There is already a booking on the go. Answer \"Did they say yes?\" or cancel it first.");
        withdrewBookingId = live.id;
      }
      // The booking agent closes its own request, so the venue it asked is told. An attempt it does not run is only marked.
      await bookingsMakeWay(tx, plan.id, { placeId: place.id, slot }, user.userId);
      if (live) {
        const [left] = await tx`select 1 from public.bookings where id = ${live.id} and state <> 'withdrawn'`;
        if (left) await changeBooking(tx, live, { state: "withdrawn" }, "withdrawn_for_self_route");
      }

      const yes = body.route === "walk_in" || body.saidYes;
      const target = yes ? "confirmed" : "handed_off";
      const spend = body.spendPerHeadMinor ?? place.pricePerHeadMinor ?? null;
      const currency = body.spendPerHeadMinor !== undefined ? (body.currency ?? place.currency) : place.currency;
      const gate = await checkStanding(tx, plan.id, { partySize: body.partySize, spendPerHeadMinor: spend, currency, slot });
      const through = gate.through;
      const [count] = await tx<{ n: number }[]>`select count(*)::int as n from public.bookings where plan_id = ${plan.id}`;
      const n = count?.n ?? 0;

      const [b] = await tx<BookingRow[]>`
        insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, table_name,
                                     code, confirmed_by, confirmed_slot, spend_per_head_minor, awaiting_approval, approval_reasons,
                                     standing_approval_id)
        values (${plan.id}, ${place.id}, ${user.userId}, ${Math.min(n + 1, 3)}, ${DB_ROUTE[body.route]},
                ${through ? target : "draft"}, ${slot}, ${body.partySize}, ${body.tableName ?? null}, ${newCode()},
                ${through && yes ? (body.route === "walk_in" ? "walk_in" : "user_reported") : null},
                ${through && yes ? slot : null}, ${body.spendPerHeadMinor ?? null},
                ${through ? null : target}, ${through ? null : gate.reasons}::text[], ${through ? gate.standingApprovalId : null})
        returning ${COLUMNS(tx)}`;
      await logRow(tx, b!.id, plan.id, null, b!.state, "user", "recorded", {
        route: body.route,
        ...(through ? { standingApprovalId: gate.standingApprovalId } : { approvalNeeded: gate.reasons }),
      });

      if (through) {
        await setPlanStatus(tx, plan, target === "confirmed" ? "booked" : "booking");
        await alertBooking(tx, null, b!, user.userId);
        await alertTableTime(tx, plan, b!, user.userId);
        if (target === "handed_off") await scheduleSelfChecks(tx, b!);
      } else if (plan.status !== "locked") {
        await setPlanStatus(tx, plan, "locked");
      }
      return { booking: bookingOut(b!), withdrewBookingId };
    });
  }),

  answerSelfBooking: selfHandler("answerSelfBooking", async ({ deps, user, params, body }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      const b = await loadBooking(tx, plan.id, params.bookingId);
      if (b.awaitingApproval) throw new ApiError(409, "conflict", "This booking is waiting for your OK first.");
      if (b.state !== "handed_off" || !isSelfRoute(b.route)) throw new ApiError(409, "conflict", "This booking is not waiting for an answer.");
      if (CLOSED.includes(plan.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      await stopSelfChecks(tx, b.id, "answered");

      if (body.answer === "yes") {
        const row = await changeBooking(tx, b, { state: "confirmed", confirmedBy: "user_reported", confirmedSlot: b.requestedSlot }, "said_yes");
        await setPlanStatus(tx, plan, "booked");
        await alertTableTime(tx, plan, row, user.userId);
        return { booking: bookingOut(row) };
      }
      if (body.answer === "no") {
        // T9b: back to choosing. The plan keeps its place and time; the organiser picks the next step.
        const row = await changeBooking(tx, b, { state: "declined" }, "said_no");
        await setPlanStatus(tx, plan, "locked");
        return { booking: bookingOut(row) };
      }
      // Another time: the organiser typed the time the venue offered; accepting it confirms, if it is
      // inside the standing approval. Outside, the organiser is asked first.
      const slot = new Date(body.slot);
      if (slot.getTime() < Date.now() - 2 * 3600_000) throw bad("That time has passed.");
      const [place] = await tx<{ pricePerHeadMinor: number | null; currency: string | null }[]>`
        select price_per_head_minor, currency from public.places where id = ${b.placeId}`;
      const spend = b.spendPerHeadMinor ?? place?.pricePerHeadMinor ?? null;
      const gate = await checkStanding(tx, plan.id, { partySize: b.partySize, spendPerHeadMinor: spend, currency: place?.currency ?? null, slot });
      const extra = { fromSlot: isoReq(b.requestedSlot), toSlot: isoReq(slot) };
      if (gate.through) {
        const row = await changeBooking(tx, b, { state: "confirmed", confirmedBy: "user_reported", confirmedSlot: slot, requestedSlot: slot,
          standingApprovalId: gate.standingApprovalId }, "another_time", extra);
        await setPlanStatus(tx, plan, "booked");
        await alertTableTime(tx, plan, row, user.userId);
        return { booking: bookingOut(row) };
      }
      const row = await changeBooking(tx, b, { state: "counter_offered", requestedSlot: slot, awaitingApproval: "confirmed", approvalReasons: gate.reasons },
        "another_time", { ...extra, approvalNeeded: gate.reasons });
      return { booking: bookingOut(row) };
    });
  }),

  approveSelfBooking: selfHandler("approveSelfBooking", async ({ deps, user, params }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      const b = await loadBooking(tx, plan.id, params.bookingId);
      if (!b.awaitingApproval) throw new ApiError(409, "conflict", "Nothing on this booking is waiting for your OK.");
      if (CLOSED.includes(plan.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      await requireMadeUp(deps, tx, b.placeId); // pt4
      const target = b.awaitingApproval;
      const row = await changeBooking(tx, b, {
        state: target,
        awaitingApproval: null,
        approvalReasons: null,
        ...(target === "confirmed"
          ? { confirmedBy: b.route === "walk_in" ? "walk_in" : "user_reported", confirmedSlot: b.requestedSlot }
          : {}),
      }, "organiser_ok", { reasons: b.approvalReasons });
      await tx`select private.log('booking.approved_outside_limits', 'bookings', ${b.id}, ${tx.json({ planId: plan.id, reasons: b.approvalReasons ?? [] })})`;
      await setPlanStatus(tx, plan, target === "confirmed" ? "booked" : "booking");
      await alertTableTime(tx, plan, row, user.userId);
      if (target === "handed_off") await scheduleSelfChecks(tx, row);
      return { booking: bookingOut(row) };
    });
  }),

  // pf25: after a change of organiser, the new one says the venue has the new name.
  tellNameChange: selfHandler("tellNameChange", async ({ deps, user, params }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      await confirmNameTold(tx, plan, params.bookingId, user.userId);
      return { ok: true as const };
    });
  }),

  cancelSelfBooking: selfHandler("cancelSelfBooking", async ({ deps, user, params }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      const b = await loadBooking(tx, plan.id, params.bookingId);
      if (!isSelfRoute(b.route))
        throw new ApiError(409, "conflict", "The booking assistant made this booking. Cancel it from its sheet.");
      if (b.arrivedAt) throw new ApiError(409, "conflict", "You have checked in. This booking can't be cancelled now.");
      if (isFinal(b.state) && b.state !== "confirmed") throw new ApiError(409, "conflict", "This booking has already ended.");
      await stopSelfChecks(tx, b.id, "cancelled");
      const row = await changeBooking(tx, b, { state: "cancelled_by_user", awaitingApproval: null, approvalReasons: null }, "cancelled");
      if (plan.status === "booked" || plan.status === "booking") await setPlanStatus(tx, plan, "locked");
      await alertBooking(tx, b, row, user.userId);
      // The organiser tells the venue themselves (plan/12 section 2.5, self route). Nothing is sent.
      const messageToSend = b.route === "walk_in" ? null : cancelText(b, plan.timeZone ?? "Africa/Nairobi");
      return { booking: bookingOut(row), messageToSend };
    });
  }),

  bookingTrust: selfHandler("bookingTrust", async ({ deps, user, params, query }) => {
    return deps.db.service(user.userId, async (tx) => {
      // The organiser's own record: only they see it.
      const plan = await organiserPlan(tx, params.planId, user.userId);
      const rec = await organiserRecord(tx, user.userId, plan.id);
      const held = mayBook(rec, false);
      const walk = mayBook(rec, true);
      let venue = null;
      if (query.placeId) {
        const [place] = await tx<{ id: string }[]>`select id from public.places where id = ${query.placeId} and listing_status <> 'removed' and private.place_open_to_plan(id, ${plan.id})`;
        if (!place) throw notFound("No such place.");
        venue = await venueReplyRecord(tx, place.id);
      }
      const no = !held.ok ? held : !walk.ok ? walk : null;
      return {
        canBook: held.ok, canWalkIn: walk.ok,
        refusal: no && !no.ok ? no.reason : null, message: no && !no.ok ? no.message : null,
        openBookings: rec.openBookings, noShows: rec.noShows, venue,
      };
    });
  }),

  undoSelfBooking: selfHandler("undoSelfBooking", async ({ deps, user, params }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await organiserPlan(tx, params.planId, user.userId);
      const b = await loadBooking(tx, plan.id, params.bookingId);
      if (!isSelfRoute(b.route))
        throw new ApiError(409, "conflict", "The booking assistant made this booking. Cancel it from its sheet.");
      if (b.arrivedAt) throw new ApiError(409, "conflict", "You have checked in. This booking can't be undone now.");
      if (isFinal(b.state) && b.state !== "confirmed") throw new ApiError(409, "conflict", "This booking has already ended.");
      if (Date.now() - b.createdAt.getTime() > UNDO_WINDOW_MS)
        throw new ApiError(409, "conflict", "Undo is only for the first 30 minutes. Cancel the booking instead.");
      await stopSelfChecks(tx, b.id, "undone");
      // Taken back, not cancelled: nothing goes to the venue and it never counts as a no-show or an open table.
      const row = await changeBooking(tx, b, { state: "withdrawn", awaitingApproval: null, approvalReasons: null }, "undone_wrong_booking");
      if (plan.status === "booked" || plan.status === "booking") await setPlanStatus(tx, plan, "locked");
      await alertBooking(tx, b, row, user.userId);
      return { booking: bookingOut(row) };
    });
  }),

  checkInBooking: selfHandler("checkInBooking", async ({ deps, user, params }) => {
    return deps.db.service(user.userId, async (tx) => {
      const plan = await memberPlan(tx, params.planId, user.userId, true);
      const b = await loadBooking(tx, plan.id, params.bookingId);
      if (b.arrivedAt) throw new ApiError(409, "conflict", "Already checked in.");
      // plan/12 T11 (K20): only someone who is In on the Plan says "We're here". Invited, maybe and out do not.
      const me = await membership(tx, plan.id, user.userId);
      if (me?.state !== "in") throw forbidden("Only someone who is In on this Plan can check in.");
      // A cancelled, expired or finished Plan takes no check-in (the same rule as answer and approve).
      if (CLOSED.includes(plan.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      // T11: a self-route booking nobody answered is closed as completed, "user_reported", when the group says "We're here".
      const unanswered = b.state === "handed_off" && isSelfRoute(b.route) && !b.awaitingApproval;
      if (b.state !== "confirmed" && !unanswered) throw new ApiError(409, "conflict", "Only a confirmed table can be checked in.");
      // The table time is the confirmed time, or the time asked for while nobody has answered.
      const table = (b.confirmedSlot ?? b.requestedSlot).getTime();
      const now = Date.now();
      if (now < table - CHECK_IN_OPENS_BEFORE_MS)
        throw new ApiError(409, "conflict", "Check-in opens an hour before the table time.");
      if (now > table + CHECK_IN_CLOSES_AFTER_MS)
        throw new ApiError(409, "conflict", "Check-in closed 4 hours after the table time.");
      if (unanswered) await stopSelfChecks(tx, b.id, "checked_in");
      const row = await changeBooking(tx, b,
        unanswered
          ? { state: "completed", confirmedBy: "user_reported", confirmedSlot: b.requestedSlot, arrivedAt: "now", checkedInBy: user.userId }
          : { state: "completed", arrivedAt: "now", checkedInBy: user.userId },
        "checked_in");
      // T11: a check-in ends the night (plans/happened.ts: plan, visit row, timers).
      await markHappened(tx, { planId: plan.id, userId: user.userId, evidence: "booking" });
      return { booking: bookingOut(row) };
    });
  }),
};
