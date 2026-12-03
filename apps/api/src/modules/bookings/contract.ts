/**
 * The booking agent's routes (B29 part 3; plan/03 section 8; services/agents/src/booking/DESIGN.md).
 *
 * Kept as its own table, like Takes and the self routes, so the API mounts it with one line
 * (`mountAgentBookings` in src/app.ts) until the integrator moves it into packages/contracts.
 *
 * Who may do what (checked on the server every time):
 * - Every organiser route: the Plan's organiser only (`mayApprove`). A member who is not the organiser
 *   gets 403; someone outside the Plan gets 404. Web guests are refused by the binder.
 * - Reading a booking: any approved member of its Plan.
 * - The desk routes: staff with the ops or founder role.
 *
 * Each route builds one event for the booking machine and runs it through the store (`store.ts`).
 * A tap route needs an approval made first with `POST /approvals`, for exactly the details in
 * `booking.sheets` (or, for a change, an answer or running late, the details named in the README).
 */
import { IsoTime, Uuid, type RouteDef } from "@tonightly/contracts";
import { z } from "zod";

const r = <const T extends RouteDef>(def: T): T => def;

export const AgentBookingState = z.enum([
  "draft", "handed_off", "held", "released", "approved", "sending", "sent", "delivered", "read", "waiting", "followed_up",
  "clarifying", "needs_info", "counter_offered", "deposit_info", "human_review", "confirmed", "declined", "no_reply",
  "expired", "send_failed", "withdrawn", "cancelled_by_user", "cancelled_by_venue", "venue_opted_out", "completed", "no_show",
]);

/** What the organiser saw on a sheet, key for key. Send it as `details` in `POST /approvals`. */
const SheetDetails = z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]));

const Notice = z.object({
  notice: z.string(),
  options: z.array(z.string()),
  at: IsoTime,
  /** The venue's message this is about: the app shows it as a quote. Never the words themselves. */
  quoteMessageId: z.string().nullable(),
});

export const AgentBooking = z.object({
  id: Uuid,
  planId: Uuid,
  placeId: Uuid,
  /** The reference in every message, e.g. TNL-4F2K. */
  code: z.string(),
  state: AgentBookingState,
  /** What the tracker shows (plan/03 8.2). */
  tracker: z.string(),
  /** The booking's version: changes with every step. */
  version: z.number().int(),
  attempt: z.number().int(),
  slot: IsoTime,
  windowFrom: IsoTime,
  windowTo: IsoTime,
  partySize: z.number().int(),
  confirmed: z.object({ slot: IsoTime, partySize: z.number().int(), by: z.string() }).nullable(),
  counter: z.object({ slot: IsoTime, partySize: z.number().int(), expiresAt: IsoTime }).nullable(),
  deposit: z.object({ amountMinor: z.number().int().nullable(), currency: z.string(), paidByUser: z.boolean() }).nullable(),
  /** A cancel or release the venue has not received yet: the organiser should tell them. */
  venueNotTold: z.boolean(),
  /** The latest notices for the organiser, newest last (at most 10). */
  notices: z.array(Notice),
  /** The details each tap must approve, when that tap is possible now. */
  sheets: z.object({
    send: SheetDetails.nullable(),
    acceptCounter: SheetDetails.nullable(),
    cancel: SheetDetails.nullable(),
  }),
});
export type AgentBooking = z.infer<typeof AgentBooking>;

/** What the step did: `moved` (new state), `stayed` (same state, something recorded) or `ignored` (a repeat). */
export const AgentStep = z.object({ outcome: z.enum(["moved", "stayed", "ignored"]), reason: z.string().nullable() });

export const AgentBookingResponse = z.object({ booking: AgentBooking, step: AgentStep.nullable() });

const BookingParams = z.strictObject({ bookingId: Uuid });

export const CreateAgentBookingBody = z.strictObject({
  planId: Uuid,
  placeId: Uuid,
  slot: IsoTime,
  /** The window the organiser accepts; both default to the slot. */
  windowFrom: IsoTime.optional(),
  windowTo: IsoTime.optional(),
  partySize: z.number().int().min(1).max(40),
  /** The first name for the table. */
  tableName: z.string().trim().min(1).max(60),
  notes: z.string().max(500).nullable().optional(),
});

const TapBody = z.strictObject({ approvalId: Uuid });
const AnswerBody = z.strictObject({ approvalId: Uuid, text: z.string().trim().min(1).max(500) });
const ChangeBody = z.strictObject({ approvalId: Uuid, slot: IsoTime.optional(), partySize: z.number().int().min(1).max(40).optional() });
const LateBody = z.strictObject({ approvalId: Uuid, minutes: z.number().int().min(16).max(180) });

export const DeskItem = z.object({
  id: Uuid,
  bookingId: Uuid,
  planId: Uuid.nullable(),
  placeId: Uuid,
  code: z.string(),
  state: AgentBookingState,
  version: z.number().int(),
  slot: IsoTime,
  partySize: z.number().int(),
  /** Why the agent handed it over, in words. Never the venue's words. */
  reason: z.string(),
  since: IsoTime,
});
export const DeskList = z.object({ items: z.array(DeskItem) });

const staff = ["ops", "founder"] as const;

export const agentBookingRoutes = {
  agentCreateBooking: r({ method: "POST", path: "/bookings", access: "member", limit: "write",
    body: CreateAgentBookingBody, response: AgentBookingResponse, status: 201,
    summary: "Organiser: a draft request for the agent to send. A left-behind draft of the Plan is withdrawn first." }),
  agentGetBooking: r({ method: "GET", path: "/bookings/:bookingId", access: "member", limit: "read",
    params: BookingParams, response: AgentBookingResponse, status: 200,
    summary: "Any member of the Plan: the booking, its tracker text, notices and the sheets for the next taps." }),
  agentSendBooking: r({ method: "POST", path: "/bookings/:bookingId/send", access: "member", limit: "approval",
    params: BookingParams, body: TapBody, response: AgentBookingResponse, status: 200,
    summary: "Organiser's tap: send the request (now, or queued for the morning)." }),
  agentAcceptCounter: r({ method: "POST", path: "/bookings/:bookingId/counter/accept", access: "member", limit: "approval",
    params: BookingParams, body: TapBody, response: AgentBookingResponse, status: 200,
    summary: "Organiser's tap: take the other time the venue offered." }),
  agentDeclineCounter: r({ method: "POST", path: "/bookings/:bookingId/counter/decline", access: "member", limit: "write",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Organiser: no to the other time; re-plan." }),
  agentAnswerVenue: r({ method: "POST", path: "/bookings/:bookingId/answer", access: "member", limit: "approval",
    params: BookingParams, body: AnswerBody, response: AgentBookingResponse, status: 200,
    summary: "Organiser's tap: their answer to the venue's question, sent as they wrote it." }),
  agentDepositPaid: r({ method: "POST", path: "/bookings/:bookingId/deposit-paid", access: "member", limit: "write",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Organiser: \"I've paid\" the venue's deposit directly." }),
  agentKeepWaiting: r({ method: "POST", path: "/bookings/:bookingId/keep-waiting", access: "member", limit: "write",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Organiser: wait 30 more minutes, once." }),
  agentWithdraw: r({ method: "POST", path: "/bookings/:bookingId/withdraw", access: "member", limit: "write",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Organiser: stop this attempt before an answer." }),
  agentCancel: r({ method: "POST", path: "/bookings/:bookingId/cancel", access: "member", limit: "approval",
    params: BookingParams, body: TapBody, response: AgentBookingResponse, status: 200, summary: "Organiser's tap: cancel a confirmed table." }),
  agentChange: r({ method: "POST", path: "/bookings/:bookingId/change", access: "member", limit: "approval",
    params: BookingParams, body: ChangeBody, response: AgentBookingResponse, status: 200,
    summary: "Organiser's tap: ask the venue to change the time or the head count of a confirmed table." }),
  agentRunningLate: r({ method: "POST", path: "/bookings/:bookingId/running-late", access: "member", limit: "approval",
    params: BookingParams, body: LateBody, response: AgentBookingResponse, status: 200,
    summary: "Organiser's tap: tell the venue the group is running late (more than 15 minutes)." }),
  agentTheySaidYes: r({ method: "POST", path: "/bookings/:bookingId/they-said-yes", access: "member", limit: "write",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Organiser: the venue said yes to them directly." }),
  agentToldVenue: r({ method: "POST", path: "/bookings/:bookingId/told-venue", access: "member", limit: "write",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Organiser: they told the venue themselves (clears \"venue not told\")." }),
  agentDeskList: r({ method: "GET", path: "/desk/bookings", access: "staff", staffRoles: staff, limit: "staff",
    response: DeskList, status: 200, summary: "Desk: the bookings the agent handed over, oldest first." }),
  agentDeskConfirm: r({ method: "POST", path: "/desk/bookings/:bookingId/confirm", access: "staff", staffRoles: staff, limit: "staff",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Desk: a person heard the venue's yes (confirmed by a human)." }),
  agentDeskDecline: r({ method: "POST", path: "/desk/bookings/:bookingId/decline", access: "staff", staffRoles: staff, limit: "staff",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Desk: the venue said no." }),
  agentDeskResume: r({ method: "POST", path: "/desk/bookings/:bookingId/resume", access: "staff", staffRoles: staff, limit: "staff",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Desk: hand it back to wait for the venue." }),
  agentDeskClose: r({ method: "POST", path: "/desk/bookings/:bookingId/close", access: "staff", staffRoles: staff, limit: "staff",
    params: BookingParams, response: AgentBookingResponse, status: 200, summary: "Desk: nothing to change; close the open items." }),
} as const;

export type AgentBookingRoutes = typeof agentBookingRoutes;
export type AgentBookingRouteName = keyof AgentBookingRoutes;
