// pt28: the words of the table and ticket alerts on the web (components/FreedAlert.tsx).
import type { FreedAlert } from "@tonightly/contracts";

/** Every quarter hour from 10:00 to 23:45, as "HH:MM". */
export const TIMES: readonly string[] = Array.from({ length: 56 }, (_, i) => {
  const m = 600 + i * 15;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

/** "7pm", "7:30pm". */
export function clockWords(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(3, 5);
  return `${h % 12 === 0 ? 12 : h % 12}${m === "00" ? "" : `:${m}`}${h < 12 ? "am" : "pm"}`;
}

/** "Fri 12 Dec". */
export function dayWords(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** The alert's line: "Fri 12 Dec, 7pm to 9pm, for 6" or "Tickets for this event". */
export function alertLine(a: Pick<FreedAlert, "kind" | "day" | "from" | "to" | "partySize">): string {
  if (a.kind === "ticket" || !a.day || !a.from || !a.to) return "Tickets for this event";
  return `${dayWords(a.day)}, ${clockWords(a.from)} to ${clockWords(a.to)}, for ${a.partySize}`;
}
