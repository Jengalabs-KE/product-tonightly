/**
 * The reminders view (docs/product/03 E2, the prototype's Reminders timeline): what Plansy will send
 * for this night and when. B24 (services/notify) sends them; this only shows its schedule, with its
 * default times (services/notify DEFAULT_CONFIG; founder decision 15: day before 6pm, leave now 45
 * minutes before, review nudge 10am). The admin console can move those times without a release, so
 * the screen says "about" for the times it cannot know for sure.
 *
 * Rules copied from services/notify producers.ts:
 * - day before at 18:00, only when the night was still more than 12 hours away then; to In and Maybe
 * - 2 hours before; to In only
 * - leave now, 45 minutes before; Plans only (not parties); to In only
 * - "How was it?" the morning after at 10:00; to In only
 * - Home-safe check: on this phone only, when the person turns it on (see homeSafe.ts)
 */
import { addDays, dayOf, isoAt, minutesOf } from "../../plan/logic/time";
import { cardTimes, type NightCard } from "./card";

export const SCHEDULE = {
  dayBeforeAt: 18 * 60,
  beforeH: 2,
  partyBeforeH: 3,
  leaveNowMin: 45,
  reviewNudgeAt: 10 * 60,
} as const;

export type ReminderKey = "day_before" | "soon" | "leave_now" | "home_safe" | "review_nudge";

export interface ReminderLine {
  key: ReminderKey;
  title: string;
  /** When, in the city's time: "Thu 6pm", "6:00pm", "10am tomorrow". */
  at: number;
  /** Past (its time has gone), next (the first one still to come) or later. */
  state: "past" | "next" | "later";
  /** Who gets it, or how it comes. */
  detail: string;
}

/** The schedule for one person. `homeSafeAt` is set when they turned the check on. */
export function remindersFor(card: NightCard, now: number, opts: { homeSafeAt?: number | null } = {}): ReminderLine[] {
  const t = cardTimes(card);
  if (!t) return [];
  const me = card.people.find((p) => p.me);
  const state = me?.state ?? card.myState;
  if (state === "out" || state === "invited") return [];
  const tz = card.tz;
  const lines: Omit<ReminderLine, "state">[] = [];

  const startDay = dayOf(new Date(t.start), tz);
  const dayBefore = Date.parse(isoAt(addDays(startDay, -1), SCHEDULE.dayBeforeAt, tz));
  // B24 sends the day-before reminder only when the night is still more than 12 hours away then.
  if (t.start - dayBefore > 12 * 3600_000) {
    lines.push({ key: "day_before", title: "Day-before reminder", at: dayBefore, detail: "Push, to everyone in or maybe" });
  }
  // Parties: 3 hours before, and no "leave now" or "How was it?" (B24's producers).
  const party = card.kind === "party";
  if (state === "in") {
    const h = party ? SCHEDULE.partyBeforeH : SCHEDULE.beforeH;
    lines.push({ key: "soon", title: `${h} hours to go`, at: t.start - h * 3600_000, detail: "Push, and WhatsApp on the day if you turned it on" });
    if (!party) lines.push({ key: "leave_now", title: "Leave-now nudge", at: t.start - SCHEDULE.leaveNowMin * 60_000, detail: `${SCHEDULE.leaveNowMin} minutes before, with directions` });
  }
  if (opts.homeSafeAt) {
    lines.push({ key: "home_safe", title: "\"Home safe?\" check", at: opts.homeSafeAt, detail: "On this phone. Tells your crew when you tap I'm home" });
  }
  if (state === "in" && !party) {
    lines.push({ key: "review_nudge", title: "\"How was it?\"", at: Date.parse(isoAt(addDays(startDay, 1), SCHEDULE.reviewNudgeAt, tz)), detail: "The morning after, push only" });
  }
  // B24 reminds only once the plan is decided: nothing due before the decision was ever sent.
  const decidedAt = card.decision ? Date.parse(card.decision) : NaN;
  const sent = Number.isFinite(decidedAt) ? lines.filter((l) => l.key === "home_safe" || l.at >= decidedAt) : lines;
  lines.length = 0;
  lines.push(...sent);
  lines.sort((a, b) => a.at - b.at);
  let nextSet = false;
  return lines.map((l) => {
    if (l.at <= now) return { ...l, state: "past" as const };
    if (!nextSet) {
      nextSet = true;
      return { ...l, state: "next" as const };
    }
    return { ...l, state: "later" as const };
  });
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "6pm", "Thu 6pm" or "Sat 10am" as seen from the plan's day. */
export function whenText(at: number, planDate: string | null, tz: string): string {
  const day = dayOf(new Date(at), tz);
  const m = minutesOf(new Date(at).toISOString(), day, tz);
  const h = Math.floor(m / 60);
  const min = m % 60;
  const clock = `${h % 12 === 0 ? 12 : h % 12}${min ? `:${String(min).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
  if (!planDate || day === planDate) return clock;
  return `${DAY[new Date(`${day}T12:00:00Z`).getUTCDay()]} ${clock}`;
}
