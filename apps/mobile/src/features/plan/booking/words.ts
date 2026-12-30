/**
 * The one place that decides what the app says about asking a venue for a table. It follows the booking
 * switch through the booking port: the live port when the switch is on. With it off a person's build sends
 * nothing to any venue, so no line or button may say Tilly asks, sends or books, or that a request went.
 * A test-mode build's stand-in plays Tilly and marks the screens "Test mode", so it keeps her words.
 */
import { planMovedOn, type Booking, type LocalBookings } from "../data/booking";
import { useBookings } from "../data/bookingPort";
import { blockWords, type Block } from "./logic";

export function useTillyAsks(): boolean {
  const port = useBookings();
  return port.live || !!(port as Partial<LocalBookings>).testMode;
}

const noNumberLine = (venue: string): string => `We don't have a number for ${venue}. Walk in, or ask them another way.`;

type On = NonNullable<Booking["on"]>;

export const money = (d: { amountMinor: number | null; currency: string }): string =>
  d.amountMinor === null ? "a deposit" : `a deposit of ${d.currency} ${Math.round(d.amountMinor / 100).toLocaleString("en-US")}`;

/** Where Tilly's open request is: did it go out, did they see it, and what it waits for now. */
export function waitWords(b: Booking, venue: string, organiser: boolean): { out: "no" | "sending" | "yes" | "unknown"; seen: boolean; label: string; detail?: string } {
  const moved = planMovedOn(b);
  // Tilly asks the organiser only; a friend reads who that is.
  const asked = organiser ? "you" : "the organiser";
  const on: On | "none" = b.on ?? (b.state === "sending" ? "sending" : "none");
  const h = b.handoff;
  // With the desk, a request that failed on WhatsApp may never have reached them: say only that the desk has it.
  if (h?.withDesk || on === "human_review") {
    if (moved) return { out: "yes", seen: true, label: "Nothing is booked", detail: "See the note above." };
    const failed = on === "send_failed" || on === "approved" || on === "sending" || on === "handed_off";
    return { out: failed ? "unknown" : "yes", seen: true, label: "Our desk has it", detail: "A person is following this up with the venue." };
  }
  // Somebody asks the venue without us: we sent nothing and know nothing of their answer.
  if (on === "handed_off") return { out: "unknown", seen: true, label: "It isn't booked yet", detail: organiser ? "Plansy doesn't know if they said yes." : "The organiser hasn't said if they said yes." };
  const seen = !!b.seenAt || ["read", "waiting", "clarifying", "needs_info", "deposit_info", "counter_offered", "held"].includes(on);
  // The plan moved on: the server's note says what is left to do.
  if (moved) return { out: on === "approved" ? "no" : on === "sending" ? "sending" : "yes", seen, label: "Nothing is booked", detail: "See the note above." };
  switch (on) {
    case "approved": return { out: "no", seen: false, label: "Waiting for their reply" };
    case "sending": return { out: "sending", seen: false, label: "Waiting for their reply" };
    case "followed_up": return { out: "yes", seen, label: "Waiting for their reply", detail: `I sent one reminder. If they don't reply, I'll ask ${asked} before doing anything else.` };
    case "clarifying": return { out: "yes", seen, label: "Checking their answer", detail: "It wasn't clear, so I asked them to confirm." };
    case "needs_info": return { out: "yes", seen, label: organiser ? "They asked something only you can answer" : "They asked the organiser something", detail: !organiser ? undefined : b.canCancel === false ? "Call them." : "Call them, or cancel the request." };
    case "deposit_info": return { out: "yes", seen, label: `They asked for ${b.deposit ? money(b.deposit) : "a deposit"}`, detail: organiser ? "Plansy never takes the money. Pay them yourself, and only if you want the table." : undefined };
    case "counter_offered": return b.tookCounter
      ? { out: "yes", seen, label: "Their other time was taken", detail: `Waiting for ${venue} to get the yes. It isn't booked yet.` }
      : { out: "yes", seen, label: "They offered another time", detail: "It isn't booked yet." };
    case "held": return { out: "yes", seen, label: "They're holding the table", detail: "It isn't booked yet." };
    default: return { out: "yes", seen, label: "Waiting for their reply", detail: `Usually ${b.replyMinutes} min. If they don't reply, I send one reminder, then ask ${asked}.` };
  }
}

/** No button on this phone can take Tilly's request back. Only a venue that has it can be asked to drop it. */
export function cantCancelWords(b: Booking, venue: string): string {
  const { out } = waitWords(b, venue, true);
  const cant = "This one can't be cancelled from your phone.";
  return b.state === "no_reply" || out === "yes" ? `${cant} Call ${venue} to cancel it.` : out === "no" ? `${cant} ${venue} hasn't got it yet.` : cant;
}

/** The night's card, for a request of Tilly's that is still open: only what the server's own state says. */
export function nightWords(b: { state: Booking["state"]; on?: Booking["on"]; desk?: boolean; moved?: boolean; tookCounter?: boolean }, organiser: boolean): string {
  if (b.desk) return "Our desk has the booking request. It isn't booked yet.";
  if (b.moved) return "Nothing is booked. An earlier request is still open.";
  if (b.state === "needs_ok") return "Not booked yet. It waits for the organiser's OK.";
  switch (b.on) {
    case "approved": return "The booking request hasn't gone out yet. Nothing is booked.";
    case "sending": return "Sending the booking request. Nothing is booked yet.";
    case "sent": case "delivered": case "read": case "waiting": case "followed_up": return "Booking request sent. Waiting for the venue.";
    case "clarifying": return "The venue's answer wasn't clear, so we asked again. It isn't booked yet.";
    case "needs_info": return `The venue asked ${organiser ? "something only you can answer" : "the organiser something"}. It isn't booked yet.`;
    case "deposit_info": return "The venue asked for a deposit. It isn't booked yet.";
    case "counter_offered": return b.tookCounter ? "Their other time was taken. Waiting for the venue to get the yes. It isn't booked yet." : "The venue offered another time. It isn't booked yet.";
    case "human_review": return "Our desk is checking the venue's answer. It isn't booked yet.";
    case "held": return "The venue is holding the table. It isn't booked yet.";
    case "no_reply": return "The venue gave no yes in time. There's no table yet.";
    case undefined: break;
    default: return "Not booked yet.";
  }
  // No exact state: a test build's stand-in, or a card saved before it was kept.
  switch (b.state) {
    case "sent": case "read": case "followed_up": return "Booking request sent. Waiting for the venue.";
    case "counter_offered": return "The venue offered another time. It isn't booked yet.";
    default: return "Not booked yet.";
  }
}

/** Why there is no table: Tilly's request, or the organiser's own booking, has ended. */
export function endWords(b: Booking, venue: string, clock: string, ownCancelled: string, organiser: boolean): string {
  switch (b.on) {
    case "send_failed": return `${organiser ? "Your" : "The"} request didn't reach ${venue}.`;
    case "expired": return `Time ran out. There's no table at ${venue}.`;
    case "cancelled_by_venue": return `${venue} cancelled the table.`;
    case "venue_opted_out": return `${venue} takes no messages from Plansy.`;
    case "no_show": return `${venue} says nobody came.`;
    case "released": return `The table at ${venue} was let go.`;
    default:
  }
  if (b.state === "declined") return `${venue} can't take you at ${clock}.`;
  if (b.state === "no_reply") return `${venue} gave no yes in time.`;
  // A table that was booked was more than a request.
  if (b.hadTable || (!b.on && b.state === "cancelled_by_user")) return ["The booking was cancelled.", b.toldVenue].filter(Boolean).join(" ");
  if (b.route === "whatsapp") return ["The request was cancelled.", b.toldVenue].filter(Boolean).join(" ");
  // The server says there was no table. A stand-in's booking does not say, so its own words stand.
  return b.on ? "The request was cancelled." : ownCancelled;
}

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
    ownWaiting: (state: string): string => state === "needs_ok"
      ? "Not booked yet. It waits for the organiser's OK."
      : "Not booked yet. The venue hasn't said yes.",
    alertFoot: tillyAsks ? "Alerts only. We never book without your tap." : "Alerts only. We don't book for you.",
    searchBookable: tillyAsks ? "Can book in the app" : "Takes bookings",
    limitBody: `Tilly answers again from midnight. Your plans keep working: ${tillyAsks ? "voting, deciding, inviting and Book by tap" : "voting, deciding and inviting"} don't use asks.`,
  };
}

export function useBookingWords() {
  return bookingWordsFor(useTillyAsks());
}
