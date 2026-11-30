/**
 * The calendar file (docs/product/03 E2): one event in iCalendar form (RFC 5545), which every
 * calendar app opens. Times are in UTC ("Z"), so the file needs no time-zone block and shows the
 * right local time on any phone. One alert 2 hours before, matching Plansy's own reminder.
 *
 * The file carries what the person already sees on the card: title, time, place, party size and
 * the booking code. Never anyone's phone number or private needs.
 */
import { formatClock } from "@tonightly/ui-native";
import { cardTimes, type NightCard } from "./card";
import { eventTitle, mapPinUrl, utcStamp } from "./links";

/** Escapes text values (RFC 5545 3.3.11). */
export function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

/** Folds a line at 75 octets (RFC 5545 3.1), never inside a UTF-8 character. */
export function icsFold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (curBytes + b > limit) {
      out.push(cur);
      cur = "";
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/** What the event's notes say. */
export function eventNotes(card: NightCard): string {
  const lines: string[] = [];
  if (card.booking?.confirmed) {
    lines.push(`Table for ${card.booking.partySize}${card.startMin !== null ? ` at ${formatClock(card.startMin)}` : ""}.`);
    if (card.booking.code) lines.push(`Booking code: ${card.booking.code}.`);
    if (card.booking.freeCancelUntil) lines.push(`Free cancellation: ${card.booking.freeCancelUntil}.`);
  }
  if (card.venue) lines.push(`Map: ${mapPinUrl(card.venue)}`);
  lines.push("Planned with Plansy.");
  return lines.join("\n");
}

/** The whole file, or null when the night has no time yet. `now` stamps DTSTAMP. */
export function buildIcs(card: NightCard, now: number): string | null {
  const t = cardTimes(card);
  if (!t) return null;
  const location = [card.venue?.name, card.venue?.address].filter(Boolean).join(", ");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Plansy//Plan card//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    // Same UID every time for the same plan, so adding it twice updates one event.
    `UID:plan-${card.planId}@plansy`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(t.start)}`,
    `DTEND:${utcStamp(t.end)}`,
    `SUMMARY:${icsEscape(eventTitle(card))}`,
    ...(location ? [`LOCATION:${icsEscape(location)}`] : []),
    ...(card.venue && card.venue.lat !== null && card.venue.lng !== null ? [`GEO:${card.venue.lat};${card.venue.lng}`] : []),
    `DESCRIPTION:${icsEscape(eventNotes(card))}`,
    "STATUS:CONFIRMED",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape(eventTitle(card))}`,
    "TRIGGER:-PT2H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

/** A file name people recognise: "plansy-dinner-2026-12-05.ics". */
export function icsFileName(card: Pick<NightCard, "title" | "planDate">): string {
  const slug = card.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "plan";
  return `plansy-${slug}${card.planDate ? `-${card.planDate}` : ""}.ics`;
}
