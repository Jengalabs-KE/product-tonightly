/**
 * The live booking port (pb5): Tilly's WhatsApp route on the API's `/plans/:planId/tilly-booking`
 * routes. Today the API books demo venues only (made-up places whose answers come from a script), so
 * a venue counts as "opted in" only when it is on Tilly's bookable list. Nothing reaches a real venue.
 *
 * Every message to the venue still needs the organiser's tap: this port records it with
 * `createApproval`, using exactly the details the API returned, then calls the route with that id.
 * The do-it-yourself routes (own WhatsApp, a call) stay on the `fallback` port.
 *
 * Switched on by EXPO_PUBLIC_TILLY_BOOKING=1 (see bookingPort.tsx). Off, the app is unchanged.
 */
import {
  ApiCallError, ErrorBody, fillPath, selfBookingRoutes, tillyBookingRoutes,
  type Client, type SelfBookingRouteName, type TillyBookingRouteName, type TillyBookingT,
} from "@tonightly/contracts";
import { DEFAULT_TZ, isoAt, minutesOf } from "../logic/time";
import type { BookingDetails } from "../logic/invite";
import { mustBeRead, type Booking, type BookingPort, type BookingState } from "./booking";

type Req = { params?: Record<string, string>; body?: unknown };
/** Calls one route of `tillyBookingRoutes` (or the name-change tap, which every booking shares) and returns its parsed answer. */
export type TillyCall = (name: TillyBookingRouteName | "tellNameChange", req?: Req) => Promise<unknown>;
/** The same, for the plan's shared booking routes too (`selfBookingRoutes`, serverBookings.ts). */
export type BookingCall = (name: TillyBookingRouteName | SelfBookingRouteName, req?: Req) => Promise<unknown>;

/** A caller for the two booking route tables, with the same token, device header and errors as the app's client. */
export function tillyCaller(opts: { baseUrl: string; getToken: () => string | null | Promise<string | null>; deviceId: string; fetch?: typeof fetch }): BookingCall {
  const f = opts.fetch ?? fetch;
  return async (name, req = {}) => {
    const def = name in selfBookingRoutes ? selfBookingRoutes[name as SelfBookingRouteName] : tillyBookingRoutes[name as TillyBookingRouteName];
    const headers: Record<string, string> = { accept: "application/json", "x-device-id": opts.deviceId };
    const token = await opts.getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    if (req.body !== undefined) headers["content-type"] = "application/json";
    let res: Response;
    try {
      res = await f(opts.baseUrl.replace(/\/$/, "") + fillPath(def.path, req.params), {
        method: def.method, headers, body: req.body === undefined ? undefined : JSON.stringify(req.body),
      });
    } catch (e) {
      throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
    }
    const text = await res.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      throw new ApiCallError(res.status, res.ok ? "internal" : "unavailable", `HTTP ${res.status}: not a JSON answer`);
    }
    if (!res.ok) {
      const parsed = ErrorBody.safeParse(json);
      if (parsed.success) throw new ApiCallError(res.status, parsed.data.error.code, parsed.data.error.message, parsed.data.error.retryAfterSeconds, parsed.data.error.issues);
      throw new ApiCallError(res.status, "internal", `HTTP ${res.status}`);
    }
    return def.response.parse(json);
  };
}

/** The API's 27 booking states, folded into the 11 the plan screens draw. */
export function screenState(s: TillyBookingT["state"]): BookingState {
  switch (s) {
    case "draft": case "approved": case "sending": return "sending";
    case "sent": case "delivered": return "sent";
    case "read": return "read";
    case "followed_up": return "followed_up";
    case "counter_offered": return "counter_offered";
    case "confirmed": case "completed": return "confirmed";
    case "no_reply": case "expired": return "no_reply";
    case "withdrawn": return "withdrawn";
    case "cancelled_by_user": return "cancelled_by_user";
    case "declined": case "send_failed": case "cancelled_by_venue": case "venue_opted_out":
    case "no_show": case "released": return "declined";
    // clarifying, needs_info, deposit_info, human_review, handed_off, held: still waiting on the venue or the desk.
    default: return "waiting";
  }
}

/** The plan date of an instant, in the plan's city. */
function dayOf(iso: string, tz = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

interface Known {
  bookingId: string;
  pitchId: string;
  details: BookingDetails;
  decision: string | null;
  createdAt: number;
  /** When it went, once this phone has seen it go. A tap at night goes out in the morning. */
  wentAt: number | null;
}

export interface TillyBookingsDeps {
  call: TillyCall;
  /** The app's client: only `createApproval` is used. */
  api: Pick<Client, "call">;
  /** Own WhatsApp and call routes, and anything the API does not hold. */
  fallback: BookingPort;
  now?: () => number;
  /** How often a watched booking is fetched again. */
  pollMs?: number;
}

export function tillyBookings(d: TillyBookingsDeps): BookingPort {
  const now = d.now ?? Date.now;
  const known = new Map<string, Known>();
  let places: Promise<Array<{ placeId: string; name: string }>> | null = null;
  const bookable = () => {
    places ??= d.call("tillyBookablePlaces").then((r) => (r as { places: Array<{ placeId: string; name: string }> }).places);
    places.catch(() => (places = null));
    return places;
  };

  const toBooking = (b: TillyBookingT): Booking => {
    const k = known.get(b.planId);
    const mine = k?.bookingId === b.id ? k : null;
    const planDate = dayOf(b.slot);
    const details: BookingDetails = {
      venue: b.placeName, planDate, time: minutesOf(b.slot, planDate), window: mine?.details.window ?? null,
      partySize: b.partySize, name: mine?.details.name ?? "", notes: mine?.details.notes ?? "",
    };
    const counter = b.status.counter;
    // With a person on the desk the request is still open, whatever the agent last saw: no buttons of its own.
    // An other time with nothing left to take was taken: it waits for the venue to get the yes.
    const state = b.handoff?.withDesk || (b.state === "counter_offered" && !counter) ? "waiting" : screenState(b.state);
    const seen = b.status.steps.find((s) => s.id === "seen")?.done ?? false;
    const asked = b.status.steps.find((s) => s.id === "asked")?.done ?? false;
    const updatedAt = Date.parse(b.updatedAt);
    // The last change is the time it went only while nothing came after it.
    if (mine && b.state === "sent") mine.wentAt ??= updatedAt;
    return {
      id: b.id, planId: b.planId, pitchId: mine?.pitchId ?? b.placeId, route: "whatsapp", state, details,
      sentAt: asked ? mine?.wentAt ?? (b.state === "sent" ? updatedAt : null) : null,
      seenAt: seen ? updatedAt : null,
      counterTime: counter ? minutesOf(counter.slot, planDate) : null,
      counterSize: counter?.partySize ?? null,
      tookCounter: b.state === "counter_offered" && !counter,
      code: state === "confirmed" ? b.code : null,
      freeCancelUntil: null,
      replyMinutes: 20,
      createdAt: mine?.createdAt ?? updatedAt,
      decision: mine?.decision ?? null,
      updatedAt,
      handoff: b.handoff ?? null,
      on: b.state,
      canCancel: b.status.actions.some((a) => a === "withdraw" || a === "cancel"),
      deposit: b.status.deposit,
      hadTable: b.state === "cancelled_by_user",
      toldVenue: b.state === "cancelled_by_user" || b.state === "withdrawn" ? b.status.detail || null : null,
    };
  };

  const fetchAny = async (planId: string) =>
    ((await d.call("getTillyBooking", { params: { planId } })) as { booking: TillyBookingT | null }).booking;
  /** A draft never sent is not a booking yet: the screens show the sheet, not "Sending". */
  const fetchRaw = async (planId: string) => {
    const b = await fetchAny(planId);
    return b && b.state !== "draft" ? b : null;
  };
  const must = async (planId: string) => {
    const b = await fetchRaw(planId);
    if (!b) throw new Error("No booking for this plan yet.");
    return b;
  };
  /** The organiser's tap, recorded with exactly what the API said this tap covers. */
  const tap = async (b: TillyBookingT, action: "booking_send" | "counter_accept" | "booking_cancel") => {
    const details = b.approvalDetails?.[action];
    if (!details) throw new Error(action === "booking_send" ? "Only the organiser can send this request." : "Only the organiser can do that.");
    const a = await d.api.call("createApproval", { body: { action, targetTable: "bookings", targetId: b.id, details } });
    return a.approval.id;
  };
  const params = (b: TillyBookingT) => ({ planId: b.planId, bookingId: b.id });
  const after = (r: unknown) => toBooking((r as { booking: TillyBookingT }).booking);

  return {
    live: true,
    async get(planId) {
      const b = await fetchRaw(planId);
      return b ? toBooking(b) : d.fallback.get(planId);
    },
    async venueOptedIn(placeId) {
      return (await bookable()).some((p) => p.placeId === placeId);
    },
    async send(planId, pitchId, details, decision = null) {
      // The sheet knows the venue by name; Tilly's list maps it to the place it may book.
      const [place, twin] = (await bookable()).filter((p) => p.name === details.venue);
      // Two of that name: the request could go to the one the person did not mean.
      if (!place || twin) throw new Error("Tilly can only book its demo venues for now. Book this one yourself.");
      const drafted = (await d.call("draftTillyBooking", {
        params: { planId },
        body: {
          placeId: place.placeId, slot: isoAt(details.planDate, details.time), partySize: details.partySize,
          tableName: details.name, ...(details.notes.trim() ? { notes: details.notes.trim() } : {}),
        },
      })) as { booking: TillyBookingT };
      known.set(planId, { bookingId: drafted.booking.id, pitchId, details, decision, createdAt: now(), wentAt: null });
      const approvalId = await tap(drafted.booking, "booking_send");
      return after(await d.call("sendTillyBooking", { params: params(drafted.booking), body: { approvalId } }));
    },
    recordOwn(planId, pitchId, details, route, outcome, decision) {
      return d.fallback.recordOwn(planId, pitchId, details, route, outcome, decision);
    },
    async acceptCounter(planId, read) {
      const b = await must(planId);
      mustBeRead(read, toBooking(b), "counter");
      const approvalId = await tap(b, "counter_accept");
      return after(await d.call("answerTillyCounter", { params: params(b), body: { accept: true, approvalId } }));
    },
    async cancel(planId, read) {
      const b = await must(planId);
      mustBeRead(read, toBooking(b), "cancel");
      if (b.state === "confirmed") {
        const approvalId = await tap(b, "booking_cancel");
        return after(await d.call("cancelTillyBooking", { params: params(b), body: { approvalId } }));
      }
      return after(await d.call("withdrawTillyBooking", { params: params(b) }));
    },
    async tellNameChange(planId, read) {
      const b = await must(planId);
      mustBeRead(read, toBooking(b), "name");
      await d.call("tellNameChange", { params: params(b) });
      return toBooking(await must(planId));
    },
    subscribe(planId, cb) {
      // The status changes on the server (the venue answers, timers fire): fetch it again every few seconds.
      let last = "";
      let stopped = false;
      let reads = 0;
      let drawn = 0;
      const poll = async () => {
        const n = ++reads;
        try {
          const b = await fetchRaw(planId);
          // A read that set out later was drawn already.
          if (n < drawn) return;
          drawn = n;
          // None on the server: the plan's booking, if any, is a do-it-yourself one on the fallback.
          if (!b) return;
          const sig = `${b.id}:${b.state}:${b.updatedAt}:${b.handoff?.line ?? ""}`;
          if (!stopped && sig !== last) {
            last = sig;
            cb(toBooking(b));
          }
        } catch {
          // Offline or a hiccup: the next poll tries again.
        }
      };
      const t = setInterval(() => void poll(), d.pollMs ?? 5000);
      const off = d.fallback.subscribe(planId, cb);
      return () => {
        stopped = true;
        clearInterval(t);
        off();
      };
    },
  };
}
