/**
 * The booking facts the plan card, the hold sheet and "Did you go?" need, behind one small port.
 *
 * G4's routes (`packages/contracts/src/bookings.ts`: `planBooking`, `askDesk`, `checkInBooking`,
 * `answerSelfBooking`) are written but not yet mounted in `apps/api/src/app.ts` or exported from
 * `packages/contracts/src/index.ts`, and neither file is this part's to change. So the app cannot call
 * them through the typed client yet. This port has the contract's shapes; the stand-in below keeps the
 * screens and tests honest until the integrator mounts the routes, and a live port then replaces it in
 * `deskPort.tsx` and nowhere else. In a release build the port says it is not available and the
 * screens hide the buttons that would need it (nothing is faked).
 */
import { holdRef } from "../logic/copy";
import type { Booking as LocalBooking } from "./booking";
import type { BookingView } from "../logic/types";

export interface HoldAsk {
  placeId: string;
  venue: string;
  /** The table time, ISO. */
  slot: string;
  partySize: number;
}

export interface DeskPort {
  /** False in a release build: the routes are not mounted yet, so no hold, no check-in. */
  readonly available: boolean;
  /** Dev and test builds say "Test mode: nothing is sent". */
  readonly testMode: boolean;
  get(planId: string): Promise<BookingView | null>;
  /** The organiser's tap on the hold sheet. Sends nothing by itself in the stand-in; the desk acts on it. */
  askHold(planId: string, ask: HoldAsk): Promise<BookingView>;
  stopHold(planId: string): Promise<BookingView | null>;
  /** "Did they say yes?" */
  answer(planId: string, answer: "yes" | "no" | "another_time"): Promise<BookingView | null>;
  /** "We're here", or "Yes, we went". Counted once. */
  checkIn(planId: string): Promise<void>;
  subscribe(planId: string, cb: (b: BookingView | null) => void): () => void;
}

export interface LocalDesk extends DeskPort {
  /** Tests and the preview play the venue's side. */
  set(planId: string, patch: Partial<BookingView> | null): void;
  checkIns: string[];
  holds: Array<{ planId: string; ask: HoldAsk; ref: string }>;
}

export function localDesk(opts: { available?: boolean; testMode?: boolean } = {}): LocalDesk {
  const available = opts.available ?? true;
  const byPlan = new Map<string, BookingView>();
  const subs = new Map<string, Set<(b: BookingView | null) => void>>();
  const emit = (planId: string) => subs.get(planId)?.forEach((cb) => cb(byPlan.get(planId) ?? null));
  const checkIns: string[] = [];
  const holds: LocalDesk["holds"] = [];
  const base = (ask: HoldAsk, planId: string): BookingView => ({
    state: "waiting", route: "agent", intent: "hold", venue: ask.venue, code: holdRef(planId), slot: Date.parse(ask.slot), partySize: ask.partySize,
    label: "Not confirmed yet", approvalNeeded: null, holdLimit: null, cause: null,
  });
  return {
    available,
    testMode: opts.testMode ?? true,
    checkIns,
    holds,
    async get(planId) {
      return byPlan.get(planId) ?? null;
    },
    async askHold(planId, ask) {
      if (!available) throw new Error("Holding a table isn't ready yet. Message or call the venue yourself.");
      const cur = byPlan.get(planId);
      if (cur && !["released", "declined", "cancelled_by_user", "withdrawn"].includes(cur.state)) throw new Error("There is already a booking for this plan.");
      holds.push({ planId, ask, ref: holdRef(planId) });
      byPlan.set(planId, base(ask, planId));
      emit(planId);
      return byPlan.get(planId)!;
    },
    async stopHold(planId) {
      const cur = byPlan.get(planId);
      if (!cur) return null;
      byPlan.set(planId, { ...cur, state: "released" });
      emit(planId);
      return byPlan.get(planId)!;
    },
    async answer(planId, answer) {
      const cur = byPlan.get(planId);
      if (!cur) return null;
      byPlan.set(planId, { ...cur, state: answer === "no" ? "declined" : "confirmed", label: answer === "no" ? "They said no" : "Confirmed by you" });
      emit(planId);
      return byPlan.get(planId)!;
    },
    async checkIn(planId) {
      checkIns.push(planId);
    },
    subscribe(planId, cb) {
      const s = subs.get(planId) ?? new Set();
      s.add(cb);
      subs.set(planId, s);
      return () => s.delete(cb);
    },
    set(planId, patch) {
      if (patch === null) byPlan.delete(planId);
      else {
        const cur = byPlan.get(planId) ?? { state: "waiting", route: "agent" as const, intent: "request" as const, venue: "Venue", code: null, slot: null, partySize: null, label: null, approvalNeeded: null, holdLimit: null, cause: null };
        byPlan.set(planId, { ...cur, ...patch });
      }
      emit(planId);
    },
  };
}

/** The phone's own record (B14's booking port) as the view the card reads. */
export function viewOfLocal(b: LocalBooking | null | undefined): BookingView | null {
  if (!b) return null;
  const [y, m, d] = b.details.planDate.split("-").map(Number);
  // Nairobi is UTC+3 with no daylight saving.
  const slot = y && m && d ? Date.UTC(y, m - 1, d, 0, b.details.time - 180) : null;
  return {
    state: b.state,
    route: b.route === "whatsapp" ? "agent" : b.route === "self_whatsapp" ? "message" : "call",
    intent: "request",
    venue: b.details.venue,
    code: b.code,
    slot,
    partySize: b.details.partySize,
    label: b.state === "confirmed" ? (b.route === "whatsapp" ? "Booked with Plansy" : "Confirmed by you") : null,
    approvalNeeded: null,
    holdLimit: null,
    cause: null,
  };
}
