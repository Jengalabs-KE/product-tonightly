/** Words for states and kinds on the venue page, with the badge tone each uses. */
import type { BadgeTone, IconName } from "@tonightly/ui-web";
import type { BookingMethod, BookingState, OptInState, RequestKind, VenueBooking, VenueRequest } from "./types";

export function bookingStatus(s: BookingState): { text: string; tone: BadgeTone } {
  switch (s) {
    case "confirmed":
      return { text: "Confirmed", tone: "success" };
    case "completed":
      return { text: "Came", tone: "success" };
    case "counter_offered":
      return { text: "Other time offered", tone: "warning" };
    case "deposit_info":
      return { text: "Deposit asked", tone: "warning" };
    case "declined":
      return { text: "Declined", tone: "error" };
    case "no_show":
      return { text: "No-show", tone: "error" };
    case "no_reply":
    case "expired":
      return { text: "No reply in time", tone: "promo" };
    case "send_failed":
      return { text: "Not delivered", tone: "promo" };
    case "withdrawn":
    case "cancelled_by_user":
      return { text: "Cancelled by guest", tone: "promo" };
    case "cancelled_by_venue":
      return { text: "Cancelled by you", tone: "promo" };
    case "venue_opted_out":
      return { text: "Requests off", tone: "promo" };
    case "human_review":
      return { text: "With our team", tone: "dusk" };
    case "clarifying":
    case "needs_info":
      return { text: "Question asked", tone: "warning" };
    default:
      return { text: "New request", tone: "new" };
  }
}

/** Waiting on the venue: the rows a host should look at first. */
export const bookingNeedsYou = (b: VenueBooking) => ["sending", "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info"].includes(b.state);

export const ROUTE_LABEL: Record<VenueBooking["route"], string> = {
  whatsapp: "WhatsApp",
  self_whatsapp: "Guest's WhatsApp",
  call_self: "Guest called",
  walk_in: "Walk-in",
  tickets: "Tickets",
  human: "Our team",
  partner: "Booking partner",
};

export const BOOKING_METHOD_LABEL: Record<BookingMethod, { label: string; hint: string; icon: IconName }> = {
  whatsapp: { label: "WhatsApp request", hint: "Tilly sends requests to your WhatsApp; you reply yes, no or another time.", icon: "whatsapp-logo" },
  call: { label: "Call us", hint: "Guests see your number and call.", icon: "device-mobile" },
  walk_in: { label: "Walk-in only", hint: "No bookings. Guests just come.", icon: "users" },
  partner: { label: "Booking partner", hint: "You take bookings through another system.", icon: "link" },
  tickets: { label: "Tickets", hint: "Guests buy tickets for events.", icon: "ticket" },
};

export const OPTIN_LABEL: Record<OptInState, { text: string; tone: BadgeTone }> = {
  on: { text: "On", tone: "success" },
  pending: { text: "Waiting for your message", tone: "warning" },
  off: { text: "Off", tone: "promo" },
  paused: { text: "Paused by our team", tone: "warning" },
  stopped: { text: "Stopped (you sent STOP)", tone: "promo" },
};

export const REQUEST_KINDS: Array<{ kind: RequestKind; label: string; hint: string }> = [
  { kind: "correct_details", label: "Something you can't edit is wrong", hint: "The name, the pin on the map, the category or the address." },
  { kind: "correct_menu", label: "A dish's allergen info we read is wrong", hint: "We read \"may contain\" from your menu wrongly. Tell us which dish; only our team can change it." },
  { kind: "end_claim", label: "Stop managing this venue", hint: "You leave the venue's team. The listing stays, with facts from other sources." },
  { kind: "remove_event", label: "Remove an event", hint: "An event listed at your venue that isn't happening, or isn't yours." },
  { kind: "remove_photo", label: "Remove a photo", hint: "A photo that isn't your venue, or that you don't want shown." },
  { kind: "not_this_venue", label: "This page mixes you up with another place", hint: "Two venues on one page, or someone else's details on yours." },
  { kind: "stop_reading", label: "Stop reading our website or Instagram", hint: "We stop fetching it. What you type here stays." },
  { kind: "closed_for_good", label: "We have closed for good", hint: "The page stays as a record, marked closed." },
  { kind: "remove_listing", label: "Remove the whole listing", hint: "We take it off Tonightly. Reviews by guests stay on record but are not shown." },
];
export const requestLabel = (k: RequestKind) => REQUEST_KINDS.find((r) => r.kind === k)?.label ?? k;

export function requestStatus(r: VenueRequest): { text: string; tone: BadgeTone } {
  switch (r.state) {
    case "received":
      return { text: "Received", tone: "warning" };
    case "hidden":
      return { text: "Hidden while we check", tone: "dusk" };
    case "removed":
      return { text: "Removed", tone: "success" };
    case "corrected":
      return { text: "Corrected", tone: "success" };
    case "rejected":
      return { text: "Not changed", tone: "promo" };
    case "escalated":
      return { text: "With our legal lead", tone: "dusk" };
  }
}

export const PRICE_BANDS = [
  { band: 1, label: "KSh", hint: "Under KSh 1,000 a head" },
  { band: 2, label: "KSh KSh", hint: "KSh 1,000 – 2,500" },
  { band: 3, label: "KSh KSh KSh", hint: "KSh 2,500 – 5,000" },
  { band: 4, label: "KSh KSh KSh KSh", hint: "Over KSh 5,000" },
];
