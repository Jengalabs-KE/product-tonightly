/**
 * Self booking, standing approvals with limits, check-in and the desk queue (G4; plan/12 sections
 * 2.4 and 3; plan/13 section 3.1 steps 7 and 8).
 *
 * Same shape as `routes.ts`, kept as its own table so the API mounts it with one line until the
 * integrator spreads `selfBookingRoutes` into `routes` and exports this file from `index.ts`
 * (apps/api/src/modules/bookings/self/README.md). It imports only zod and the shared pieces.
 *
 * Who may do what (checked on the server, never trusted from the app):
 * - Record, answer, approve, cancel, set or stop limits, ask the desk: the plan's organiser only.
 * - Check in: any approved member of the plan.
 * - Web guests, members who are not the organiser and people outside the plan are refused.
 */
import { z } from "zod";
import { CurrencyCode, IsoTime, Ok, Uuid } from "./common";
import type { RouteDef } from "./routes";

const r = <const T extends RouteDef>(def: T): T => def;

// Shared pieces --------------------------------------------------------------------------------------

/** How the organiser booked: they called, they messaged from their own WhatsApp, or they walked in. */
export const SelfRoute = z.enum(["call", "message", "walk_in"]);
export type SelfRoute = z.infer<typeof SelfRoute>;

/** Every booking state the database knows (B08 and G2). The self routes use a few of them. */
export const BookingState = z.enum([
  "draft", "approved", "sending", "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info",
  "counter_offered", "deposit_info", "human_review", "confirmed", "declined", "no_reply", "expired", "send_failed",
  "withdrawn", "cancelled_by_user", "cancelled_by_venue", "venue_opted_out", "completed", "no_show", "handed_off",
  "held", "released",
]);
export type BookingState = z.infer<typeof BookingState>;

/** Which limit a booking is outside of. `spend_unknown`: no price to check against the limit. */
export const LimitReason = z.enum(["party_size", "spend_per_head", "time_window", "spend_unknown"]);
export type LimitReason = z.infer<typeof LimitReason>;

/** The words on the plan card (plan/12 section 3, "Labels on the card"). */
export const BookingLabel = z.union([z.templateLiteral(["Confirmed by ", z.string()]), z.enum([
  "Not confirmed yet",
  "Waiting for your OK",
  "Confirmed by you",
  "Walk-in",
  "Booked with Plansy",
  "They said no",
  "Cancelled",
  "Checked in",
  "Ended",
  // pwfix9: what someone who is not the organiser reads in place of "Waiting for your OK".
  "Waiting for the organiser's OK",
])]);

/** pf25: who has the booking now, in words the screens show as they are. */
export const BookingHandoff = z.object({
  /** A person on the desk has it: the organiser can only withdraw. */
  withDesk: z.boolean(),
  line: z.string(),
  /** The new organiser only, while the venue still has the old name: what to tell the venue themselves. */
  nameChange: z.object({ name: z.string(), messageToSend: z.string() }).nullable(),
  /** pxL2: the last organiser deleted their account, so the request stands under this organiser's name, with no note of theirs. */
  newName: z.literal(true).optional(),
});
export type BookingHandoff = z.infer<typeof BookingHandoff>;

export const Booking = z.object({
  id: Uuid,
  planId: Uuid,
  placeId: Uuid,
  /** `agent` for a booking the agent or the desk made (B29, G8). */
  route: z.enum(["call", "message", "walk_in", "agent"]),
  state: BookingState,
  label: BookingLabel,
  /** The reference in every message and script, e.g. TNL-4F2K. */
  code: z.string(),
  slot: IsoTime,
  confirmedSlot: IsoTime.nullable(),
  partySize: z.number().int(),
  spendPerHeadMinor: z.number().int().nullable(),
  /** Outside the standing approval: why the organiser is being asked. Null when nothing waits. */
  approvalNeeded: z.object({ reasons: z.array(LimitReason).min(1) }).nullable(),
  /** True when a standing approval let this booking through without another tap. */
  insideStandingApproval: z.boolean(),
  arrivedAt: IsoTime.nullable(),
  createdAt: IsoTime,
  /** Set after a hand-off (desk or new organiser). Null or absent otherwise. */
  handoff: BookingHandoff.nullable().optional(),
});
export type Booking = z.infer<typeof Booking>;

/** One row of the booking log. IDs and states only, never message text. */
export const BookingLogEntry = z.object({
  seq: z.number().int(),
  bookingId: Uuid,
  fromState: BookingState.nullable(),
  toState: BookingState,
  cause: z.enum(["user", "venue", "timer", "agent", "staff"]),
  what: z.string(),
  at: IsoTime,
});

const PlanParams = z.strictObject({ planId: Uuid });
const BookingParams = z.strictObject({ planId: Uuid, bookingId: Uuid });

// Self booking -----------------------------------------------------------------------------------------

export const RecordSelfBookingBody = z.strictObject({
  route: SelfRoute,
  placeId: Uuid,
  /** The table time. */
  slot: IsoTime,
  partySize: z.number().int().min(1).max(40),
  /** First name for the table. */
  tableName: z.string().trim().min(1).max(40).optional(),
  /** What the venue quoted a head, in minor units (KES x 100). Without it the place's price is used. */
  spendPerHeadMinor: z.number().int().min(0).max(100_000_000).optional(),
  /** The currency of that quote. Without it, the place's currency. */
  currency: CurrencyCode.optional(),
  /** They already said yes on the call or in the chat. A walk-in is always yes. */
  saidYes: z.boolean().default(false),
});

export const SelfBookingResponse = z.object({
  booking: Booking,
  /** An agent attempt that this tap withdrew first (plan/12 section 4, row 34). */
  withdrewBookingId: Uuid.nullable(),
});

/** "Did they say yes?" Yes, No, or Another time (the organiser types it; accepting confirms). */
export const AnswerBody = z.discriminatedUnion("answer", [
  z.strictObject({ answer: z.literal("yes") }),
  z.strictObject({ answer: z.literal("no") }),
  z.strictObject({ answer: z.literal("another_time"), slot: IsoTime }),
]);

export const BookingResponse = z.object({ booking: Booking });

export const CancelResponse = z.object({
  booking: Booking,
  /** Self route: the text for the organiser to send themselves. Plansy sends nothing. Null for a walk-in. */
  messageToSend: z.string().nullable(),
});

export const PlanBookingResponse = z.object({
  /** The plan's latest booking, or null before the first one. */
  booking: Booking.nullable(),
  log: z.array(BookingLogEntry),
});

// ps34 T45: who may book, and the venue's reply record ------------------------------------------------------

export const BookingTrustQuery = z.strictObject({ placeId: Uuid.optional() });

export const VenueReplyRecord = z.object({
  placeId: Uuid,
  asked: z.number().int(),
  replied: z.number().int(),
  replyRate: z.number().nullable(),
  medianReplyMin: z.number().int().nullable(),
  /** Fewer than 3 requests so far. */
  isNew: z.boolean(),
  /** Plansy may ask this venue for a table; otherwise "Call them yourself". */
  bookable: z.boolean(),
  /** The line under the place. */
  line: z.string(),
});

export const BookingTrustResponse = z.object({
  /** May the organiser record a held table now (a walk-in may still be allowed when this is false). */
  canBook: z.boolean(),
  canWalkIn: z.boolean(),
  refusal: z.enum(["too_many_open", "no_shows_walk_in_only", "no_shows_blocked"]).nullable(),
  message: z.string().nullable(),
  /** Tables the organiser holds on their other plans. */
  openBookings: z.number().int(),
  /** No-shows reported in the last 90 days. */
  noShows: z.number().int(),
  venue: VenueReplyRecord.nullable(),
});

// Standing approvals with limits -------------------------------------------------------------------------

export const StandingApprovalBody = z
  .strictObject({
    maxPartySize: z.number().int().min(1).max(40),
    maxSpendPerHeadMinor: z.number().int().min(0).max(100_000_000),
    currency: CurrencyCode,
    /** The window the table time must fall in. At most 24 hours long. */
    earliest: IsoTime,
    latest: IsoTime,
  })
  .refine((b) => Date.parse(b.latest) > Date.parse(b.earliest), { message: "latest must be after earliest", path: ["latest"] })
  .refine((b) => Date.parse(b.latest) - Date.parse(b.earliest) <= 86_400_000, { message: "the window is at most 24 hours", path: ["latest"] });

export const StandingApproval = z.object({
  id: Uuid,
  planId: Uuid,
  maxPartySize: z.number().int(),
  maxSpendPerHeadMinor: z.number().int(),
  currency: CurrencyCode,
  earliest: IsoTime,
  latest: IsoTime,
  createdAt: IsoTime,
});
export const StandingApprovalResponse = z.object({ standingApproval: StandingApproval.nullable() });

// The desk queue -------------------------------------------------------------------------------------------

export const DeskRequestBody = z.strictObject({
  kind: z.enum(["hold", "change"]),
  /** A change names the live booking it changes; a hold may come before any booking. */
  bookingId: Uuid.optional(),
  placeId: Uuid,
  slot: IsoTime,
  partySize: z.number().int().min(1).max(40),
  note: z.string().trim().min(1).max(300).optional(),
});

export const DeskRequest = z.object({
  id: Uuid,
  planId: Uuid,
  bookingId: Uuid.nullable(),
  kind: z.enum(["hold", "change"]),
  placeId: Uuid,
  slot: IsoTime,
  partySize: z.number().int(),
  note: z.string().nullable(),
  askedAt: IsoTime,
  /** 15 minutes after the ask: the desk is alarmed if it is still open then. */
  alarmAt: IsoTime,
  status: z.enum(["open", "handled", "dropped"]),
});
export const DeskRequestResponse = z.object({
  deskRequest: DeskRequest,
  /** Always true: the desk route sends nothing to a venue or a person. */
  nothingSent: z.literal(true),
});
export const DeskQueueQuery = z.strictObject({ status: z.enum(["open", "handled", "dropped"]).default("open") });
export const DeskQueueResponse = z.object({ requests: z.array(DeskRequest) });

// The route table --------------------------------------------------------------------------------------------

export const selfBookingRoutes = {
  planBooking: r({ method: "GET", path: "/plans/:planId/bookings", access: "member", limit: "read",
    params: PlanParams, response: PlanBookingResponse, status: 200,
    summary: "The plan's booking and its log (plan members)." }),
  recordSelfBooking: r({ method: "POST", path: "/plans/:planId/bookings/self", access: "member", limit: "write",
    params: PlanParams, body: RecordSelfBookingBody, response: SelfBookingResponse, status: 201,
    summary: "The organiser records a booking they made by phone, message or walk-in." }),
  answerSelfBooking: r({ method: "POST", path: "/plans/:planId/bookings/:bookingId/answer", access: "member", limit: "write",
    params: BookingParams, body: AnswerBody, response: BookingResponse, status: 200,
    summary: "\"Did they say yes?\": yes, no, or another time." }),
  approveSelfBooking: r({ method: "POST", path: "/plans/:planId/bookings/:bookingId/approve", access: "member", limit: "approval",
    params: BookingParams, response: BookingResponse, status: 200,
    summary: "The organiser's OK for a booking outside the standing approval." }),
  cancelSelfBooking: r({ method: "POST", path: "/plans/:planId/bookings/:bookingId/cancel", access: "member", limit: "write",
    params: BookingParams, response: CancelResponse, status: 200,
    summary: "Cancel a self booking. Gives the text to send; sends nothing." }),
  bookingTrust: r({ method: "GET", path: "/plans/:planId/bookings/trust", access: "member", limit: "read",
    params: PlanParams, query: BookingTrustQuery, response: BookingTrustResponse, status: 200,
    summary: "The organiser's booking record (open tables, no-shows) and a venue's reply record (ps34 T45)." }),
  undoSelfBooking: r({ method: "POST", path: "/plans/:planId/bookings/:bookingId/undo", access: "member", limit: "write",
    params: BookingParams, response: BookingResponse, status: 200,
    summary: "Wrong booking, undo: takes back a booking recorded by mistake. Sends nothing to the venue (ps34 T43)." }),
  checkInBooking: r({ method: "POST", path: "/plans/:planId/bookings/:bookingId/check-in", access: "member", limit: "write",
    params: BookingParams, response: BookingResponse, status: 200,
    summary: "We're here: marks the booking arrived, once." }),
  tellNameChange: r({ method: "POST", path: "/plans/:planId/bookings/:bookingId/name-told", access: "member", limit: "write",
    params: BookingParams, response: Ok, status: 200,
    summary: "A new organiser says they told the venue the table is now under their name. Sends nothing." }),
  getStandingApproval: r({ method: "GET", path: "/plans/:planId/standing-approval", access: "member", limit: "read",
    params: PlanParams, response: StandingApprovalResponse, status: 200,
    summary: "The plan's live standing approval, if any." }),
  setStandingApproval: r({ method: "PUT", path: "/plans/:planId/standing-approval", access: "member", limit: "approval",
    params: PlanParams, body: StandingApprovalBody, response: StandingApprovalResponse, status: 200,
    summary: "The organiser sets the limits (group size, spend a head, time window). Replaces the live one." }),
  stopStandingApproval: r({ method: "DELETE", path: "/plans/:planId/standing-approval", access: "member", limit: "approval",
    params: PlanParams, response: Ok, status: 200,
    summary: "The organiser's Stop." }),
  askDesk: r({ method: "POST", path: "/plans/:planId/desk-requests", access: "member", limit: "write",
    params: PlanParams, body: DeskRequestBody, response: DeskRequestResponse, status: 201,
    summary: "A hold or change request for a person on the desk. Sends nothing." }),
  deskQueue: r({ method: "GET", path: "/desk/requests", access: "staff", staffRoles: ["ops", "founder"], limit: "staff",
    query: DeskQueueQuery, response: DeskQueueResponse, status: 200,
    summary: "The desk queue, soonest alarm first." }),
} as const;

export type SelfBookingRoutes = typeof selfBookingRoutes;
export type SelfBookingRouteName = keyof SelfBookingRoutes;
