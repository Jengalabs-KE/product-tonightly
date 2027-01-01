/**
 * The group flow in words, for a web guest (pb4, on ps34's logic): join and pitch, the vote that
 * waits, Simply decide and the result. It reads the API's `plan.loop` block; the rules live in the engine.
 */
import { deadlineAt, formatDeadline } from "./format";
import type { Plan } from "./types";

export type LoopResult = NonNullable<NonNullable<Plan["loop"]>["result"]>;

export const loopResultOf = (plan: Plan): LoopResult | null => plan.loop?.result ?? null;

/** Join and pitch is running: people join and add places, nobody votes yet. */
export function inJoinAndPitch(plan: Plan, now: number = Date.now()): boolean {
  const r = loopResultOf(plan);
  if (r) return r.phase === "join_pitch";
  const until = plan.loop?.pitchUntil;
  return !!until && Date.parse(until) > now;
}

export function joinAndPitchLine(plan: Plan, now: Date = new Date()): string {
  const until = plan.loop?.pitchUntil;
  return until ? `Join and add places until ${formatDeadline(until, now)}. The vote opens then.` : "Join and add places. The organiser opens the vote.";
}

export const isSimplyDecide = (plan: Plan): boolean => plan.loop?.mode === "simple";

/** Why the vote is not deciding yet, in a line anyone can read. Null once it can decide. */
export function waitingLine(plan: Plan, now: Date = new Date()): string | null {
  const r = loopResultOf(plan);
  if (!r || r.ready || r.phase === "decided" || r.phase === "closed") return null;
  if (r.phase === "join_pitch") return joinAndPitchLine(plan, now);
  const until = r.next.until;
  return until ? `Waiting for the rest to vote. It decides when everyone has voted, or ${deadlineAt(until, now)}.` : "Waiting for the rest to vote.";
}

/** Only going-out places are offered to pitch, never everyday ones. */
export const isGoingOutPlace = (p: { category: string }): boolean => p.category !== "other";

/** Said when a pitch beyond the allowance is tried. */
export function pitchLimitLine(limit: number): string {
  if (limit <= 0) return "The organiser adds the places for this plan.";
  return `You have used your ${limit} ${limit === 1 ? "pitch" : "pitches"}. Take one back to add another.`;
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
