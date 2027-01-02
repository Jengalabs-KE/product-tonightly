/**
 * How a place takes bookings, and what may be offered because of it (F4). The one rule: "Book" and the booking
 * form are only for a place whose record says it takes bookings. Every screen that could offer one asks here:
 * the place page, the booking sheet (whoever opens it), the result, the booking page and the night.
 */
import type { Place } from "../logic/types";

/**
 * - `direct`: by WhatsApp or by phone. The form writes the message or the call.
 * - `own_site`: on their own site. We give the way there; no form of ours.
 * - `walk_in`: takes no bookings. `tickets`: entry is by ticket, so there is no table to ask for.
 * - `unknown`: nobody has told us, or it is a word this build does not know.
 */
export type BookingWay = "direct" | "own_site" | "walk_in" | "tickets" | "unknown";

export function bookingWay(method: string | null | undefined): BookingWay {
  switch (method) {
    case "whatsapp":
    case "call": return "direct";
    case "partner":
    case "website": return "own_site";
    case "walk_in": return "walk_in";
    case "tickets": return "tickets";
    default: return "unknown";
  }
}

type Facts = Pick<Place, "status" | "bookingMethod" | "bookingNote">;

/** May this place's page or card offer "Book"? Only when it is trading, takes bookings, and is not held back in the friends' test. */
export function offersBook(place: Facts): boolean {
  const way = bookingWay(place.bookingMethod);
  return (place.status === "open" || place.status === "unverified") && !place.bookingNote && (way === "direct" || way === "own_site");
}

/** What a friend reads where only the organiser can act. */
export const ORGANISER_BOOKS = "The organiser books it. You'll see it here.";

/** What a friend reads in place of the form: the place's own sentence first, then who books when somebody can. */
export function friendLines(place: Pick<Place, "bookingMethod"> | null | undefined, venue: string, organiserBooks: string): string[] {
  const own = noFormLine(place, venue);
  if (!own) return [organiserBooks];
  const way = bookingWay(place?.bookingMethod);
  return way === "own_site" || way === "unknown" ? [own, ORGANISER_BOOKS] : [own];
}

export const WALK_IN_LINE = "Walk-ins only: just turn up.";

/** The one line that says how this place takes bookings. */
export function wayLine(method: string | null | undefined): string {
  if (method === "whatsapp") return "Books by WhatsApp";
  if (method === "call") return "Books by phone";
  switch (bookingWay(method)) {
    case "own_site": return "Books on their own site";
    case "walk_in": return WALK_IN_LINE;
    case "tickets": return "Entry by ticket";
    default: return "We don't know yet how this place takes bookings.";
  }
}

/** In place of a form, for a place that has none: what is so, with the place named when that helps. Null: the form stands. */
export function noFormLine(place: Pick<Place, "bookingMethod"> | null | undefined, venue: string): string | null {
  if (!place) return null;
  switch (bookingWay(place.bookingMethod)) {
    case "direct": return null;
    case "own_site": return `${venue} takes bookings on their own site.`;
    case "walk_in": return WALK_IN_LINE;
    case "tickets": return `Entry to ${venue} is by ticket, so there's no table to ask for.`;
    default: return `We don't know yet how ${venue} takes bookings.`;
  }
}
