/**
 * What the Plans and Activity pages also say about an opened plan link. It stands apart from present.ts because that
 * file takes a line from a schema file of @tonightly/contracts, which brings every plan schema into a page's first load.
 */
import { deadlineAt, formatPlanDate, formatTime, DEFAULT_TIME_ZONE } from "../format";
import { nightStage } from "../../../../src/consumer/lib/night";
import type { GuestCard } from "./contract";

/** Where the night is, from what the card has. "started": somebody was there, and with no day on the card nothing says if it is over. */
export const guestStage = (c: Pick<GuestCard, "status" | "date" | "window">, now?: number) =>
  c.status === "happened" && !c.date && !c.window ? "started" : nightStage({ status: c.status, planDate: c.date, agreedWindow: c.window }, now);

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

/** "Picks close at 6pm" (or "tomorrow at 6pm"). Null when there is no cutoff, or it has passed. */
export function closesLine(c: Pick<GuestCard, "cutoff">, now: number = Date.now()): string | null {
  return c.cutoff && Date.parse(c.cutoff) > now ? `Picks close ${deadlineAt(c.cutoff, now)}` : null;
}
