/**
 * "I decide" on the phone (plan/25): the few rules the screens share. The words that leave the app come from
 * packages/contracts, so the message is the same from the phone and the web. Plansy cannot post into a chat: the
 * person sends it.
 */
import { clockIn, dayIn, iDecideMessage, iDecidePath, type GuestIDecide, type IDecideFacts, type IDecideSuggestion, type IDecideView } from "@tonightly/contracts";
import { WEB_URL } from "./invite";
import { addDays } from "./time";
import type { Plan } from "./types";

export type SendHow = "ask" | "on" | "changed" | "off" | "back";

export const iDecideOf = (plan: Pick<Plan, "loop">): IDecideView | null => plan.loop?.iDecide ?? null;

/** The first ask uses the plan's own link. An update has its own, so the chat draws a new picture. */
export const sendText = (linkCode: string, facts: IDecideFacts, how: SendHow): string =>
  iDecideMessage(facts, `${WEB_URL}${iDecidePath(linkCode, how === "ask" && facts.changed === null ? undefined : facts.rev)}`, how);

/** What to send when the person opens it again later: how the plan stands now. */
export function sendNow(facts: IDecideFacts): SendHow {
  if (facts.phase === "off") return "off";
  if (facts.phase === "on") return "on";
  return facts.changed ? "changed" : "ask";
}

/** "Fri 25 Dec, 8pm", or the place. */
export const suggestionLine = (s: IDecideSuggestion, timeZone: string): string =>
  s.start ? `${dayIn(s.start, timeZone)}, ${clockIn(s.start, timeZone)}` : s.placeName ?? "A place";

export const peopleWords = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/** Who is in, for a guest who is in. Someone the page may not name is counted, not left out. */
export function whoLine(names: readonly string[] | null, d: Pick<GuestIDecide, "inCount" | "inBeforeChange">): string | null {
  if (!names?.length || d.inBeforeChange > 0) return null;
  const more = d.inCount - Math.min(names.length, 5);
  if (more > 0) return `${names.slice(0, 5).join(", ")} and ${more} more`;
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]!}`;
}

// The day and the time ---------------------------------------------------------------------------

/** The last day an ask can be for, counted from today (the API's limit). */
export const LAST_DAY = 89;

/** A month as weeks of days, Monday first. Null where the week belongs to another month. */
export function monthWeeks(month: string): Array<Array<string | null>> {
  const first = `${month}-01`;
  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const cells: Array<string | null> = Array.from({ length: lead }, () => null);
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export const monthAfter = (month: string, n: number): string => {
  const d = new Date(`${month}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};

export type DayPart = "morning" | "afternoon" | "evening" | "small";
/** Half hours, by part of the day. The small hours belong to the start of the day, which the screen says. */
const PARTS: Record<DayPart, [number, number]> = { morning: [5 * 60, 12 * 60], afternoon: [12 * 60, 17 * 60], evening: [17 * 60, 24 * 60], small: [0, 5 * 60] };
const asClock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const asMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const partOf = (time: string): DayPart => {
  const m = asMinutes(time);
  return (Object.keys(PARTS) as DayPart[]).find((p) => m >= PARTS[p][0] && m < PARTS[p][1])!;
};
/** The half hours of a part. A time that is not one of them (7:15pm) keeps its place among them. */
export function timesOf(part: DayPart, picked: string): string[] {
  const [from, to] = PARTS[part];
  const out = Array.from({ length: (to - from) / 30 }, (_, i) => asClock(from + i * 30));
  return partOf(picked) === part && !out.includes(picked) ? [...out, picked].sort() : out;
}
/** "19:30" → "7:30pm". */
export function clockWords(time: string): string {
  const m = asMinutes(time);
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}
