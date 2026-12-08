/**
 * Safe ride home and the "home safe?" check (docs/product/03 E5, docs/product/12 E4/E5).
 *
 * What this version does, all on the phone and only when the person turns it on:
 * - a first check at the time they pick (default: when the night ends), and one more 30 minutes
 *   later if they have not answered;
 * - "I'm home" tells the crew through the night route (words and a time, no location);
 * - their trusted contact (a name and number kept on this phone only) can be sent the plan or a
 *   "home safe" text in one tap, from their own WhatsApp or SMS.
 *
 * What it does not do yet, and says so on screen: tell the trusted contact by itself when both
 * checks go unanswered. That needs the server (B24's `home_safe` job and the contact's number held
 * with consent); a phone that is off or out of battery cannot do it.
 */
import { cardTimes, type NightCard } from "./card";
import { mapPinUrl } from "./links";
import { whenText } from "./reminders";
import { dayText } from "../../plan/logic/time";

export const SECOND_CHECK_MIN = 30;
/** Choices for the first check, in minutes after the night's end (0 = at the end). */
export const CHECK_OFFSETS = [0, 60, 120] as const;

export interface HomeSafeSettings {
  on: boolean;
  /** When the first check goes off (ms). */
  at: number | null;
  /** The person answered "I'm home" (ms). */
  homeAt: number | null;
  /** They said "not yet" (ms): the next check is 30 minutes later. */
  snoozedAt: number | null;
  /** "I'm home safe." reached the night route. False while it waits for a connection. */
  told: boolean;
}

export const HOME_SAFE_OFF: HomeSafeSettings = { on: false, at: null, homeAt: null, snoozedAt: null, told: false };

export interface TrustedContact {
  name: string;
  /** E.164, e.g. "+254000123456". */
  phone: string;
}

/** The first check, `offsetMin` after the night ends. */
export function checkTime(card: NightCard, offsetMin: number): number | null {
  const t = cardTimes(card);
  return t ? t.end + offsetMin * 60_000 : null;
}

export type CheckState = "off" | "waiting" | "due" | "second" | "done" | "missed";

/**
 * Where the check is now. Without an answer: `due` for 30 minutes from the first check, then
 * `second` for 30 minutes, then `missed`. "Not yet" waits 30 minutes, then `second`, then `missed`.
 */
export function checkState(s: HomeSafeSettings, now: number): CheckState {
  if (!s.on || s.at === null) return "off";
  if (s.homeAt !== null) return "done";
  const half = SECOND_CHECK_MIN * 60_000;
  if (s.snoozedAt !== null) {
    const next = s.snoozedAt + half;
    if (now < next) return "waiting";
    return now < next + half ? "second" : "missed";
  }
  if (now < s.at) return "waiting";
  if (now < s.at + half) return "due";
  return now < s.at + 2 * half ? "second" : "missed";
}

/** The times local alerts are set for. */
export function alertTimes(s: HomeSafeSettings): number[] {
  if (!s.on || s.at === null || s.homeAt !== null) return [];
  const base = s.snoozedAt !== null ? s.snoozedAt + SECOND_CHECK_MIN * 60_000 : s.at;
  return s.snoozedAt !== null ? [base] : [base, base + SECOND_CHECK_MIN * 60_000];
}

/** The text for a trusted contact: where and when, and when it should end. No live location. */
export function sharePlanMessage(card: NightCard, from: string | null): string {
  const t = cardTimes(card);
  const who = from ? `${from} is` : "I'm";
  const where = card.venue ? `${card.venue.name}${card.venue.address ? `, ${card.venue.address}` : ""}` : "out";
  const when = t && card.planDate ? ` on ${dayText(card.planDate)} from ${whenText(t.start, null, card.tz)} until about ${whenText(t.end, card.planDate, card.tz)}` : "";
  const crew = card.people.filter((p) => p.state === "in" && !p.me).length;
  const withWho = crew ? ` with ${crew} friend${crew === 1 ? "" : "s"}` : "";
  const map = card.venue ? ` Map: ${mapPinUrl(card.venue)}.` : "";
  const code = card.booking?.confirmed && card.booking.code ? ` Booking code ${card.booking.code}.` : "";
  return `${who} at ${where}${when}${withWho}.${map}${code} Sent from Plansy so you know where I'll be.`;
}

/**
 * "Share my trip" (T42): leaving the venue now, and will say when home. Sent from the person's own
 * WhatsApp or SMS. Never a home address or a location: only the name of the place being left. Live
 * location, if they want it, is shared from the ride app or WhatsApp. Same words as the web's.
 */
export function shareTripMessage(venueName: string | null, from: string | null): string {
  const place = (venueName ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const who = from ? `${from.replace(/\s+/g, " ").trim().slice(0, 40)} here: ` : "";
  return `${who}I'm leaving ${place || "now"}${place ? " now" : ""} and heading home. I'll message you when I'm home. Sent from Plansy.`;
}

export function homeSafeText(from: string | null): string {
  return `${from ? `${from} here: ` : ""}I'm home safe. Thanks for keeping an eye out.`;
}
