/**
 * Group-decision rules the phone needs to draw the Plan (docs/product/04). The API is the judge of
 * every rule; these only decide what to show, and they match the API's numbers.
 */
import { nightIsOn, nightStage } from "../../night/logic/stage";
import type { IconName } from "@tonightly/ui-native";
import type { Plan, PlanStatus } from "./types";

export type Occasion = Plan["occasion"];

/** The occasion grid on New plan, food and days out first, drinks and a night out last. */
export const OCCASIONS: Array<{ key: Occasion; label: string; icon: IconName }> = [
  { key: "dinner", label: "Dinner", icon: "fork-knife" },
  { key: "brunch", label: "Brunch", icon: "sun-horizon" },
  { key: "event", label: "Event", icon: "ticket" },
  { key: "birthday", label: "Birthday", icon: "star" },
  { key: "date", label: "Date", icon: "heart" },
  { key: "team_outing", label: "Team", icon: "users-three" },
  { key: "lunch", label: "Lunch", icon: "fork-knife" },
  { key: "breakfast", label: "Breakfast", icon: "sun-horizon" },
  { key: "coffee", label: "Coffee", icon: "storefront" },
  { key: "munchies", label: "Munchies", icon: "fork-knife" },
  { key: "drinks", label: "Drinks", icon: "moon-stars" },
  { key: "night_out", label: "Night out", icon: "music-notes" },
];

export function occasionLabel(o: Occasion): string {
  if (o === "party") return "Party";
  return OCCASIONS.find((x) => x.key === o)?.label ?? "Plan";
}

/** Slider bounds and the suggested window per occasion, in minutes after midnight. */
export function sliderFor(o: Occasion): { min: number; max: number; suggest: [number, number] } {
  switch (o) {
    case "breakfast":
      return { min: 6 * 60, max: 12 * 60, suggest: [8 * 60, 10 * 60] };
    case "brunch":
      return { min: 9 * 60, max: 16 * 60, suggest: [11 * 60, 13 * 60] };
    case "lunch":
      return { min: 11 * 60, max: 17 * 60, suggest: [12 * 60 + 30, 14 * 60] };
    case "coffee":
      return { min: 7 * 60, max: 20 * 60, suggest: [16 * 60, 17 * 60 + 30] };
    case "drinks":
      return { min: 16 * 60, max: 26 * 60, suggest: [18 * 60 + 30, 21 * 60] };
    case "night_out":
    case "party":
      return { min: 18 * 60, max: 28 * 60, suggest: [21 * 60, 25 * 60] };
    default:
      return { min: 17 * 60, max: 25 * 60, suggest: [19 * 60 + 30, 22 * 60] };
  }
}

/**
 * Default deadline: the earlier of 2 hours before the window starts and 3 hours after creation. At short
 * notice that can already be past, so, as the API does, the vote stays open at least 30 minutes, and
 * closes 5 minutes before the start at the latest (half-way there when the start is nearer than 10).
 */
export function defaultDeadline(windowStart: string, createdAt: Date): Date {
  const start = new Date(windowStart).getTime();
  const made = createdAt.getTime();
  const usual = Math.min(start - 2 * 3600_000, made + 3 * 3600_000);
  const last = start - Math.min(5 * 60_000, Math.ceil(Math.max(0, start - made) / 2));
  return new Date(Math.max(usual, Math.min(made + 30 * 60_000, last)));
}

/** Plans that still take answers, pitches and votes. */
export const OPEN: readonly PlanStatus[] = ["draft", "gathering", "voting"];
export const DECIDED: readonly PlanStatus[] = ["locked", "booking", "booked", "happened"];
export const ENDED: readonly PlanStatus[] = ["happened", "cancelled", "expired"];

export const isOpen = (s: PlanStatus) => OPEN.includes(s);
export const isDecided = (s: PlanStatus) => DECIDED.includes(s);

/** Nobody but the organiser is in (F19). The API's rule: then the organiser decides without quorum. */
export function organiserAlone(p: Pick<Plan, "members" | "organiserId">): boolean {
  return !p.members.some((m) => m.joinApproved && m.state !== "out" && m.userId !== p.organiserId);
}

/** Nobody else has answered yet. The API's rule: the organiser can still decide without quorum. */
export function nobodyAnswered(p: Pick<Plan, "members" | "organiserId">): boolean {
  return p.members.every((m) => m.userId === p.organiserId || !m.joinApproved || m.state === "out" || (m.state === "invited" && !m.answered));
}

/** How long Undo shows after calling a plan off. Same as the web's. */
export const UNDO_CALL_OFF_MS = 10_000;

/** The organiser can bring a called-off plan back until a minute before its time (F17). */
export function canBringBack(p: Pick<Plan, "status" | "myRole" | "agreedWindow" | "proposedWindow">, now = Date.now()): boolean {
  const start = Date.parse((p.agreedWindow ?? p.proposedWindow)?.start ?? "");
  return p.status === "cancelled" && p.myRole === "organiser" && start > now + 60_000;
}

export interface Tally {
  love: number;
  in: number;
  maybe: number;
  pass: number;
}

/** "3 In · 1 Maybe · 0 Pass". Love counts as In: the app shows three votes (founder decision 17). */
export function tallyText(t: Tally): string {
  return `${t.love + t.in} In · ${t.maybe} Maybe · ${t.pass} Pass`;
}

export type StepState = "done" | "now" | "next";
export interface Step {
  key: "time" | "pitch" | "vote" | "decided" | "booked";
  label: string;
  state: StepState;
}

/**
 * Status steps on Plan home (screen 23): Time, Pitch, Vote, Decided, Booked. The plan's status says if it has a
 * table until the night is over; after that only the booking does (`hadTable`). With no table known, the
 * step is left out: a night without one is over all the same, and nothing was booked.
 *
 * One step is "now" (F23): Vote as soon as there is a place to vote on, though the time may still be open; Time gets
 * its tick when the time is agreed.
 */
export function planSteps(plan: Pick<Plan, "status" | "agreedWindow">, pitchCount: number, hadTable = false): Step[] {
  const s = plan.status;
  const decided = isDecided(s);
  const timeDone = !!plan.agreedWindow || decided;
  const voting = !decided && pitchCount > 0;
  return [
    { key: "time", label: "Time", state: timeDone ? "done" : voting ? "next" : "now" },
    { key: "pitch", label: "Pitch", state: decided || voting ? "done" : timeDone ? "now" : "next" },
    { key: "vote", label: "Vote", state: decided ? "done" : voting ? "now" : "next" },
    { key: "decided", label: "Decided", state: decided ? "done" : "next" },
    ...(s === "happened" && !hadTable ? [] : [{ key: "booked" as const, label: "Booked", state: s === "booked" || s === "happened" ? "done" as const : s === "booking" ? "now" as const : "next" as const }]),
  ];
}

/** A member's line on shared screens. Never a private answer: only in, maybe, out and time answers. */
export function memberLine(m: { state: Plan["members"][number]["state"]; answered: boolean; joinApproved: boolean; joinedVia: string },
  availability?: "works" | "other_time" | "cant"): { text: string; tone: "success" | "warning" | "muted" } {
  if (!m.joinApproved) return { text: "Waiting to be let in", tone: "warning" };
  if (m.state === "out" || availability === "cant") return { text: "Can't make it", tone: "muted" };
  if (availability === "works") return { text: "Works for me", tone: "success" };
  if (availability === "other_time") return { text: "Suggested another time", tone: "warning" };
  if (m.state === "invited") return { text: m.joinedVia === "link" ? "Invited by link" : "Invited", tone: "muted" };
  if (m.state === "maybe") return { text: "Maybe", tone: "warning" };
  return { text: "In", tone: "success" };
}

/** The state in a word, and its colour: green on or booked, grey over, blue the rest (F14). */
export function statusBadge(s: PlanStatus): { text: string; tone: "good" | "done" | "now" } {
  switch (s) {
    case "draft":
    case "gathering":
      return { text: "Gathering", tone: "now" };
    case "voting":
      return { text: "Voting", tone: "now" };
    case "locked":
      return { text: "It's on", tone: "good" };
    case "booking":
      return { text: "Booking", tone: "now" };
    case "booked":
      return { text: "Booked", tone: "good" };
    case "happened":
      return { text: "Done", tone: "done" };
    case "cancelled":
      return { text: "Called off", tone: "done" };
    case "expired":
      return { text: "Expired", tone: "done" };
  }
}

/** The one tag of a plan in the list (F14): while people vote, how long is left; else the state. */
export function planTag(p: { status: PlanStatus; deadline: string | null; planDate?: string | null }, now: number = Date.now()): { text: string; tone: "good" | "done" | "now" } {
  // Somebody is there, and it is not 6am yet.
  if (p.status === "happened" && nightIsOn(nightStage(p, now))) return { text: "On now", tone: "good" };
  const left = p.deadline ? Date.parse(p.deadline) - now : 0;
  if (p.status !== "voting" || !(left > 0)) return statusBadge(p.status);
  const min = Math.floor(left / 60_000);
  return { text: `Closes in ${min >= 1440 ? `${Math.floor(min / 1440)}d` : min >= 60 ? `${Math.floor(min / 60)}h` : min >= 1 ? `${min}m` : "under a minute"}`, tone: "now" };
}

/** Money in minor units to "KSh 2,500". */
export function money(minor: number | null, currency: string | null = "KES"): string | null {
  if (minor === null) return null;
  const n = Math.round(minor / 100).toLocaleString("en-US");
  return currency === "KES" || currency === null ? `KSh ${n}` : `${currency} ${n}`;
}

/** Budget caps offered privately (screen 25), in KES. */
export const BUDGET_CAPS = [1000, 1500, 2500, 4000, 6000];

/** "Not tonight" items offered as chips. People may type their own. */
export const NOT_TONIGHT = ["No clubs", "No alcohol tonight", "No loud music", "No rooftops", "No buffets", "Nothing spicy"];
