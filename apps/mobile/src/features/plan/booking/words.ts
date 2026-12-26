/**
 * The one place that decides what the app says about asking a venue for a table. It follows the booking
 * switch through the booking port: the live port when the switch is on. With it off a person's build sends
 * nothing to any venue, so no line or button may say Tilly asks, sends or books, or that a request went.
 * A test-mode build's stand-in plays Tilly and marks the screens "Test mode", so it keeps her words.
 */
import type { LocalBookings } from "../data/booking";
import { useBookings } from "../data/bookingPort";
import { blockWords, type Block } from "./logic";

export function useTillyAsks(): boolean {
  const port = useBookings();
  return port.live || !!(port as Partial<LocalBookings>).testMode;
}

const noNumberLine = (venue: string): string => `We don't have a number for ${venue}. Walk in, or ask them another way.`;

export function bookingWordsFor(tillyAsks: boolean) {
  return {
    /** A booking with no plan yet. */
    soloNote: (venue: string): string => tillyAsks
      ? `Tilly asks ${venue} for you once your crew has decided. Start a plan with friends and she'll take it from there.`
      : `Call or message ${venue} yourself.`,
    withFriends: tillyAsks
      ? "Start a plan: your crew votes, and Tilly asks the venue for the table when it's decided."
      : "Start a plan: your crew votes, then you call or message the place yourselves.",
    organiserBooks: tillyAsks
      ? "The organiser books the table. You'll see it here as soon as it's sent."
      : "The organiser calls or messages the place. Once they save the answer, you'll see it here.",
    /** The booking step while the plan is still voting. */
    notYet: tillyAsks
      ? "There's nothing to book yet. The plan books once the Huddle has a winner."
      : "There's nothing to book yet. Once your crew has decided, the organiser calls or messages the place.",
    howHeading: tillyAsks ? "How the ask is sent" : "How to ask them",
    /** Under "how", for a decided plan: why Tilly can't ask, or with the switch off who does. */
    planRefusal: (block: Block | null, venue: string): string | null => (tillyAsks && block ? blockWords(block, venue) : null),
    planNote: (venue: string): string | null => (tillyAsks ? null : `Your plan is decided. Call or message ${venue} yourself, then tap how it went.`),
    /** The result's line over "Book it myself", for the person's own booking: only what the place's record holds. */
    bookLine: (people: number, venue: string, place: { whatsapp?: string | null; phone?: string | null; website?: string | null } | null): string => {
      const ask = `Book a table for ${people} at ${venue}.`;
      if (!place) return ask;
      if (place.whatsapp && place.phone) return `${ask} I've written the message and the call script for you.`;
      if (place.whatsapp) return `${ask} I've written the message for you.`;
      if (place.phone) return `${ask} I've written the call script for you.`;
      return place.website ? `${ask} We don't have a number for them, so try their website.` : noNumberLine(venue);
    },
    /** With the switch off, in place of any route for a place with no number. Null: today's words stand. */
    noNumber: (venue: string): string | null => (tillyAsks ? null : noNumberLine(venue)),
    /** The panel of a place with no way to book. A plan with friends is not told to plan with friends. */
    noChannel: (inPlan: boolean): string | null => (inPlan && !tillyAsks
      ? null
      : tillyAsks
        ? "We don't have a way to book this place yet. Try calling on the day, or plan with friends and pick another spot."
        : "We don't have a way to book this place yet. You can plan with friends and pick another spot."),
    /** After the person's own call or message. Outside a plan there is no crew to tell. */
    afterOwn: (inPlan: boolean): string | null => (inPlan || tillyAsks ? "When they answer, tap how it went so your crew knows." : null),
    /** A table Tilly booked earlier can't be cancelled from a phone with the switch off. */
    cancelTheirs: (venue: string): string | null => (tillyAsks ? null : `Call ${venue} to cancel it.`),
    /** The line over the written message, for a venue marked for WhatsApp. */
    fromYourWhatsApp: (venue: string): string => tillyAsks
      ? `${venue} hasn't joined Plansy yet, so I can't message them. Send this from your WhatsApp. It's written for you:`
      : "Send this from your WhatsApp. It's written for you:",
    /** A booking the organiser made themselves and then took back. */
    ownCancelled: tillyAsks ? "The request was cancelled." : "The booking was cancelled.",
    /** The night's card, for a table the organiser asked for themselves and that is not booked. */
    ownWaiting: (state: string): string => tillyAsks
      ? "Booking request sent. Waiting for the venue."
      : state === "needs_ok" ? "Not booked yet. It waits for the organiser's OK." : "Not booked yet. The venue hasn't said yes.",
    alertFoot: tillyAsks ? "Alerts only. We never book without your tap." : "Alerts only. We don't book for you.",
    searchBookable: tillyAsks ? "Can book in the app" : "Takes bookings",
    limitBody: `Tilly answers again from midnight. Your plans keep working: ${tillyAsks ? "voting, deciding, inviting and Book by tap" : "voting, deciding and inviting"} don't use asks.`,
  };
}

export function useBookingWords() {
  return bookingWordsFor(useTillyAsks());
}
