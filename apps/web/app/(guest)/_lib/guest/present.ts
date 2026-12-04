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
 * Does this plan show only "Are you coming?" and no choices? An RSVP plan always does. A pick_time
 * plan has a fixed place and time slots the page cannot show yet, so until it can, a guest answers
 * in or out and does not see an empty "Which works for you?". A pick_both plan has places open in
 * the same round, so it keeps the place options (its time slots are still not shown). A pick_place
 * plan keeps its options.
 */
export const asksComingOnly = (c: Pick<GuestCard, "shape">): boolean => c.shape === "rsvp" || c.shape === "pick_time";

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
