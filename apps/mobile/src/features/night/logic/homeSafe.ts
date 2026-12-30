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
import type { NightAskResult, NightView } from "@tonightly/contracts";
import { cardTimes, type CardPerson, type NightCard } from "./card";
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
  /** They said "not yet" (ms): we ask again 30 minutes later. */
  snoozedAt: number | null;
  /** "I'm home safe." reached the night route. False while it waits for a connection. */
  told: boolean;
  /** They have read that it was refused or came too late, so it is not said again. It can still be sent in time. */
  said?: boolean;
}

/** "Home safe" sent the next day would only confuse the crew: after this long it is not sent, and the person is told so. */
export const SEND_WITHIN_MS = 12 * 3600_000;
export const tooLate = (homeAt: number, now = Date.now()): boolean => now - homeAt > SEND_WITHIN_MS;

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
 * `second` for 30 minutes, then `missed`. "Not yet" from the first check on waits 30 minutes, then
 * `second`, then `missed`. "Not yet" before the first check asks again 30 minutes later (`second`) and
 * leaves the first check and the one after it as they were.
 */
export function checkState(s: HomeSafeSettings, now: number): CheckState {
  if (!s.on || s.at === null) return "off";
  if (s.homeAt !== null) return "done";
  const half = SECOND_CHECK_MIN * 60_000;
  if (s.snoozedAt !== null && s.snoozedAt >= s.at) {
    const next = s.snoozedAt + half;
    if (now < next) return "waiting";
    return now < next + half ? "second" : "missed";
  }
  if (now < s.at) return s.snoozedAt !== null && now >= s.snoozedAt + half ? "second" : "waiting";
  if (now < s.at + half) return "due";
  return now < s.at + 2 * half ? "second" : "missed";
}

/** The times local alerts are set for. */
export function alertTimes(s: HomeSafeSettings): number[] {
  if (!s.on || s.at === null || s.homeAt !== null) return [];
  const half = SECOND_CHECK_MIN * 60_000;
  const checks = [s.at, s.at + half];
  if (s.snoozedAt === null) return checks;
  const again = s.snoozedAt + half;
  // "Not yet" before the first check: the page still promises that check, so its alerts stay.
  return s.snoozedAt < s.at ? [...new Set([again, ...checks])].sort((a, b) => a - b) : [again];
}

/** Those of them that are still to come. */
export const comingTimes = (s: HomeSafeSettings, now: number): number[] => alertTimes(s).filter((t) => t > now);

/** The text for a trusted contact: where and when, and when it should end. No live location. */
export function sharePlanMessage(card: NightCard, from: string | null): string {
  const t = cardTimes(card);
  const who = from ? `${from} is` : "I'm";
  const where = card.venue ? `${card.venue.name}${card.venue.address ? `, ${card.venue.address}` : ""}` : "out";
  const when = t && card.planDate ? ` on ${dayText(card.planDate)} from ${whenText(t.start, null, card.tz)}${card.endKnown ? ` until about ${whenText(t.end, card.planDate, card.tz)}` : ""}` : "";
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

export type AskOffer = { kind: "hidden" } | { kind: "ready"; notHome: number; guests: number } | { kind: "guests"; guests: number } | { kind: "wait"; lastAt: number; nextAt: number };

/**
 * Whether to offer "Home safe?" to the crew (T42) now. Only to someone who is in, and only while
 * someone else still in hasn't said they're home: when everyone is home it is not offered. Inside the
 * 30 minutes after the last ask, it says when the next one can go. The server checks it all again.
 * Same rule as the web's.
 */
export function askOffer(people: Pick<CardPerson, "id" | "state" | "me" | "guest">[], marks: NightView | null | undefined, now: number): AskOffer {
  if (!marks) return { kind: "hidden" };
  const me = people.find((p) => p.me);
  if (me?.state !== "in" || me.guest) return { kind: "hidden" }; // a web guest cannot ask
  const home = new Set(marks.homeSafe.map((h) => h.userId));
  const left = people.filter((p) => p.state === "in" && !p.me && !home.has(p.id));
  const guests = left.filter((p) => p.guest).length;
  const notHome = left.length - guests;
  if (notHome === 0) return guests ? { kind: "guests", guests } : { kind: "hidden" };
  const a = marks.ask;
  if (a && now < Date.parse(a.nextAt)) return { kind: "wait", lastAt: Date.parse(a.lastAt), nextAt: Date.parse(a.nextAt) };
  return { kind: "ready", notHome, guests };
}

/** What an ask did, in words. */
export function askNoteText(r: NightAskResult, card: Pick<NightCard, "planDate" | "tz">): string {
  if (r.outcome === "sent") return `Sent to ${r.asked} friend${r.asked === 1 ? "" : "s"} with the Plansy app. It reaches them only if their Plansy notifications are on. Guests without the app aren't asked: message them yourself.`;
  if (r.outcome === "nobody_to_ask") return "Nobody with the Plansy app is left to ask. Guests without the app aren't asked: message them yourself.";
  const a = r.night.ask;
  return a
    ? `Your crew was asked at ${whenText(Date.parse(a.lastAt), card.planDate, card.tz)}. Nothing more was sent. You can ask again at ${whenText(Date.parse(a.nextAt), card.planDate, card.tz)}.`
    : "Your crew was asked a moment ago. Nothing more was sent.";
}

/** A friend's "Home safe?" went to this person, and they haven't said they're home yet. */
export function crewAskedMe(marks: NightView | null | undefined): boolean {
  return !!marks?.ask?.toMe && !marks.me.homeSafeAt;
}

export function homeSafeText(from: string | null): string {
  return `${from ? `${from} here: ` : ""}I'm home safe. Thanks for keeping an eye out.`;
}
