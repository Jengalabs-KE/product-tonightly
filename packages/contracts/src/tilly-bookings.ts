/**
 * Tilly books (pb5; F9, F14, F24): Tilly recommends places it can book, prepares the request, and the
 * booking agent asks the venue once the organiser taps. Today it books demo venues only: made-up places
 * whose answers come from a script. Nothing reaches a real venue.
 *
 * Same shape as `routes.ts`, kept as its own table so the API mounts it with one line until the
 * integrator spreads `tillyBookingRoutes` into `routes` (apps/api/src/modules/bookings/agent/README.md).
 *
 * Who may do what (checked on the server):
 * - See the booking and its live status: any approved member of the plan.
 * - Draft, send, take or turn down another time, keep waiting, withdraw, cancel: the organiser only.
 * - Ask Tilly for places it can book: any signed-in member (no web guests).
 * Every message to a venue needs the organiser's tap: `POST /approvals` with exactly the
 * `approvalDetails` this API returns, then the route with that approval's id.
 */
import { z } from "zod";
import { IsoTime, Uuid } from "./common";
import type { RouteDef } from "./routes";
import { BookingHandoff, BookingState } from "./bookings";

const r = <const T extends RouteDef>(def: T): T => def;

const PlanParams = z.strictObject({ planId: Uuid });
const BookingParams = z.strictObject({ planId: Uuid, bookingId: Uuid });

/** A place Tilly can book now (today: a demo venue). */
export const BookablePlace = z.object({
  placeId: Uuid,
  name: z.string(),
  kind: z.string(),
  area: z.string().nullable(),
  pricePerHeadMinor: z.number().int().nullable(),
  currency: z.string(),
  /** Always true today: a made-up place; nothing reaches a real venue. */
  demo: z.literal(true),
});
export const BookablePlacesResponse = z.object({ places: z.array(BookablePlace) });

export const SuggestBody = z.strictObject({
  /** The Ask, in the person's words. */
  text: z.string().trim().min(2).max(300),
  /** Asked inside a plan: its size and time fill what the words leave out. */
  planId: Uuid.optional(),
});
export const SuggestResponse = z.object({
  reply: z.string(),
  picks: z.array(z.object({ placeId: Uuid, name: z.string(), why: z.string() })),
  /** The request Tilly prepared for the top pick, or null when something is missing. Nothing is sent. */
  draft: z.object({ placeId: Uuid, slot: IsoTime, windowFrom: IsoTime, windowTo: IsoTime, partySize: z.number().int() }).nullable(),
  missing: z.array(z.enum(["party_size", "time"])),
  /** Always true: nothing is booked until the organiser taps Send request. */
  needsTap: z.literal(true),
});

export const DraftBody = z
  .strictObject({
    placeId: Uuid,
    slot: IsoTime,
    windowFrom: IsoTime.optional(),
    windowTo: IsoTime.optional(),
    partySize: z.number().int().min(1).max(40),
    /** The first name the table is under. */
    tableName: z.string().trim().min(1).max(40),
    notes: z.string().trim().max(200).optional(),
  });

const ApprovalDetailsValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const ApprovalDetails = z.record(z.string(), ApprovalDetailsValue);

export const StatusAction = z.enum(["send", "withdraw", "accept_counter", "decline_counter", "keep_waiting", "cancel", "replan", "call_yourself"]);

export const TillyBookingStatus = z.object({
  tone: z.enum(["ready", "waiting", "action", "good", "ended"]),
  headline: z.string(),
  detail: z.string(),
  steps: z.array(z.object({ id: z.enum(["asked", "seen", "answered", "booked"]), label: z.string(), done: z.boolean() })),
  counter: z.object({ slot: IsoTime, partySize: z.number().int(), expiresAt: IsoTime }).nullable(),
  confirmed: z.object({ slot: IsoTime, partySize: z.number().int(), by: z.enum(["venue", "human", "user_reported"]) }).nullable(),
  deposit: z.object({ amountMinor: z.number().int().nullable(), currency: z.string() }).nullable(),
  /** The buttons the organiser may tap now. Members who are not the organiser get none. */
  actions: z.array(StatusAction),
  final: z.boolean(),
});

export const TillyBooking = z.object({
  id: Uuid,
  planId: Uuid,
  placeId: Uuid,
  placeName: z.string(),
  /** Always true today. */
  demo: z.literal(true),
  state: BookingState,
  code: z.string(),
  slot: IsoTime,
  partySize: z.number().int(),
  status: TillyBookingStatus,
  /**
   * The organiser only: exactly what to send to `POST /approvals` for each tap that is open now
   * (`booking_send` for Send request, `counter_accept` for the other time, `booking_cancel` to cancel).
   * Null for everyone else.
   */
  approvalDetails: z
    .object({
      booking_send: ApprovalDetails.nullable(),
      counter_accept: ApprovalDetails.nullable(),
      booking_cancel: ApprovalDetails.nullable(),
    })
    .nullable(),
  /** Set after a hand-off (desk or new organiser). Null or absent otherwise. */
  handoff: BookingHandoff.nullable().optional(),
  /** When the status last changed. */
  updatedAt: IsoTime,
});
export const TillyBookingResponse = z.object({ booking: TillyBooking });
export const TillyBookingMaybeResponse = z.object({ booking: TillyBooking.nullable() });

export const SendBody = z.strictObject({ approvalId: Uuid });
export const CounterBody = z.discriminatedUnion("accept", [
  z.strictObject({ accept: z.literal(true), approvalId: Uuid }),
  z.strictObject({ accept: z.literal(false) }),
]);

export const tillyBookingRoutes = {
  tillyBookablePlaces: r({ method: "GET", path: "/tilly/booking/places", access: "member", limit: "read",
    response: BookablePlacesResponse, status: 200,
    summary: "Places Tilly can book now (demo venues only)." }),
  tillyBookingSuggest: r({ method: "POST", path: "/tilly/booking/suggest", access: "member", limit: "write",
    body: SuggestBody, response: SuggestResponse, status: 200,
    summary: "Tilly recommends places it can book and prepares the request. Books nothing." }),
  getTillyBooking: r({ method: "GET", path: "/plans/:planId/tilly-booking", access: "member", limit: "read",
    params: PlanParams, response: TillyBookingMaybeResponse, status: 200,
    summary: "The plan's latest Tilly booking and its live status (plan members)." }),
  draftTillyBooking: r({ method: "POST", path: "/plans/:planId/tilly-booking", access: "member", limit: "write",
    params: PlanParams, body: DraftBody, response: TillyBookingResponse, status: 201,
    summary: "Prepare a request at a demo venue (organiser). Nothing is sent." }),
  sendTillyBooking: r({ method: "POST", path: "/plans/:planId/tilly-booking/:bookingId/send", access: "member", limit: "approval",
    params: BookingParams, body: SendBody, response: TillyBookingResponse, status: 200,
    summary: "Send request, after the organiser's tap (booking_send)." }),
  answerTillyCounter: r({ method: "POST", path: "/plans/:planId/tilly-booking/:bookingId/counter", access: "member", limit: "approval",
    params: BookingParams, body: CounterBody, response: TillyBookingResponse, status: 200,
    summary: "Take the venue's other time (counter_accept tap) or turn it down." }),
  keepWaitingTillyBooking: r({ method: "POST", path: "/plans/:planId/tilly-booking/:bookingId/keep-waiting", access: "member", limit: "write",
    params: BookingParams, response: TillyBookingResponse, status: 200,
    summary: "Wait 30 more minutes for the venue, once." }),
  withdrawTillyBooking: r({ method: "POST", path: "/plans/:planId/tilly-booking/:bookingId/withdraw", access: "member", limit: "write",
    params: BookingParams, response: TillyBookingResponse, status: 200,
    summary: "Withdraw the request before the venue confirms." }),
  cancelTillyBooking: r({ method: "POST", path: "/plans/:planId/tilly-booking/:bookingId/cancel", access: "member", limit: "approval",
    params: BookingParams, body: SendBody, response: TillyBookingResponse, status: 200,
    summary: "Cancel a confirmed table, after the organiser's tap (booking_cancel)." }),
} as const;

export type TillyBookingRoutes = typeof tillyBookingRoutes;
export type TillyBookingRouteName = keyof TillyBookingRoutes;
export type TillyBookingT = z.infer<typeof TillyBooking>;
export type SuggestResponseT = z.infer<typeof SuggestResponse>;
