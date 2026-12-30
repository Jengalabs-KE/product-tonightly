// The one filled button of the plan page while people vote (dsPlansy1 F2). Once decided it is in Decided.tsx. The places' own vote buttons are in
// view, so a friend needs none.
import type { PlanData } from "./usePlan";
import { isOpen, organiserAlone, stillAhead, voteTimeUp } from "./words";

/** Votes are in, as far as this person can be told: the server gives no count before their own vote. */
const votesIn = (d: Pick<PlanData, "votes" | "totals">): boolean => d.votes.size > 0 || (d.totals?.voters ?? 0) > 0;

export type MainButton = "seat" | "pitch" | "share" | "lock" | null;

/**
 * - "seat": a seat is being kept for you, and the offer runs out: "Take the seat".
 * - "pitch": no place, none left, or none that can win, and you may add one: "Pitch a spot".
 * - "share": the organiser, until somebody else is in and votes are in: "Share on WhatsApp".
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
  return canShare && !voteTimeUp(plan) && (organiserAlone(plan) || !votesIn(d)) ? "share" : "lock";
}
