// Which part of the booking screen shows. Apart from selfBookingCalls.ts, which brings the contract's
// checks with it: the screen needs this at once and loads the calls when it first makes one.
import type { Booking } from "@tonightly/contracts";

export type SelfBooking = Booking;

/** What the screen shows for the plan's latest booking. */
export type Phase = "start" | "ask" | "waiting_ok" | "done" | "none";

const DEAD = new Set(["declined", "withdrawn", "cancelled_by_user", "cancelled_by_venue", "expired", "no_reply", "venue_opted_out", "send_failed"]);

/** Which part of the screen to draw: start one, answer "Did they say yes?", or show the result. */
export function phaseOf(planStatus: string, booking: Booking | null): Phase {
  if (booking && !DEAD.has(booking.state)) {
    if (booking.state === "handed_off") return "ask";
    if (booking.approvalNeeded || booking.state === "draft" || booking.state === "counter_offered") return "waiting_ok";
    return "done";
  }
  return planStatus === "locked" ? "start" : "none";
}
