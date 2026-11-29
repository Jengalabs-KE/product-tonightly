import type { EpochMs, Member, MemberId, Plan, TimeAnswer } from "./types.js";

/**
 * Members who are "in": invited and not "can't make it".
 * A member who has not answered yet counts as in (assumption, see README).
 */
export function inMemberIds(plan: Plan): MemberId[] {
  return plan.memberIds.filter((id) => plan.answers[id]?.kind !== "cant");
}

export function isIn(plan: Plan, memberId: MemberId): boolean {
  return plan.memberIds.includes(memberId) && plan.answers[memberId]?.kind !== "cant";
}

/** Record a member's answer to the time question. */
export function answerTime(plan: Plan, memberId: MemberId, answer: TimeAnswer): Plan {
  if (!plan.memberIds.includes(memberId)) throw new Error(`Not in this plan: ${memberId}`);
  if (answer.kind === "custom") {
    for (const r of answer.ranges) {
      if (!(r.end > r.start)) throw new Error("A time range must end after it starts");
    }
  }
  return { ...plan, answers: { ...plan.answers, [memberId]: answer } };
}

/** "Can't make it", available at any stage. Their pitches and votes stop counting. */
export function cantMakeIt(plan: Plan, memberId: MemberId, at: EpochMs): Plan {
  return answerTime(plan, memberId, { kind: "cant", at });
}

/** A member who said "can't make it" comes back. Defaults to "works for me". */
export function rejoin(plan: Plan, memberId: MemberId, answer: TimeAnswer = { kind: "works" }): Plan {
  if (answer.kind === "cant") throw new Error("Rejoin needs a time answer other than can't make it");
  return answerTime(plan, memberId, answer);
}

/** Add a late joiner. They are in, and have not answered or voted yet. */
export function joinPlan(plan: Plan, memberId: MemberId, maxMembers = 40): Plan {
  if (plan.memberIds.includes(memberId)) return plan;
  if (plan.memberIds.length >= maxMembers) {
    throw new Error(`A plan holds at most ${maxMembers} people; bigger is an event`);
  }
  return { ...plan, memberIds: [...plan.memberIds, memberId] };
}

/** The organiser hands the role to another member who is in. */
export function handOverOrganiser(plan: Plan, by: MemberId, to: MemberId): Plan {
  if (by !== plan.organiserId) throw new Error("Only the organiser can hand over the role");
  if (!isIn(plan, to)) throw new Error("The new organiser must be in the plan");
  return { ...plan, organiserId: to };
}

/**
 * The organiser leaves: the role passes to the member who joined first.
 * Returns the plan unchanged if nobody else is in.
 */
export function organiserLeaves(plan: Plan, members: Member[], at: EpochMs): Plan {
  const left = cantMakeIt(plan, plan.organiserId, at);
  const candidates = members
    .filter((m) => m.id !== plan.organiserId && isIn(left, m.id))
    .sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1));
  const next = candidates[0];
  return next ? { ...left, organiserId: next.id } : left;
}
