/** Day words for the free-table alert. No React here, so it can be tested as plain logic. */
import { nightWord } from "../explore/hub/time";

/** "Fri 12 Dec" for a "YYYY-MM-DD". */
export function dayWords(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const at = new Date(Date.UTC(y, m - 1, d, 12));
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][at.getUTCDay()]} ${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`;
}

/** The day chip: "Today", "Tomorrow", "Fri 12 Dec" (the rule is `nightWord`). */
export function alertDayLabel(day: string, now: Date): string {
  return nightWord(day, now, undefined, "Today") ?? dayWords(day);
}
