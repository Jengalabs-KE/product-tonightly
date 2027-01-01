/**
 * Booking: what the screens need, behind one small interface. The app keeps the plan's booking on the
 * server (`serverBookings.ts`), and Tilly's own route is `tillyBookings.ts`. This file also has a local
 * stand-in for Tilly's route in dev and test builds. The stand-in never sends anything to anyone: it only
 * moves a booking through the states of plan/03 section 8.2 on this phone, and says so on screen
 * ("Test mode").
 *
 * The rules the real routes must keep (plan/03 8.1): the organiser taps Send request on a sheet
 * that shows venue, date, time, window, party size, name and notes; the app records that tap with
 * `createApproval` (exact details); only then may the agent send. Venues that have not opted in get
 * the "message them yourself" link or the call script instead.
 */
import type { Booking as ServerBooking } from "@tonightly/contracts";
import type { BookingDetails } from "../logic/invite";

export type BookingRoute = "whatsapp" | "self_whatsapp" | "call_self" | "walk_in";

export type BookingState =
  /** The organiser asked the venue themselves; nobody has said how it went. */
  | "asked"
  /** Outside the limits the organiser set: it waits for their OK. */
  | "needs_ok"
  | "sending"
  | "sent"
  | "read"
  | "waiting"
  | "followed_up"
  | "counter_offered"
  | "confirmed"
  | "declined"
  | "no_reply"
  | "withdrawn"
  | "cancelled_by_user";

export interface Booking {
  id: string;
  planId: string;
  pitchId: string;
  route: BookingRoute;
  state: BookingState;
  details: BookingDetails;
  sentAt: number | null;
  seenAt: number | null;
  /** The venue's other time, minutes after midnight of the plan date. */
  counterTime: number | null;
  code: string | null;
  /** "Until 4pm Friday" in the venue's words, when they gave one. */
  freeCancelUntil: string | null;
  /** Usual reply time, minutes. */
  replyMinutes: number;
  createdAt: number;
  /** The decision (result lockedAt) this booking was made under, when known. */
  decision: string | null;
  updatedAt: number;
  /** After a hand-off (a person on the desk, or a new organiser): the server's own words. */
  handoff?: { withDesk: boolean; line: string; nameChange: { name: string; messageToSend: string } | null; newName?: true } | null;
  /** After a cancel: what the organiser sends the venue themselves. */
  venueWords?: string | null;
  /** The exact state on the server, so a line never says more than is so. Absent for the stand-in. */
  on?: ServerBooking["state"];
  /** False: no tap on this phone can take it back, so no button offers it. */
  canCancel?: boolean;
  /** The organiser took the venue's other time, and the venue has yet to get it. */
  tookCounter?: boolean;
  /** The head count of the venue's other time. */
  counterSize?: number | null;
  /** What the venue asked for up front, when the server says so. */
  deposit?: { amountMinor: number | null; currency: string } | null;
  /** After a cancel of Tilly's: the server's words on whether the venue knows. */
  toldVenue?: string | null;
  /** There was a table before it ended, when the server says so. */
  hadTable?: boolean;
}

/** The booking is not the one the person read when they tapped, so the tap did nothing. The words say why. */
export class BookingMoved extends Error {}
const MOVED = {
  newer: "There's a newer booking on this plan now. Nothing was sent. Read it, then tap again.",
  table: "This table is booked now. Nothing was cancelled. Read it, then tap again.",
  offer: "Their offer isn't the one you tapped any more. Nothing was sent. Read what they say now, then tap again.",
  details: "This booking changed while you were reading. Nothing was sent. Read it, then tap again.",
};

const sameDetails = (a: BookingDetails, b: BookingDetails): boolean => a.planDate === b.planDate && a.time === b.time && a.partySize === b.partySize;
const sameOffer = (a: Booking, b: Booking): boolean => a.counterTime === b.counterTime && (a.counterSize ?? null) === (b.counterSize ?? null);

/** Every tap on a booking passes here first: it stands only for what was on the page (`read`), not for what came since (`now`). */
export function mustBeRead(read: Booking, now: Booking, what: "counter" | "cancel" | "own" | "name" | "revote"): void {
  if (read.id !== now.id) throw new BookingMoved(MOVED.newer);
  const offered = read.state === "counter_offered" && read.counterTime !== null;
  if (what === "counter" && (now.state !== "counter_offered" || now.counterTime === null || !sameOffer(read, now) || read.details.planDate !== now.details.planDate)) throw new BookingMoved(MOVED.offer);
  if (what === "cancel" && now.state === "confirmed" && read.state !== "confirmed") throw new BookingMoved(MOVED.table);
  // "No" to one other time is not a no to the next one.
  if (what === "cancel" && offered && now.counterTime !== null && !sameOffer(read, now)) throw new BookingMoved(MOVED.offer);
  if (what === "own" && (!sameDetails(read.details, now.details) || read.state !== now.state)) throw new BookingMoved(MOVED.details);
  if (what === "name" && read.handoff?.nameChange?.messageToSend !== now.handoff?.nameChange?.messageToSend) throw new BookingMoved(MOVED.details);
  // Opening the vote again can end a table: only for a booking that is over, as the page said.
  if (what === "revote" && !REPLAN.includes(now.state)) throw new BookingMoved(MOVED.details);
}

/** The plan moved on from this request (the server's note says why), so it is no table for the plan as it is now. */
export const planMovedOn = (b: Pick<Booking, "handoff">): boolean => !!b.handoff && !b.handoff.withDesk && !b.handoff.nameChange && !b.handoff.newName;

/** The exact details shown on the sheet; the approval stores these and the sender must match them. */
export function approvalDetails(d: BookingDetails, route: BookingRoute): Record<string, string | number> {
  return {
    venue: d.venue, date: d.planDate, time: d.time, windowStart: d.window?.start ?? "", windowEnd: d.window?.end ?? "",
    partySize: d.partySize, name: d.name, notes: d.notes.trim(), route,
  };
}

export interface BookingPort {
  /** False for the local stand-in: screens show "Test mode" and its preview buttons. */
  readonly live: boolean;
  get(planId: string): Promise<Booking | null>;
  /** Has this venue agreed to booking requests on WhatsApp (venue_messaging_optins)? */
  venueOptedIn(placeId: string): Promise<boolean>;
  /** After the organiser's tap. Tilly's route only. */
  /** `decision` is the result's lockedAt the organiser saw, so a later re-vote can tell old from new. */
  send(planId: string, pitchId: string, details: BookingDetails, decision?: string | null): Promise<Booking>;
  /** The person booked it themselves (own WhatsApp or a call) and tells us how it went. */
  recordOwn(planId: string, pitchId: string, details: BookingDetails, route: "self_whatsapp" | "call_self", outcome: "yes" | "no", decision?: string | null): Promise<Booking>;
  // Each tap below hands over the booking the person read. If it is another one now, nothing is sent (`BookingMoved`).
  /** "Did they say yes?" for a table asked for on the web or another phone. */
  answer?(planId: string, said: "yes" | "no", read: Booking): Promise<Booking>;
  /** The organiser's OK for a table outside their limits. */
  approve?(planId: string, read: Booking): Promise<Booking>;
  /** `read` holds the time and seats that were on the button. */
  acceptCounter(planId: string, read: Booking): Promise<Booking>;
  cancel(planId: string, read: Booking): Promise<Booking>;
  /** Before a re-vote: if the booking is another one than was read, draws it and throws `BookingMoved`. */
  stillAsRead?(planId: string, read: Booking): Promise<void>;
  /** A new organiser says the venue has their name now. Only bookings the server holds have this. */
  tellNameChange?(planId: string, read: Booking): Promise<Booking>;
  /** A request not sent yet that is under this organiser's name since the last one deleted their account: the line to show. */
  newNameLine?(planId: string): Promise<string | null>;
  subscribe(planId: string, cb: (b: Booking | null) => void): () => void;
}

/** Outcomes the stand-in can play, like the prototype's "Preview: venue full / confirmed". */
export type PreviewOutcome = "confirmed" | "declined" | "counter" | "no_reply";

export interface LocalBookings extends BookingPort {
  /** Dev and test builds: the "Test mode" badge and buttons that play the venue's answer. */
  readonly testMode: boolean;
  preview(planId: string, outcome: PreviewOutcome): void;
  /** What was "approved" (the details hash input) for each send, for tests. */
  approvals: Array<{ planId: string; details: Record<string, string | number> }>;
}

let n = 0;
function code(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 4; i++) s += a[Math.floor(Math.random() * a.length)];
  return `PLS-${s}`;
}

/** The stand-in. One per app run; nothing leaves the phone. */
export function localBookings(opts: { now?: () => number; seenAfterMs?: number; optedIn?: (placeId: string) => boolean; testMode?: boolean } = {}): LocalBookings {
  const now = opts.now ?? Date.now;
  const byPlan = new Map<string, Booking>();
  const subs = new Map<string, Set<(b: Booking | null) => void>>();
  const approvals: LocalBookings["approvals"] = [];
  const emit = (planId: string) => subs.get(planId)?.forEach((cb) => cb(byPlan.get(planId) ?? null));
  const set = (b: Booking) => {
    byPlan.set(b.planId, { ...b, updatedAt: now() });
    emit(b.planId);
    return byPlan.get(b.planId)!;
  };
  const must = (planId: string) => {
    const b = byPlan.get(planId);
    if (!b) throw new Error("No booking for this plan yet.");
    return b;
  };
  const fresh = (planId: string, pitchId: string, details: BookingDetails, route: BookingRoute, state: BookingState, decision: string | null = null): Booking => ({
    decision,
    id: `local-${++n}`,
    planId,
    pitchId,
    route,
    state,
    details,
    sentAt: route === "whatsapp" ? now() : null,
    seenAt: null,
    counterTime: null,
    code: null,
    freeCancelUntil: null,
    replyMinutes: 20,
    createdAt: now(),
    updatedAt: now(),
  });

  return {
    live: false,
    testMode: opts.testMode ?? true,
    approvals,
    async get(planId) {
      return byPlan.get(planId) ?? null;
    },
    async venueOptedIn(placeId) {
      return opts.optedIn ? opts.optedIn(placeId) : true;
    },
    async send(planId, pitchId, details, decision = null) {
      const cur = byPlan.get(planId);
      if (cur && ["sending", "sent", "read", "waiting", "followed_up", "counter_offered", "confirmed"].includes(cur.state)) {
        throw new Error("There's already a booking request for this plan.");
      }
      approvals.push({ planId, details: approvalDetails(details, "whatsapp") });
      const b = set(fresh(planId, pitchId, details, "whatsapp", "sent", decision));
      setTimeout(() => {
        const c = byPlan.get(planId);
        if (c && c.id === b.id && c.state === "sent") set({ ...c, state: "waiting", seenAt: now() });
      }, opts.seenAfterMs ?? 2500);
      return b;
    },
    async recordOwn(planId, pitchId, details, route, outcome, decision = null) {
      const b = fresh(planId, pitchId, details, route, outcome === "yes" ? "confirmed" : "declined", decision);
      return set(outcome === "yes" ? { ...b, code: null } : b);
    },
    async acceptCounter(planId, read) {
      const b = must(planId);
      mustBeRead(read, b, "counter");
      if (b.state !== "counter_offered" || b.counterTime === null) throw new Error("There's no other time to accept.");
      return set({ ...b, state: "confirmed", details: { ...b.details, time: b.counterTime }, code: code() });
    },
    async cancel(planId, read) {
      const b = must(planId);
      mustBeRead(read, b, "cancel");
      return set({ ...b, state: b.state === "confirmed" ? "cancelled_by_user" : "withdrawn" });
    },
    subscribe(planId, cb) {
      const s = subs.get(planId) ?? new Set();
      s.add(cb);
      subs.set(planId, s);
      return () => s.delete(cb);
    },
    preview(planId, outcome) {
      const b = byPlan.get(planId);
      if (!b) return;
      const seen = b.seenAt ?? now();
      if (outcome === "confirmed") set({ ...b, state: "confirmed", seenAt: seen, code: code(), freeCancelUntil: "Until 2 hours before" });
      else if (outcome === "declined") set({ ...b, state: "declined", seenAt: seen });
      else if (outcome === "no_reply") set({ ...b, state: "no_reply" });
      else set({ ...b, state: "counter_offered", seenAt: seen, counterTime: b.details.time + 45 });
    },
  };
}

/** Waiting states: the tracker spins and "Cancel request" shows. */
export const WAITING: readonly BookingState[] = ["sending", "sent", "read", "waiting", "followed_up"];
/** Re-plan states (docs/product/04 step 10). */
export const REPLAN: readonly BookingState[] = ["declined", "no_reply", "withdrawn", "cancelled_by_user"];

/**
 * A booking that ended before the current decision (the plan was re-voted after it) is history:
 * the new winner gets a fresh sheet. A runner-up booked after the decision is not history.
 */
export function currentBooking(b: Booking | null | undefined, lockedAt: string | null | undefined): Booking | null | undefined {
  if (!b || !lockedAt) return b;
  if (!REPLAN.includes(b.state)) return b;
  // Same decision: still this plan's booking. Compared by identity, so phone and server clocks don't matter.
  if (b.decision) return b.decision === lockedAt ? b : null;
  return b.createdAt <= Date.parse(lockedAt) ? null : b;
}
