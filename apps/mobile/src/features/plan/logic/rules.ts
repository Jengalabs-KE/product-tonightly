/**
 * Group-decision rules the phone needs to draw the Plan (docs/product/04). The API is the judge of
 * every rule; these only decide what to show, and they match the API's numbers.
 */
import type { IconName } from "@tonightly/ui-native";
import type { Plan, PlanStatus } from "./types";

export type Occasion = Plan["occasion"];

/** The occasion grid on New plan, prototype order first. */
export const OCCASIONS: Array<{ key: Occasion; label: string; icon: IconName }> = [
  { key: "dinner", label: "Dinner", icon: "fork-knife" },
  { key: "drinks", label: "Drinks", icon: "moon-stars" },
  { key: "brunch", label: "Brunch", icon: "sun-horizon" },
  { key: "night_out", label: "Night out", icon: "music-notes" },
  { key: "event", label: "Event", icon: "ticket" },
  { key: "birthday", label: "Birthday", icon: "star" },
  { key: "date", label: "Date", icon: "heart" },
  { key: "team_outing", label: "Team", icon: "users-three" },
  { key: "lunch", label: "Lunch", icon: "fork-knife" },
  { key: "breakfast", label: "Breakfast", icon: "sun-horizon" },
  { key: "coffee", label: "Coffee", icon: "storefront" },
  { key: "munchies", label: "Munchies", icon: "fork-knife" },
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

/** Pitches each: 3 for up to 4 people, 2 for 5 to 8, 1 for 9 or more; the organiser may set 1 to 5. */
export function pitchLimitFor(people: number, raised: number | null): number {
  if (raised !== null) return Math.min(5, Math.max(1, raised));
  return people <= 4 ? 3 : people <= 8 ? 2 : 1;
}

/** Default deadline: the earlier of 2 hours before the window starts and 3 hours after creation. */
export function defaultDeadline(windowStart: string, createdAt: Date): Date {
  const a = new Date(windowStart).getTime() - 2 * 3600_000;
  const b = createdAt.getTime() + 3 * 3600_000;
  return new Date(Math.min(a, b));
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

/**
 * Founder decision 4 (30 Nov 2026): in a small Plan the totals give away how others voted, so
 * live totals show only once 3 or more people have voted, or after the lock.
 */
export const TOTALS_MIN_VOTERS = 3;
export function totalsVisible(voters: number, status: PlanStatus): boolean {
  return isDecided(status) || voters >= TOTALS_MIN_VOTERS;
}

/** The small-Plan notice shown in place of totals. */
export function smallPlanNotice(voters: number): string {
  const more = Math.max(1, TOTALS_MIN_VOTERS - voters);
  return `Totals show once 3 people have voted, so nobody's vote is given away. ${more} more to go.`;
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

/** Status steps on Plan home (screen 23): Time, Pitch, Vote, Decided, Booked. */
export function planSteps(plan: Pick<Plan, "status" | "agreedWindow">, pitchCount: number): Step[] {
  const s = plan.status;
  const decided = isDecided(s);
  const timeDone = !!plan.agreedWindow || decided;
  // Pitching and voting run alongside the time question (docs/product/04 step 6), so more than one
  // step can be "now".
  return [
    { key: "time", label: "Time", state: timeDone ? "done" : "now" },
    { key: "pitch", label: "Pitch", state: decided || pitchCount > 0 ? "done" : "now" },
    { key: "vote", label: "Vote", state: decided ? "done" : pitchCount > 0 ? "now" : "next" },
    { key: "decided", label: "Decided", state: decided ? "done" : "next" },
    { key: "booked", label: "Booked", state: s === "booked" || s === "happened" ? "done" : s === "booking" ? "now" : "next" },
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

export function statusBadge(s: PlanStatus): { text: string; tone: "live" | "success" | "glow" | "dusk" | "warning" } {
  switch (s) {
    case "draft":
    case "gathering":
      return { text: "Gathering", tone: "dusk" };
    case "voting":
      return { text: "Voting", tone: "live" };
    case "locked":
      return { text: "It's on", tone: "success" };
    case "booking":
      return { text: "Booking", tone: "glow" };
    case "booked":
      return { text: "Booked", tone: "success" };
    case "happened":
      return { text: "Done", tone: "dusk" };
    case "cancelled":
      return { text: "Called off", tone: "warning" };
    case "expired":
      return { text: "Expired", tone: "warning" };
  }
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
