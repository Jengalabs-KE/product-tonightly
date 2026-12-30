/**
 * The booking sheet's rules, in plain functions (plan/03 8.1, plan/12 K6 and K24, UI plan 2.6 "Refused
 * before sending"). Nothing here sends anything. The form and the sheet both ask these before the tap.
 */
import { formatClock } from "@tonightly/ui-native";
import type { BookingRoute } from "../data/booking";
import { addDays, dayOf, isoAt, minutesOf } from "../logic/time";
import type { Place } from "../logic/types";

export const TWO_HOURS = 2 * 3600_000;

/** When Tilly may send (K6) and, for the pilot, the desk's hours (K24). Times are minutes after midnight. */
export interface BookingRules {
  sendFrom: number;
  sendTo: number;
  /** The pilot: a person stands in for the agent, so Tilly asks only inside desk hours (K24). */
  deskPilot: boolean;
}

export const BOOKING_RULES: BookingRules = { sendFrom: 9 * 60, sendTo: 21 * 60, deskPilot: false };

/** Thursday to Sunday, 10:00 to 21:00 (K24). 0 is Sunday. */
const DESK_DAYS: readonly number[] = [4, 5, 6, 0];
const DESK_FROM = 10 * 60;
const DESK_TO = 21 * 60;

/** The time of day the request goes out when it is queued. */
export const QUEUED_TEXT = formatClock(BOOKING_RULES.sendFrom);

/** The moment the ask can go: now inside the sending window, else the next 9:00am. */
export function sendMoment(now: number, rules: BookingRules = BOOKING_RULES): { at: number; queued: boolean } {
  const today = dayOf(new Date(now));
  const m = minutesOf(new Date(now).toISOString(), today);
  if (m >= rules.sendFrom && m < rules.sendTo) return { at: now, queued: false };
  const day = m < rules.sendFrom ? today : addDays(today, 1);
  return { at: Date.parse(isoAt(day, rules.sendFrom)), queued: true };
}

/** The built form's own test: the table is less than 2 hours from now. */
export function plainTooSoon(day: string, time: number, now: number): boolean {
  return day ? Date.parse(isoAt(day, time)) - now < TWO_HOURS : true;
}

/** Too close for Tilly to ask: under 2 hours from when the ask can go (a late tap counts from 9:00am). */
export function tooClose(day: string, time: number, now: number, rules: BookingRules = BOOKING_RULES): boolean {
  if (!day) return true;
  return Date.parse(isoAt(day, time)) - sendMoment(now, rules).at < TWO_HOURS;
}

/** Is the table time inside the desk's hours (Thursday to Sunday, 10:00 to 21:00)? */
export function insideDeskHours(day: string, time: number): boolean {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return DESK_DAYS.includes(weekday) && time >= DESK_FROM && time < DESK_TO;
}

export type Block = "no_number" | "too_close" | "outside_desk";

export interface BlockInput {
  day: string;
  time: number;
  now: number;
  /** Has the desk confirmed the venue's number and has the venue agreed (venue_messaging_optins)? */
  optedIn: boolean;
  rules?: BookingRules;
}

/**
 * Why Tilly cannot ask this venue for this time, or null when she can. One reason, in this order:
 * no number the desk has confirmed, too close to the time, outside the desk's hours.
 * A request sent late at night counts from the next 9:00am, so it can be too close when 9:00am is.
 */
export function tillyBlock({ day, time, now, optedIn, rules = BOOKING_RULES }: BlockInput): Block | null {
  if (!optedIn) return "no_number";
  if (tooClose(day, time, now, rules)) return "too_close";
  if (rules.deskPilot && !insideDeskHours(day, time)) return "outside_desk";
  return null;
}

/** "We'll send at 9:00am." applies when the tap lands outside the sending window but still leaves 2 hours. */
export function queuedAt(input: BlockInput): number | null {
  const { day, now, rules = BOOKING_RULES } = input;
  if (!day || tillyBlock(input) !== null) return null;
  const m = sendMoment(now, rules);
  return m.queued ? m.at : null;
}

/** The words for a refusal before sending. They say why, and that the self routes still work. */
export function blockWords(b: Block, venue: string): string {
  if (b === "too_close") return "It's too close to the time for Tilly to ask. Call them or message them yourself.";
  if (b === "outside_desk") return "Tilly asks venues for this time only Thursday to Sunday, 10:00am to 9:00pm. Send it from your WhatsApp or call them.";
  return `We haven't confirmed ${venue}'s number by phone yet, so Tilly can't message them. Send it from your WhatsApp or call them.`;
}

export interface RouteInput {
  place: Place | null;
  /** The organiser chose to message or call the venue themselves. */
  self: boolean;
  optedIn: boolean;
  /** Too close to the time for Tilly to ask: call first. */
  tooSoon: boolean;
  /** Another reason Tilly cannot ask (the desk's hours). */
  held?: boolean;
}

/**
 * The route. Tilly's WhatsApp route only for a venue that opted in, at least 2 hours before the time
 * (plan/03 8.1). Inside 2 hours: call first, then their WhatsApp if there is no phone.
 */
export function routeFor({ place, self, optedIn, tooSoon, held }: RouteInput): BookingRoute | "none" {
  if (!place) return "none";
  if (!self && place.whatsapp && optedIn && !tooSoon && !held) return "whatsapp";
  if (tooSoon && place.phone) return "call_self";
  if (place.whatsapp) return "self_whatsapp";
  return place.phone ? "call_self" : "none";
}

/** Why the built screen shows the route it shows. */
export function whyRoute(i: { self: boolean; tooSoon: boolean; optedIn: boolean; place: Place | null }): "self" | "soon" | "not_joined" | "phone_only" {
  return i.self ? "self" : i.tooSoon && i.optedIn ? "soon" : i.place?.whatsapp ? "not_joined" : "phone_only";
}

/** Does the venue have any way to be booked, through Plansy or by the person? */
export function hasAnyChannel(place: Place | null): boolean {
  if (!place) return false;
  return !!(place.whatsapp || place.phone || place.website || place.instagram);
}

/** The venue's own site, when it is an address a phone may open. */
export function otherSite(url: string | null | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

/** "Open till 11pm" and "Groups up to 8": the facts a place page shows, as the sheet's two reasons. */
export function placeReasons(place: Pick<Place, "groupCapacity">, openText: string | null): string[] {
  const out: string[] = [];
  if (openText) out.push(openText);
  if (place.groupCapacity) out.push(`Takes groups of up to ${place.groupCapacity}`);
  return out.slice(0, 2);
}
