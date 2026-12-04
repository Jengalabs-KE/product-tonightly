/**
 * Every line the group-loop screens say, in one file (plan/12 section 5.3: "All user-facing lines sit
 * in one shared copy file"). Plain English, user and outcome first.
 *
 * Privacy rule (plan/12 1.5, 1.8, 1.10): no line names a person behind a Pass, a Can't, a budget cap
 * or a re-pick ask. The functions for those lines take counts only, so a name cannot get in. The
 * `names` test renders every line with named members and checks none of them shows up.
 */
import { APP_NAME } from "./invite";

export const SIMPLE_STEPS = ["What and when", "Options", "Share", "Book"] as const;

export const COPY = {
  simpleTitle: "New plan",
  moreOptions: "More options",
  moreOptionsHint: "Let everyone vote In, Maybe or Pass, add places, or pick a time.",
  useThese: "Use these 3",
  letTillyPick: "Let Tilly pick",
  tillyPickLine: "Plansy's pick, confirmed by you.",
  justPick: "Just pick",
  shareTitle: "Share the plan",
  shareHint: "One message. Friends tap the place that works for them.",
  bookIt: "Book it",
  tillyCaption: "Let Tilly pick chooses one of the places you kept. You see it and confirm it before the plan is made.",
  tillyConfirmTitle: "Tilly's pick",
  tillyConfirmHint: "Friends will be asked to say if they're in. Nothing is made until you confirm.",
  tillyConfirm: (place: string) => `Confirm ${place}`,
  tillyBack: "Go back",
  shareTitleRsvp: "Share the plan",
  shareHintRsvp: "One message. Friends say if they're in.",
  noOptionsYet: "Looking for places near you…",
  /** The Friend's one step: each option is a button. */
  imIn: (place: string) => `I'm in, ${place} works`,
  noneWork: "None of these work for me",
  noneWorkSent: "Sent to the organiser, privately.",
  cantMakeIt: "Can't make it",
  yourPickIn: "Your pick is in.",
  silentCounted: "Friends who don't answer are counted in by the organiser.",
  /** Row 27: the list is full (plan/12 1.5): the place replaces the lowest concierge pick, else the person's own oldest. */
  listFull: "The list is full, so your place replaced an older one. Your earlier votes stay.",
} as const;

/** "3:20pm" in Nairobi time. */
export function clockAt(ms: number, tz = "Africa/Nairobi"): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(ms)).replace(" ", "").toLowerCase().replace(":00", "");
}

export function dayAt(ms: number, tz = "Africa/Nairobi"): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(new Date(ms)).replace(",", "");
}

const list = (xs: string[]): string => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** "Who's waiting on whom" (5.3). Names only for people who have not answered yet: silence is not a Pass. */
export function waitingLine(i: {
  status: "open" | "locked" | "booking" | "booked" | "over";
  iOrganise: boolean;
  iAnswered: boolean;
  silentNames: string[];
  organiser: string | null;
  venue: string | null;
}): string {
  if (i.status === "over") return "Nothing left to do.";
  if (i.status === "open") {
    if (i.iOrganise) {
      if (i.silentNames.length === 0) return "Everyone has answered.";
      const shown = i.silentNames.slice(0, 2);
      const more = i.silentNames.length - shown.length;
      return `Waiting on ${list(more > 0 ? [...shown, `${more} more`] : shown)}.`;
    }
    return i.iAnswered ? "Waiting on the others. The organiser decides at the cutoff." : "Everyone is waiting on your pick.";
  }
  if (i.status === "locked") return i.iOrganise ? "Everyone is waiting on you to book." : `Waiting on ${i.organiser ?? "the organiser"} to book.`;
  if (i.status === "booking") return `Waiting on ${i.venue ?? "the venue"} to reply.`;
  return "Nothing left to do. See you there.";
}

/** "Your say counted" after a vote or a pick (5.3). Never names anyone. */
export function yourSayLine(i: { place: string | null; picks: number; people: number; leading: string | null; simple: boolean }): string {
  const head = i.simple ? "Your pick is in." : "Your vote is in.";
  if (!i.place) return `${head} It counts the same as everyone's.`;
  if (i.leading === null) return `${head} It counts the same as everyone's.`;
  return `${head} ${i.leading} leads with ${i.picks} of ${i.people}.`;
}

/** "What happens if no one votes", up front (5.3), from the cutoff and the leader. */
export function noVoteLine(i: { leader: string | null; cutoff: string; organiser: string | null; simple: boolean }): string {
  if (!i.leader) return `If nobody answers by ${i.cutoff}, ${APP_NAME} picks the best fit and ${i.organiser ?? "the organiser"} confirms it.`;
  return i.simple
    ? `If nobody picks by ${i.cutoff}, ${i.leader} stands and ${i.organiser ?? "the organiser"} confirms it.`
    : `If nobody votes by ${i.cutoff}, the leading place, ${i.leader}, wins and ${i.organiser ?? "the organiser"} confirms it.`;
}

/** "Booked for 6: 4 joined here, 2 added by Wanjiru" (5.3). */
export function headCountLine(i: { total: number; joined: number; organiser: string | null; booked: boolean }): string {
  const added = Math.max(0, i.total - i.joined);
  const lead = i.booked ? `Booked for ${i.total}` : `Counting ${i.total}`;
  if (added === 0) return `${lead}: all ${i.total === 1 ? "1 joined" : `${i.total} joined`} here.`;
  return `${lead}: ${i.joined} joined here, ${added} added by ${i.organiser ?? "the organiser"}.`;
}

/** "What changed" (5.3): the latest change on the card. */
export function changeLine(c: { kind: "status" | "winner" | "time" | "place_added" | "head_count" | "mode"; to?: string | null; from?: string | null }): string {
  switch (c.kind) {
    case "status":
      return `The plan is now ${c.to ?? "updated"}.`;
    case "winner":
      return `Now leading: ${c.to ?? "a new place"}.`;
    case "time":
      return `The time changed to ${c.to ?? "a new time"}.`;
    case "place_added":
      return `A new place was added: ${c.to ?? "a place"}. Votes so far stay.`;
    case "head_count":
      return `The head count is now ${c.to ?? "new"}.`;
    case "mode":
      return "The organiser opened the vote: In, Maybe or Pass on each place.";
  }
}

/** Pass, Can't, budget and re-pick lines: counts only (privacy rule above). */
export const PRIVATE_COUNT_LINES = {
  passCount: (n: number) => (n === 1 ? "1 person passed." : `${n} people passed.`),
  cantCount: (n: number) => (n === 1 ? "1 person can't do this one." : `${n} people can't do this one.`),
  guestCant: "A guest can't do this one. Keep it or remove it?",
  repickCount: (n: number) => (n === 1 ? "1 person would like another place." : `${n} people would like another place.`),
  limitHidesPlaces: (n: number) => (n === 1 ? "One limit is hiding 1 place." : `One limit is hiding ${n} places.`),
  limitsPrivate: "Your limits are private. The group only sees that some places were hidden to fit everyone.",
  laterCount: (n: number) => (n === 1 ? "1 person would like a later time." : `${n} people would like a later time.`),
} as const;

/** The "Just pick" question when it goes against the vote (1.9): asked first, vote shown after. */
export function justPickAsk(i: { leader: string; leaderIn: number; pick: string }): string {
  return `The group is leaning to ${i.leader} (${i.leaderIn} In). Pick ${i.pick} anyway?`;
}

/** Re-pick asks and the "Ask for another place" sheet (1.8). */
export const REPICK = {
  ask: "Ask for another place",
  reasons: ["Too far", "Too pricey", "Not my kind of place", "Something else"] as const,
  withTable: (venue: string) => `This means cancelling a confirmed table at ${venue}.`,
  sent: "Sent to the organiser, privately.",
} as const;

// Booking status in plain words (5.3: "Held until 3:20pm", "Table lost") ---------------------------

export interface BookingWords {
  title: string;
  line: string;
  tone: "success" | "warning" | "dusk" | "plain";
}

/** What a booking state says. The states are the booking log's (plan/12 2.1, 2.3); nothing here is a promise. */
export function bookingWords(i: {
  state: string;
  venue: string;
  confirmBy?: number | null;
  slot?: number | null;
  holdLimit?: string | null;
  label?: string | null;
}): BookingWords {
  const at = i.slot ? ` at ${clockAt(i.slot)}` : "";
  switch (i.state) {
    case "held":
      return { title: i.confirmBy ? `Held until ${clockAt(i.confirmBy)}` : "Held", line: `${i.venue} is holding a table${at}. It is not booked yet. You haven't been charged.`, tone: "dusk" };
    case "confirmed":
      return { title: "Confirmed", line: `${i.label === "Confirmed by you" ? "Confirmed by you" : `${i.venue} said yes`}${at}. You haven't been charged.`, tone: "success" };
    case "completed":
      return { title: "Done", line: `The table at ${i.venue} is done.`, tone: "plain" };
    case "handed_off":
      return { title: "Not confirmed yet", line: `You asked ${i.venue} yourself. Tap when they answer.`, tone: "warning" };
    case "draft":
    case "approved":
      return { title: "Waiting for your OK", line: `Nothing is sent to ${i.venue} until you say so.`, tone: "warning" };
    case "sending":
    case "sent":
    case "delivered":
    case "read":
    case "waiting":
    case "followed_up":
    case "clarifying":
    case "needs_info":
    case "human_review":
      return { title: "Waiting for the venue", line: `We asked ${i.venue}${at}. We'll tell you as soon as they answer.`, tone: "dusk" };
    case "counter_offered":
      return { title: "Another time offered", line: `${i.venue} offered another time. Accept it or pick another place.`, tone: "warning" };
    case "deposit_info":
      return { title: "The venue asked for money", line: "Pay the venue directly if you choose to. Card details never go through Plansy.", tone: "warning" };
    case "declined":
      return { title: "They said no", line: `${i.venue} can't take you. Pick the next place.`, tone: "warning" };
    case "no_reply":
    case "expired":
      return { title: "No answer", line: `${i.venue} hasn't answered. Message or call them yourself, or pick the next place.`, tone: "warning" };
    case "send_failed":
      return { title: "We can't reach them", line: `We can't reach ${i.venue} from here. Message or call them yourself. We'll check the number.`, tone: "warning" };
    case "cancelled_by_venue":
      return { title: "Table lost", line: `${i.venue} cancelled the table. Pick the next place, call them, or try walk-in places.`, tone: "warning" };
    case "cancelled_by_user":
    case "withdrawn":
      return { title: "Cancelled", line: `The table at ${i.venue} is cancelled.`, tone: "plain" };
    case "released":
      return { title: "Table released", line: `We let ${i.venue} know we no longer need the table.`, tone: "plain" };
    case "no_show":
      return { title: "Marked as no-show", line: `${i.venue} says the group didn't come. Tell the desk if that's wrong.`, tone: "warning" };
    case "venue_opted_out":
      return { title: "We can't message them", line: `${i.venue} asked not to be messaged. Call them yourself.`, tone: "warning" };
    default:
      return { title: "Booking", line: `A booking at ${i.venue} is in progress.`, tone: "dusk" };
  }
}

// The hold sheet (31a): K7 and the later messages, word for word ---------------------------------------

/**
 * A stand-in reference in the server's shape (TNL- and four characters, as `Booking.code`), used only while
 * the desk runs in test mode on this phone. Once the live port lands, the code comes from the booking.
 */
export function holdRef(planId: string): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let h = 2166136261;
  for (const ch of planId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  let s = "";
  for (let n = 0; n < 4; n++) {
    s += a[h % a.length];
    h = Math.imul(h, 1103515245) + 12345 >>> 0;
  }
  return `TNL-${s}`;
}

export interface HoldFacts {
  venue: string;
  /** The table time, ms. */
  slot: number;
  headCount: number;
  /** K7, ms. */
  confirmBy: number;
  /** The organiser's first name, for the venue. */
  name: string;
  ref: string;
  /** What "may we confirm by X instead?" would say: K7 plus 30 minutes. */
  laterBy: number;
}

/** The four messages the sheet shows, fixed templates with only name, time, count and ref filled in (2.4). */
export function holdMessages(f: HoldFacts) {
  const when = `${dayAt(f.slot)} at ${clockAt(f.slot)}`;
  return {
    hold: `Hello, this is ${APP_NAME}'s booking assistant (an AI), booking for our customer ${f.name}. Could you hold a table for ${f.headCount} on ${when}? We will confirm by ${clockAt(f.confirmBy)}. Ref ${f.ref}. Reply YES, NO or another time.`,
    // Worded as plan/12 2.2: the venue hears "confirming", and "we no longer need the table held".
    confirm: `Confirming ${f.name}'s table for ${f.headCount} on ${when}, ref ${f.ref}. Thank you.`,
    release: `We no longer need the table held for ${f.name} on ${when}, ref ${f.ref}. Thank you for holding it.`,
    extend: `Hello from ${APP_NAME}'s booking assistant (an AI). May we confirm by ${clockAt(f.laterBy)} instead of ${clockAt(f.confirmBy)}? Ref ${f.ref}. Reply YES or NO.`,
    cancel: `Hello again from ${APP_NAME}'s booking assistant (an AI). We need to cancel the table for ${f.headCount} on ${when} for ${f.name}. Ref ${f.ref}. Sorry for the change, and thank you.`,
  };
}

export const HOLD_SHEET = {
  title: "Ask them to hold a table",
  button: "Ask them to hold a table",
  tap: "Ask them to hold it",
  notNow: "Not now",
  nothingSent: "Nothing is sent without you. Your tap sends the first message, and lets us send the confirm and the release below, only inside these limits: this place, this time, and a head count within 1.",
  confirmBy: (t: string) => `Confirm by ${t}`,
  later: "Drafts of the messages that may follow. The reference and times are filled in when the desk sends them:",
  labels: { hold: "Sent now", confirm: "Sent if the plan locks on this place", release: "Sent if the plan goes elsewhere, is cancelled or moved, or time runs out", extend: "Sent only if you ask for more time", cancel: "Sent if fewer than 2 are in at 2 hours before and nobody answers" },
  stop: "Stop holding",
  why: {
    outsideHours: "The booking desk is closed for this table time, so we can't ask a venue to hold it. Message or call them yourself.",
    tooLate: "It's too late in the day to ask for a hold. Message or call the venue yourself.",
  },
} as const;

// After the night ---------------------------------------------------------------------------------------

export const NIGHT = {
  didYouGo: "Did you go?",
  didYouGoLine: (venue: string) => `Did the plan at ${venue} happen? Every night out counts.`,
  yesWeWent: "Yes, we went",
  noWeDidnt: "No, we didn't",
  didntGoThanks: "Thanks. That never counts against you.",
  wentThanks: "Counted. Thanks.",
  takeNudge: (venue: string) => `How was ${venue}? Leave a Take for your friends.`,
  takeButton: "Leave a Take",
  sameAgain: "Same again",
  sameAgainLine: "Plan the same night again, next week. Fresh picks, same crew.",
} as const;
