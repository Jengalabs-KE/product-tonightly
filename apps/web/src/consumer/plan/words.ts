// Plan words shared by the plan screens (brand/BRAND.md: Plan, Pitch, Huddle, It's on).
import type { ResponseOf } from "@tonightly/contracts";
import { clock, dayLabel } from "../lib/format";
import { nightIsOn, nightStage, type NightOf, type NightStage } from "../lib/night";
import { cityDate } from "../lib/time";

export type Plan = ResponseOf<"getPlan">["plan"];
export type PlanSummary = ResponseOf<"listPlans">["plans"][number];
export type Occasion = Plan["occasion"];

export const OCCASIONS: Array<{ value: Occasion; label: string }> = [
  { value: "dinner", label: "Dinner" },
  { value: "lunch", label: "Lunch" },
  { value: "brunch", label: "Brunch" },
  { value: "event", label: "An event" },
  { value: "coffee", label: "Coffee" },
  { value: "date", label: "Date night" },
  { value: "birthday", label: "Birthday" },
  { value: "team_outing", label: "Team outing" },
  { value: "breakfast", label: "Breakfast" },
  { value: "drinks", label: "Drinks" },
  { value: "night_out", label: "Night out" },
  { value: "munchies", label: "Late-night munchies" },
];

export const occasionLabel = (o: Occasion | string) => OCCASIONS.find((x) => x.value === o)?.label ?? "Plan";

export function planTitle(p: { title: string | null; occasion: Occasion | string; planDate: string | null }): string {
  if (p.title) return p.title;
  const day = p.planDate ? new Date(`${p.planDate}T12:00:00+03:00`) : null;
  const dayName = day ? new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "Africa/Nairobi" }).format(day) : "";
  return `${dayName} ${occasionLabel(p.occasion).toLowerCase()}`.trim();
}

/** A place we know is shut takes no table. One we have not checked, or could not read, is not called shut. */
export const isShut = (place: { status?: string } | null | undefined): boolean => !!place?.status && place.status !== "open" && place.status !== "unverified";

/** "Fri 5 Dec · 7:30pm – 10pm". */
export function windowText(p: { planDate: string | null; proposedWindow: { start: string; end: string } | null; agreedWindow?: { start: string; end: string } | null }): string {
  const w = p.agreedWindow ?? p.proposedWindow;
  if (w) return `${dayLabel(w.start)} · ${clock(w.start)} – ${clock(w.end)}`;
  return p.planDate ? dayLabel(`${p.planDate}T12:00:00+03:00`) : "Date to be set";
}

export const STATUS_TEXT: Record<Plan["status"], string> = {
  draft: "Draft",
  gathering: "Answering",
  voting: "Voting",
  locked: "It's on",
  booking: "Booking",
  booked: "Booked",
  happened: "Done",
  cancelled: "Called off",
  expired: "Expired",
};

/** Where the plan stands, in a word. "Done" only once the night is over: the server says "happened" from the first "We're here". */
export const stageText = (status: Plan["status"], stage: NightStage | null) => (stage === "over" ? STATUS_TEXT.happened : status === "happened" ? STATUS_TEXT.locked : STATUS_TEXT[status]);

/** plan/25: nobody votes on an "I decide" plan, so its open state is "Asking". */
export const statusText = (p: { status: Plan["status"]; iDecide?: boolean; planDate?: string | null }, now?: number) =>
  p.iDecide && isOpen(p.status) ? "Asking" : stageText(p.status, nightStage(p, now));

/** Among the live plans: still open, still to come, or on tonight. */
export const isLive = (p: NightOf & { status: Plan["status"] }, now?: number) => {
  const stage = nightStage(p, now);
  return stage ? stage !== "over" : isActive(p.status);
};

export const isActive = (s: Plan["status"]) => s === "draft" || s === "gathering" || s === "voting" || s === "locked" || s === "booking" || s === "booked";
export const isOpen = (s: Plan["status"]) => s === "draft" || s === "gathering" || s === "voting";
/** The night is still to come and the plan is on: a person can change their answer, leave or call it off (D7). */
export const stillAhead = (s: Plan["status"]) => isOpen(s) || s === "locked" || s === "booking" || s === "booked";
/** A decision was made. A cancelled or expired plan is closed, not decided. */
export const isDecided = (s: Plan["status"]) => s === "locked" || s === "booking" || s === "booked" || s === "happened";

/**
 * True when a decided plan's night is here: all of the plan's date in the city, and until 6am the
 * next morning. Then the plan's cards open the night screen.
 */
export function onTheNight(p: NightOf, now: Date | number = Date.now()): boolean {
  const stage = nightStage(p, Number(now));
  return stage === "day" || nightIsOn(stage);
}

/** "Closes tomorrow at 12pm"; in the last hour, how long is left. */
export function closesText(deadline: string, now = Date.now()): string {
  const at = Date.parse(deadline);
  if (at <= now) return "Closed";
  if (at - now < 3600_000) return `Closes in ${Math.max(1, Math.round((at - now) / 60_000))} min`;
  const day = cityDate(new Date(at));
  const when = day === cityDate(new Date(now)) ? "today" : day === cityDate(new Date(now), 1) ? "tomorrow" : dayLabel(at);
  return `Closes ${when} at ${clock(at)}`;
}

/** Where a plan's card goes: the night screen on the night, the plan page otherwise. */
export const planHref = (p: { id: string; status: Plan["status"]; planDate: string | null }) => (onTheNight(p) ? `/night/${p.id}` : `/plans/${p.id}`);

/** Nobody but the organiser is in (F19). The API's rule: then the organiser decides without quorum. */
export const organiserAlone = (p: Pick<Plan, "members" | "organiserId">) =>
  !p.members.some((m) => m.joinApproved && m.state !== "out" && m.userId !== p.organiserId);

/** Nobody else has answered yet. The API's rule: the organiser can still decide without quorum. */
export const nobodyAnswered = (p: Pick<Plan, "members" | "organiserId">) =>
  p.members.every((m) => m.userId === p.organiserId || !m.joinApproved || m.state === "out" || (m.state === "invited" && !m.answered));

/** The voting time and its 30 more minutes are over and the plan is still open: it was waiting for a place. */
export const voteTimeUp = (p: Pick<Plan, "extended" | "deadline">, now = Date.now()) =>
  p.extended && !!p.deadline && Date.parse(p.deadline) < now;

/** The organiser can bring a called-off plan back until a minute before its time (F17). */
export function canBringBack(p: Pick<Plan, "status" | "myRole" | "agreedWindow" | "proposedWindow">, now = Date.now()): boolean {
  const start = Date.parse((p.agreedWindow ?? p.proposedWindow)?.start ?? "");
  return p.status === "cancelled" && p.myRole === "organiser" && start > now + 60_000;
}

/** Where a plan's share link opens: the guest page (B19's route group). */
export const planLinkPath = (linkCode: string) => `/p/${encodeURIComponent(linkCode)}`;
