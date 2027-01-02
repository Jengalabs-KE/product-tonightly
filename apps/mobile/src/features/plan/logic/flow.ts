/**
 * The group flow in words (ps34 logic, pb4 screens): join and pitch, the vote, Simply decide and the
 * result. Everything here reads the API's `plan.loop` block; the rules themselves live in the engine.
 */
import type { PlaceCard, Plan } from "./types";
import { deadlineIn, deadlineUntil } from "./time";

export type LoopResult = NonNullable<NonNullable<Plan["loop"]>["result"]>;

/** The result as the API worked it out, or null on a plan made before the group loop. */
export function loopResultOf(plan: Plan): LoopResult | null {
  return plan.loop?.result ?? null;
}

/** Join and pitch is running: people join and add places, nobody votes yet (F20). */
export function inJoinAndPitch(plan: Plan, now: number = Date.now()): boolean {
  const r = loopResultOf(plan);
  if (r) return r.phase === "join_pitch";
  const until = plan.loop?.pitchUntil;
  return !!until && Date.parse(until) > now;
}

export function joinAndPitchLine(plan: Plan, now: Date = new Date()): string {
  const until = plan.loop?.pitchUntil;
  return until ? `Join and add places until ${deadlineUntil(until, now)}. The vote opens then.` : "Join and add places. The organiser opens the vote.";
}

/** Simply decide: the plan is in Simple mode, so the organiser gets strong suggestions and picks. */
export function isSimplyDecide(plan: Plan): boolean {
  return plan.loop?.mode === "simple";
}

/** Whether the vote may decide yet: all have voted, or the time ended (F20). */
export function voteMayDecide(plan: Plan): boolean {
  return loopResultOf(plan)?.ready === true;
}

/** Why the vote is not deciding yet, in a line anyone can read. */
export function waitingLine(plan: Plan, now: Date = new Date()): string | null {
  const r = loopResultOf(plan);
  if (!r || r.ready || r.phase === "decided" || r.phase === "closed") return null;
  if (r.phase === "join_pitch") return joinAndPitchLine(plan, now);
  const until = r.next.until;
  return until ? `Waiting for the rest to vote. It decides when everyone has voted, or ${deadlineIn(until, now)}.` : "Waiting for the rest to vote.";
}

/** Only these places are offered to pitch: going-out places, never everyday ones (F12). */
export function isGoingOutPlace(p: Pick<PlaceCard, "category">): boolean {
  return p.category !== "other";
}

/** Said when the fourth pitch (or any beyond the allowance) is tried. */
export function pitchLimitLine(limit: number): string {
  if (limit <= 0) return "The organiser adds the places for this plan.";
  return `You have used your ${limit} ${limit === 1 ? "pitch" : "pitches"}. Take one back to add another.`;
}

/** The panel on the vote page has the one filled button: "Go with this" or "Confirm …". The bar's then steps back. */
export function flowHasMain(plan: Plan): boolean {
  const r = loopResultOf(plan);
  if (!plan.loop || !r?.winner || plan.myRole !== "organiser" || plan.status === "cancelled" || inJoinAndPitch(plan)) return false;
  const next = organiserNext(plan);
  return isSimplyDecide(plan) ? next !== "wait" : r.ready === true && next === "confirm";
}

/** What the organiser can do next, from the API's next action. */
export function organiserNext(plan: Plan): "confirm" | "pick" | "new_options" | "wait" | "none" {
  const n = loopResultOf(plan)?.next;
  if (!n) return "none";
  if (n.kind === "organiser_confirm") return "confirm";
  if (n.kind === "organiser_pick") return "pick";
  if (n.kind === "offer_new_options") return "new_options";
  return "wait";
}
