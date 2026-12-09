// Plan words shared by the plan screens (brand/BRAND.md: Plan, Pitch, Huddle, It's on).
import type { ResponseOf } from "@tonightly/contracts";
import { clock, dayLabel } from "../lib/format";

export type Plan = ResponseOf<"getPlan">["plan"];
export type PlanSummary = ResponseOf<"listPlans">["plans"][number];
export type Occasion = Plan["occasion"];

export const OCCASIONS: Array<{ value: Occasion; label: string }> = [
  { value: "dinner", label: "Dinner" },
  { value: "drinks", label: "Drinks" },
  { value: "lunch", label: "Lunch" },
  { value: "brunch", label: "Brunch" },
  { value: "night_out", label: "Night out" },
  { value: "event", label: "An event" },
  { value: "coffee", label: "Coffee" },
  { value: "date", label: "Date night" },
  { value: "birthday", label: "Birthday" },
  { value: "team_outing", label: "Team outing" },
  { value: "breakfast", label: "Breakfast" },
  { value: "munchies", label: "Late-night munchies" },
];

export const occasionLabel = (o: Occasion | string) => OCCASIONS.find((x) => x.value === o)?.label ?? "Plan";

export function planTitle(p: { title: string | null; occasion: Occasion | string; planDate: string | null }): string {
  if (p.title) return p.title;
  const day = p.planDate ? new Date(`${p.planDate}T12:00:00+03:00`) : null;
  const dayName = day ? new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "Africa/Nairobi" }).format(day) : "";
  return `${dayName} ${occasionLabel(p.occasion).toLowerCase()}`.trim();
}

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

export const isActive = (s: Plan["status"]) => s === "draft" || s === "gathering" || s === "voting" || s === "locked" || s === "booking" || s === "booked";
export const isOpen = (s: Plan["status"]) => s === "draft" || s === "gathering" || s === "voting";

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
