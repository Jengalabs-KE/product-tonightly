/**
 * Links the night card opens: maps, ride apps, calls, messages. Plain https links where the app
 * maker publishes one, so they work whether or not the app is installed (the link opens the app,
 * the store or the website). Nothing here sends anything by itself: every link opens another app
 * with the details filled in, and the person taps send there.
 *
 * Ride apps (docs/product/03 C16, E5): Uber publishes a universal link that takes a drop-off point
 * (developer.uber.com/docs/deep-linking). Bolt and Little publish no drop-off link: checked 2 Dec 2026,
 * neither company documents a public link or app scheme that takes a destination (Bolt's and Little's
 * store pages and sites show none; the parameter names seen in forums are not published by them).
 * We use only public formats, so their buttons keep the app maker's home page (which opens the app or
 * its store page) and the card shows the venue's address to paste, with `fillsDropOff: false`. Do not
 * add made-up parameters: an unknown one is ignored at best and can open the wrong screen. If either
 * company publishes a format, add it in `rideLinks` below and flip `fillsDropOff` for that app.
 * Check every link on a real phone (Mac device check).
 */
import { DEFAULT_TZ, isoAt } from "../../plan/logic/time";
import { cardTimes, type CardVenue, type NightCard } from "./card";

export type MapsApp = "google" | "apple";

function where(v: Pick<CardVenue, "name" | "address" | "lat" | "lng">): string {
  if (v.lat !== null && v.lng !== null) return `${v.lat},${v.lng}`;
  return [v.name, v.address].filter(Boolean).join(", ");
}

/** Directions from where the person is now to the venue. */
export function directionsUrl(v: Pick<CardVenue, "name" | "address" | "lat" | "lng">, app: MapsApp): string {
  if (app === "apple") {
    const q = encodeURIComponent(v.name);
    return `https://maps.apple.com/?daddr=${encodeURIComponent(where(v))}&q=${q}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where(v))}`;
}

/** A pin anyone can open (for "share my plan"). */
export function mapPinUrl(v: Pick<CardVenue, "name" | "address" | "lat" | "lng">): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where(v))}`;
}

export interface RideLink {
  key: "uber" | "bolt" | "little";
  label: string;
  url: string;
  /** True when the link fills in the drop-off; false when the person types or pastes the address. */
  fillsDropOff: boolean;
}

/** Ride links to the venue (going) or, with `home`, a plain open of each app (going home). */
export function rideLinks(v: Pick<CardVenue, "name" | "address" | "lat" | "lng"> | null, opts: { home?: boolean } = {}): RideLink[] {
  const canDrop = !opts.home && v !== null && v.lat !== null && v.lng !== null;
  const uber = canDrop
    ? `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${v!.lat}&dropoff[longitude]=${v!.lng}&dropoff[nickname]=${encodeURIComponent(v!.name)}`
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

/** A text message with words filled in. iOS and Android both read `?body=` on `sms:`. */
export function smsUrl(number: string | null, body: string): string {
  return `sms:${number ? number.replace(/[^0-9+]/g, "") : ""}?body=${encodeURIComponent(body)}`;
}

/** Emergency numbers in Kenya (docs/product/12 L5): 999 and 112. */
export const EMERGENCY_NUMBERS = ["999", "112"] as const;

/** "20261205T170000Z" for calendar files and Google's template link. */
export function utcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Google Calendar's "add event" page, filled in (works on any phone with a browser). */
export function googleCalendarUrl(card: NightCard, details: string): string | null {
  const t = cardTimes(card);
  if (!t) return null;
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: eventTitle(card),
    dates: `${utcStamp(t.start)}/${utcStamp(t.end)}`,
    details,
    location: [card.venue?.name, card.venue?.address].filter(Boolean).join(", "),
    ctz: card.tz || DEFAULT_TZ,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** "Dinner at Saffron Yard" or the plan's own title. */
export function eventTitle(card: Pick<NightCard, "title" | "venue">): string {
  return card.venue ? `${card.title} at ${card.venue.name}` : card.title;
}

/** The start as an ISO time in the city (for tests and the share text). */
export function startIso(card: NightCard): string | null {
  if (!card.planDate || card.startMin === null) return null;
  return isoAt(card.planDate, card.startMin, card.tz);
}
