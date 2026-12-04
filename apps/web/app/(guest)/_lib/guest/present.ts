/** Words for the guest page: titles, lines and names, in the plan's city time (Nairobi). */
import { formatDeadline, formatPlanDate, formatTime, DEFAULT_TIME_ZONE } from "../format";
import { isDecidedStatus, isOpenStatus, type GuestCard, type GuestOption } from "./contract";

/**
 * May the page offer "I'm coming", "I can't make it", a first tap that joins, or the name field?
 * The API's rule: while the plan is open, and after the lock (locked, booking, booked), where only
 * the vote is closed. A happened, cancelled or expired plan takes nothing. The card does not say
 * whether a plan is a group-loop plan, so the API's refusal of a late join on any other kind is
 * shown as its error after the tap.
 */
export const takesAnswers = (c: Pick<GuestCard, "status">): boolean =>
  isOpenStatus(c.status) || (isDecidedStatus(c.status) && c.status !== "happened");

/**
 * Does this plan show only "Are you coming?" and no choices? An RSVP plan always does, and so does a
 * pick_time plan (place fixed, only the time is open and the page cannot show time slots yet). A
 * pick_both plan keeps the place options: its places are open in the same round as the slots and
 * the API takes place votes on it. Its time slots are the open feature the page cannot show yet.
 */
export const asksComingOnly = (c: Pick<GuestCard, "shape">): boolean => c.shape === "rsvp" || c.shape === "pick_time";

/** The heading and lead of the "its on" view, and whether it shows the closes line. */
export function itsOnWords(c: Pick<GuestCard, "shape" | "status" | "organiser" | "cutoff">): {
  heading: string;
  lead: string;
  showCloses: boolean;
} {
  if (c.status === "happened") return { heading: "It happened.", lead: "This plan has already taken place.", showCloses: false };
  if (isDecidedStatus(c.status)) return { heading: "It's on.", lead: `${c.organiser ?? "The organiser"} locked the plan.`, showCloses: false };
  if (c.shape === "pick_time") {
    return { heading: "You're invited.", lead: `Say if you're coming. ${c.organiser ?? "The organiser"} will pick the time.`, showCloses: !!c.cutoff };
  }
  return { heading: "You're invited.", lead: `${c.organiser ?? "A friend"} has it sorted.`, showCloses: false };
}

/**
 * Numbers every card request (polls, the refresh after a refusal, the guest's own changes). An
 * answer is applied only if no later request has been applied, so an older answer never replaces a newer one.
 */
export function createRequestOrder(): { start: () => number; accept: (n: number) => boolean } {
  let issued = 0;
  let applied = 0;
  return {
    start: () => ++issued,
    accept: (n) => {
      if (n <= applied) return false;
      applied = n;
      return true;
    },
  };
}

/** The line on a plan that takes no more answers: the guest's own answer, kept, with no buttons. */
export function answerLine(c: Pick<GuestCard, "you" | "organiser">): string {
  const who = c.organiser ?? "the organiser";
  if (c.you?.state === "in") return "You said you were coming. Answers are closed.";
  if (c.you?.state === "out") return `You told ${who} you couldn't make it. Answers are closed.`;
  return "Answers are closed.";
}

const weekdayLong = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", { timeZone: DEFAULT_TIME_ZONE, weekday: "long" }).format(new Date(iso));

/** "Dinner, Friday 8pm" (the prototype's title). Without a start time: the occasion, or "A plan". */
export function heroTitle(c: Pick<GuestCard, "title" | "window" | "date" | "organiser">): string {
  const what = c.title?.trim() || null;
  if (c.window) {
    const when = `${weekdayLong(c.window.start)} ${formatTime(c.window.start)}`;
    return what ? `${what}, ${when}` : when;
  }
  if (c.date) return what ? `${what}, ${formatPlanDate(c.date)}` : formatPlanDate(c.date);
  return what ?? "A plan";
}

/** "Westlands · 4 in so far". */
export function heroMeta(c: Pick<GuestCard, "area" | "inCount">): string {
  const n = c.inCount;
  return [c.area, n === 0 ? "Be the first in" : `${n} in so far`].filter(Boolean).join(" · ");
}

/** "Picks close 6pm" (or "tomorrow 6pm"). Null when there is no cutoff. */
export function closesLine(c: Pick<GuestCard, "cutoff">, now: number = Date.now()): string | null {
  return c.cutoff ? `Picks close ${formatDeadline(c.cutoff, now)}` : null;
}

export const optionLetter = (i: number): string => String.fromCharCode(65 + (i % 26));

/** The option with the most In (ties: the first), for the hero photo. Photos only. */
export function leadingPhoto(options: readonly GuestOption[]): string | null {
  let best: GuestOption | null = null;
  for (const o of options) {
    if (!o.photoUrl) continue;
    if (!best || (o.counts?.in ?? 0) > (best.counts?.in ?? 0)) best = o;
  }
  return best?.photoUrl ?? null;
}

/** "Wanjiru, Kamau and 2 more" for the who's-coming line. */
export function namesLine(names: readonly string[], max = 3): string {
  if (names.length === 0) return "";
  if (names.length <= max) return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const rest = names.length - max;
  return `${names.slice(0, max).join(", ")} and ${rest} more`;
}

export const guestPlus = (n: number): string => (n <= 0 ? "" : n === 1 ? "+1 guest" : `+${n} guests`);
