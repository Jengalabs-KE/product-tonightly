// Links the night page opens: maps, ride apps, calls, WhatsApp, calendar. All plain links to another
// app or site, with the details filled in; nothing here sends anything or calls a paid service.
// Same links as the phone (apps/mobile/src/features/night/logic/links.ts).
// Ride apps: Uber publishes a link that takes a drop-off, so it carries the venue. Bolt and Little publish
// no link or app scheme that takes a destination (the phone part checked this on 2 Dec 2026), so their
// buttons stay the app makers' home pages with `fillsDropOff: false` and the page shows the address to
// paste. Do not add guessed parameters; change this file and the phone's together if either publishes one.
import { clock, dayLabel } from "@/src/consumer/lib/format";
import { DEFAULT_LENGTH_MIN, type CardVenue, type NightCard } from "./card";

type Where = Pick<CardVenue, "name" | "address" | "lat" | "lng">;

function where(v: Where): string {
  if (v.lat !== null && v.lng !== null) return `${v.lat},${v.lng}`;
  return [v.name, v.address].filter(Boolean).join(", ");
}

export type MapsApp = "google" | "apple";

/** Directions from where the person is now to the venue. */
export function directionsUrl(v: Where, app: MapsApp = "google"): string {
  if (app === "apple") return `https://maps.apple.com/?daddr=${encodeURIComponent(where(v))}&q=${encodeURIComponent(v.name)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where(v))}`;
}

/** A pin anyone can open (for "share my plan"). */
export function mapPinUrl(v: Where): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where(v))}`;
}

export interface RideLink {
  key: "uber" | "bolt" | "little";
  label: string;
  url: string;
  /** True when the link fills in the drop-off; false when the person types or pastes the address. */
  fillsDropOff: boolean;
}

/** Ride links to the venue (going) or, with `home`, a plain open of each app (going home). Uber takes a
 * drop-off point; Bolt and Little open the app. Same as the phone's rideLinks. */
export function rideLinks(v: Where | null, opts: { home?: boolean } = {}): RideLink[] {
  const canDrop = !opts.home && v !== null && v.lat !== null && v.lng !== null;
  const uber = canDrop
    ? `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${v!.lat}&dropoff[longitude]=${v!.lng}&dropoff[nickname]=${encodeURIComponent(v.name)}`
    : "https://m.uber.com/ul/?action=setPickup&pickup=my_location";
  return [
    { key: "uber", label: "Uber", url: uber, fillsDropOff: canDrop },
    { key: "bolt", label: "Bolt", url: "https://bolt.eu/", fillsDropOff: false },
    { key: "little", label: "Little", url: "https://little.africa/", fillsDropOff: false },
  ];
}

/** A phone call. Keeps "+" and digits only. */
export function telUrl(number: string): string {
  return `tel:${number.replace(/[^0-9+]/g, "")}`;
}

/** A text message with words filled in, to a number or (null) letting the person pick. Same as the phone's. */
export function smsUrl(number: string | null, body: string): string {
  return `sms:${number ? number.replace(/[^0-9+]/g, "") : ""}?body=${encodeURIComponent(body)}`;
}

/**
 * "Share my trip" (T42): the person is leaving the venue now and will say when they're home. Sent from
 * their own WhatsApp or SMS. Never a home address or a location: only the name of the place being left.
 * Same words as the phone's (apps/mobile/src/features/night/logic/homeSafe.ts).
 */
export function shareTripMessage(venueName: string | null, from: string | null): string {
  const place = (venueName ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const who = from ? `${from.replace(/\s+/g, " ").trim().slice(0, 40)} here: ` : "";
  return `${who}I'm leaving ${place || "now"}${place ? " now" : ""} and heading home. I'll message you when I'm home. Sent from Plansy.`;
}

/** WhatsApp chat with a number, words filled in. The person taps send there. */
export function whatsappToUrl(number: string, text: string): string {
  return `https://wa.me/${number.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp's own picker: the person chooses the chat. */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** "20261205T170000Z" for Google's template link. */
export function utcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** "Dinner at Saffron Yard" or the plan's own title. */
export function eventTitle(card: Pick<NightCard, "title" | "venue">): string {
  return card.venue ? `${card.title} at ${card.venue.name}` : card.title;
}

/** Google Calendar's "add event" page, filled in. Null without a time. */
export function googleCalendarUrl(card: NightCard): string | null {
  if (card.startMs === null) return null;
  const end = card.endMs ?? card.startMs + DEFAULT_LENGTH_MIN * 60_000;
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: eventTitle(card),
    dates: `${utcStamp(card.startMs)}/${utcStamp(end)}`,
    details: `${card.title}. Planned in Plansy.`,
    location: [card.venue?.name, card.venue?.address].filter(Boolean).join(", "),
    ctz: card.tz,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** The text a person sends to someone they trust: where, when, with how many. No live location. `over`: the night has been. */
export function sharePlanMessage(card: NightCard, from: string | null, over = false): string {
  const who = over ? `${from ?? "I"} was` : from ? `${from} is` : "I'm";
  const place = card.venue ? `${card.venue.name}${card.venue.address ? `, ${card.venue.address}` : ""}` : "out";
  const when = card.startMs !== null ? ` on ${dayLabel(card.startMs, card.tz)} from ${clock(card.startMs, card.tz)}${card.endKnown && card.endMs !== null ? ` until about ${clock(card.endMs, card.tz)}` : ""}` : "";
  const crew = card.people.filter((p) => p.state === "in" && !p.me).length;
  const withWho = crew ? ` with ${crew} friend${crew === 1 ? "" : "s"}` : "";
  const map = card.venue ? ` Map: ${mapPinUrl(card.venue)}.` : "";
  return `${who} at ${place}${when}${withWho}.${map} Sent from Plansy so you know where ${over ? "I was" : "I'll be"}.`;
}
