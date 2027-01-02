// The one filled button of the plan page while people vote (dsPlansy1 F2). Once decided it is in Decided.tsx. The places' own vote buttons are in
// view, so a friend needs none.
import type { PlanData } from "./usePlan";
import { isOpen, nobodyAnswered, organiserAlone, stillAhead, voteTimeUp } from "./words";

/** Somebody else has voted, as far as the organiser can be told: the server gives no count before their own vote. */
const othersVoted = (d: Pick<PlanData, "votes" | "totals">): boolean => (d.totals?.voters ?? 0) > (d.votes.size > 0 ? 1 : 0);

/**
 * The organiser may lock now, by what this page knows of the server's rule: any time in the group loop, else once
 * half of who is in (two at the least) has voted, or while nobody has answered. The server has the last word.
 */
function mayLock({ plan, totals }: Pick<PlanData, "plan" | "totals">): boolean {
  if (plan.loop || nobodyAnswered(plan)) return true;
  const people = plan.members.filter((m) => m.joinApproved && m.state !== "out").length;
  return (totals?.voters ?? 0) >= Math.max(Math.ceil(people / 2), people >= 2 ? 2 : 1);
}

/** Why the page can't say yet if anybody has voted. Null when it can, or when there is nobody to vote. */
export function countWaits(d: Pick<PlanData, "plan" | "votes" | "totals">): string | null {
  if (d.votes.size > 0 || (d.totals?.voters ?? 0) > 0 || organiserAlone(d.plan) || voteTimeUp(d.plan)) return null;
  return "You see if anyone else has voted once you've voted yourself.";
}

export type MainButton = "seat" | "pitch" | "share" | "lock" | null;

/**
 * - "seat": a seat is being kept for you, and the offer runs out: "Take the seat".
 * - "pitch": no place, none left, or none that can win, and you may add one: "Pitch a spot".
 * - "share": the organiser, until somebody else has voted and the plan can be locked: "Share on WhatsApp".
 * - "lock": the organiser after that, or once the time to vote is over: "Lock it now".
 */
export function mainButton(d: Pick<PlanData, "plan" | "pitches" | "votes" | "totals">): MainButton {
  const { plan } = d;
  if (stillAhead(plan.status) && plan.seats?.you?.offerUntil) return "seat";
  if (!isOpen(plan.status)) return null;
  const noPlace = !!plan.loop?.noWinner || !d.pitches.some((p) => p.target);
  if (noPlace && plan.myState !== "out" && plan.pitchAllowance.left > 0) return "pitch";
  if (plan.myRole !== "organiser") return null;
  const canShare = !!plan.linkCode && plan.settings.anyoneWithLink;
  if (noPlace) return canShare ? "share" : null;
  return canShare && !voteTimeUp(plan) && (organiserAlone(plan) || !othersVoted(d) || !mayLock(d)) ? "share" : "lock";
}
