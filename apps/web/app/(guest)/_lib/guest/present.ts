/** Words for the guest page: titles, lines and names, in the plan's city time (Nairobi). */
import { deadlineAt, formatPlanDate, formatTime, DEFAULT_TIME_ZONE } from "../format";
import { isDecidedStatus, isOpenStatus, type GuestCard, type GuestOption } from "./contract";
import { ALL_GONE_LINE } from "@tonightly/contracts";
import { nightStage } from "../../../../src/consumer/lib/night";

/** Where the night is, from what the card has. "started": somebody was there, and with no day on the card nothing says if it is over. */
export const guestStage = (c: Pick<GuestCard, "status" | "date" | "window">, now?: number) =>
  c.status === "happened" && !c.date && !c.window ? "started" : nightStage({ status: c.status, planDate: c.date, agreedWindow: c.window }, now);

/**
 * May the page offer "I'm coming", "I can't make it", a first tap that joins, or the name field?
 * The API's rule: while the plan is open, and after the lock (locked, booking, booked), where only
 * the vote is closed. A happened, cancelled or expired plan takes nothing. The card does not say
 * whether a plan is a group-loop plan, so the API's refusal of a late join on any other kind is
 * shown as its error after the tap.
 */
export const takesAnswers = (c: Pick<GuestCard, "status">): boolean =>
  isOpenStatus(c.status) || (isDecidedStatus(c.status) && c.status !== "happened");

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

/** "Picks close at 6pm" (or "tomorrow at 6pm"). Null when there is no cutoff, or it has passed. */
export function closesLine(c: Pick<GuestCard, "cutoff">, now: number = Date.now()): string | null {
  return c.cutoff && Date.parse(c.cutoff) > now ? `Picks close ${deadlineAt(c.cutoff, now)}` : null;
}

export const TIME_UP_LINE = "Voting time is up, no place can win yet.";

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

/** Every option on the card has been removed or hidden. */
export const allGone = (c: Pick<GuestCard, "options">): boolean => c.options.length > 0 && c.options.every((o) => o.gone);

/** What the page says then, pointing at suggesting only when this reader can. */
export function allGoneLine(c: Pick<GuestCard, "suggest" | "you">): string {
  if (c.suggest === "out") return `${ALL_GONE_LINE} Say you're in to suggest another.`;
  if (c.suggest !== "open") return ALL_GONE_LINE;
  return c.you ? `${ALL_GONE_LINE} Suggest another place under Pitch a spot.` : `${ALL_GONE_LINE} Say you're in, then suggest another place.`;
}
