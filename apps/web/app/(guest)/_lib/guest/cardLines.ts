/**
 * The two lines about an opened plan link that the Plans and Activity pages also show. They stand apart from
 * present.ts because that file takes a line from a schema file of @tonightly/contracts, which brings every plan
 * schema into a page's first load. guest-card-lines.test.ts holds them to the ones in present.ts.
 */
import { formatDeadline, formatPlanDate, formatTime, DEFAULT_TIME_ZONE } from "../format";
import type { GuestCard } from "./contract";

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

/** "Picks close 6pm" (or "tomorrow 6pm"). Null when there is no cutoff, or it has passed. */
export function closesLine(c: Pick<GuestCard, "cutoff">, now: number = Date.now()): string | null {
  return c.cutoff && Date.parse(c.cutoff) > now ? `Picks close ${formatDeadline(c.cutoff, now)}` : null;
}
