import { z } from "zod";
import { IsoDate, IsoTime, Ok, Uuid } from "./common";
import type { RouteDef } from "./routes";

/**
 * pt28 (plan/17 T28, alerts only; DECISIONS #50): "Tell me if a table or ticket frees up".
 *
 * On a place that takes Plansy bookings the person picks a day, a time window and how many people; on a
 * sold-out event they tap once. When a Plansy booking at the place is cancelled, or the event comes back
 * on sale, they get one alert (notification type `freed_up`). Nothing is booked or held for them, and
 * nobody is followed. At most 3 alerts on at a time. Switching one off is one tap.
 */

/** The most alerts one person may have on at a time (decision #50 point 3; the database holds the same number). */
export const FREED_ALERTS_MAX = 3;

/** The booking methods for which a table can be booked, and so cancelled, through Plansy. */
const PLANSY_BOOKED = ["whatsapp", "call"];

/**
 * The table alert is offered only on places that take Plansy bookings (decision #50 point 4): open (or
 * not yet checked) and booked by WhatsApp or by phone. The same rule as
 * private.place_takes_plansy_bookings in supabase/migrations/20261213150000_pt28_01_freed_alerts.sql.
 */
export function takesPlansyBookings(place: { status: string; bookingMethod: string | null }): boolean {
  return (place.status === "open" || place.status === "unverified") && PLANSY_BOOKED.includes(place.bookingMethod ?? "");
}

/** The ticket alert is offered only on a sold-out event that has not started. */
export function ticketAlertOffered(event: { status: string; startsAt: string }, now: Date = new Date()): boolean {
  return event.status === "sold_out" && Date.parse(event.startsAt) > now.getTime();
}

/** "19:30": a local time in the place's city, on the quarter hour. */
export const ClockTime = z.string().regex(/^([01]\d|2[0-3]):(00|15|30|45)$/, "a time like 19:30");

export const FreedAlert = z.object({
  id: Uuid,
  kind: z.enum(["table", "ticket"]),
  placeId: Uuid.nullable(),
  eventId: Uuid.nullable(),
  /** The place's name or the event's title. */
  name: z.string(),
  /** Table alerts: the day, the window and the party size. Null for tickets. */
  day: IsoDate.nullable(),
  from: ClockTime.nullable(),
  to: ClockTime.nullable(),
  partySize: z.number().int().nullable(),
  /** After this the alert does nothing: the end of the window, or the event's start. */
  expiresAt: IsoTime,
  createdAt: IsoTime,
});
export type FreedAlert = z.infer<typeof FreedAlert>;

export const FreedAlertList = z.object({
  /** The person's alerts that are on, newest first. Taken-down places and events are left out. */
  alerts: z.array(FreedAlert),
  max: z.number().int(),
});

export const CreateFreedAlertBody = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("table"),
    placeId: Uuid,
    day: IsoDate,
    from: ClockTime,
    to: ClockTime,
    partySize: z.number().int().min(1).max(40),
  }).refine((b) => b.from <= b.to, { message: "The window has to end after it starts.", path: ["to"] }),
  z.strictObject({ kind: z.literal("ticket"), eventId: Uuid }),
]);

export const FreedAlertResponse = z.object({ alert: FreedAlert });
export const FreedAlertParams = z.strictObject({ alertId: Uuid });

const r = <const T extends RouteDef>(def: T): T => def;

export const freedAlertRoutes = {
  listFreedAlerts: r({ method: "GET", path: "/me/freed-alerts", access: "member", limit: "read",
    response: FreedAlertList, status: 200,
    summary: "Your table and ticket alerts that are on." }),
  createFreedAlert: r({ method: "POST", path: "/me/freed-alerts", access: "member", limit: "write",
    body: CreateFreedAlertBody, response: FreedAlertResponse, status: 201,
    summary: "Tell me if a table frees up at this place, or a ticket for this sold-out event. An alert only: nothing is booked or held. At most 3 on." }),
  turnOffFreedAlert: r({ method: "DELETE", path: "/me/freed-alerts/:alertId", access: "member", limit: "write",
    params: FreedAlertParams, response: Ok, status: 200,
    summary: "Switch one alert off. Only your own; already off is fine." }),
} as const;
