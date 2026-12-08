/**
 * Vote reminders (plan/17 T34) on the group loop: the v2 side of `../nudges.ts`. The times and the
 * vote-owed rule are shared with the older flow; this file only says who has voted on a v2 plan
 * and when its vote opened and closes.
 */
import { voters } from "./decide.js";
import { cutoffOf, type PlanInput } from "./plan.js";
import type { EpochMs } from "../types.js";
import type { ReminderWindow, VoterStatus } from "../nudges.js";

/**
 * Everyone on the plan as the vote-owed rule reads them. A person has voted when they picked (Simple
 * mode), voted In, Maybe or Pass on any listed place (the open vote), or said a time works (shapes
 * B and C). Shape D has no vote, so nobody owes one. The caller passes approved people only (the
 * API loads `join_approved` rows), so `approved` is true here. `invited` names approved members
 * who are invited and have not answered (not out): they owe a vote like anyone who is in.
 */
export function voterStatuses(input: PlanInput, invited: ReadonlySet<string> = new Set()): VoterStatus[] {
  const { plan, people, options } = input;
  const listed = new Set(options.map((o) => o.placeId));
  const voted = new Set<string>();
  for (const v of input.votes) {
    if (v.kind === "repick" || !listed.has(v.placeId)) continue;
    if (v.value === "in" || v.value === "maybe" || v.value === "pass" || v.value === "love") voted.add(v.personId);
  }
  for (const a of input.slotAnswers ?? []) voted.add(a.personId);
  // An invited member counts as in for this rule only (the decision itself still counts the In votes).
  const asIn = people.map((p) => (invited.has(p.id) ? { ...p, in: true } : p));
  const canVote = new Set(voters(asIn).map((p) => p.id));
  return people.map((p) => ({
    id: p.id,
    kind: p.kind === "member" ? ("member" as const) : ("guest" as const),
    // A friend invited from the app stays 'invited' until they answer: they still owe a vote.
    in: p.in || invited.has(p.id),
    approved: true,
    canVote: plan.shape !== "rsvp" && canVote.has(p.id),
    voted: voted.has(p.id),
    reachable: p.kind === "member" ? true : p.reachable,
  }));
}

/**
 * The vote window of a group-loop plan: from sharing (or the last re-open) to the cutoff in force
 * (K1, or the organiser's own). Undefined on shape D, which has no cutoff.
 */
export function voteWindow(input: Pick<PlanInput, "plan">, reopenedAt?: EpochMs | null): ReminderWindow | undefined {
  const closesAt = cutoffOf(input.plan);
  if (closesAt === undefined) return undefined;
  const shared = input.plan.sharedAt ?? input.plan.createdAt;
  return { openedAt: Math.max(shared, reopenedAt ?? -Infinity), closesAt };
}
