/**
 * Plan shapes, slots, who may do what, and the lock rules (T1 to T5).
 * `docs/product/04-group-decision.md` (shapes, steps 4 to 7) and `plan/12` 1.1 to 1.3.
 */

import type { EpochMs, PlaceId } from "../types.js";
import { decideOpen, decideSimple, latestPicks, voters, votesWithPicks } from "./decide.js";
import { K, LIMITS, localParts, k1Cutoff, k4RsvpBy, k5EarlyAgreement, k8LatestCutoffWithHold, lastCutoff, lockAtFor } from "./ktable.js";
import type {
  Cant,
  CantOverride,
  Decision,
  LockReason,
  Option,
  Person,
  PersonId,
  Plan,
  PlanState,
  Shape,
  Slot,
  Vote,
  Why,
} from "./types.js";

// ---------------------------------------------------------------------------
// Shapes and setup
// ---------------------------------------------------------------------------

/** T1: the state at share. Shape D is locked from the start. */
export function stateAtShare(shape: Shape): { state: PlanState; lockReason?: LockReason } {
  return shape === "rsvp" ? { state: "locked", lockReason: "organiser_pick" } : { state: "open" };
}

export type SetupProblem =
  | "shape_needs_more_options"
  | "too_few_options"
  | "too_many_options"
  | "too_many_slots"
  | "slots_not_on_this_shape"
  | "needs_slots"
  | "rsvp_needs_one_place";

/** Check a plan's set-up against its mode and shape. Empty means fine. */
export function checkSetup(plan: Pick<Plan, "mode" | "shape">, options: Option[], slots: Slot[] = []): SetupProblem[] {
  const out: SetupProblem[] = [];
  const timeOpen = plan.shape === "pick_time" || plan.shape === "pick_both";
  if (timeOpen && plan.mode !== "open") out.push("shape_needs_more_options");
  if (timeOpen && slots.length === 0) out.push("needs_slots");
  if (!timeOpen && slots.length > 0) out.push("slots_not_on_this_shape");
  if (slots.length > LIMITS.slotsMax) out.push("too_many_slots");
  if (plan.shape === "rsvp" || plan.shape === "pick_time") {
    if (options.length !== 1) out.push("rsvp_needs_one_place");
    return out;
  }
  if (plan.mode === "simple") {
    if (options.length < LIMITS.simpleOptionsMin) out.push("too_few_options");
    if (options.length > LIMITS.simpleOptionsMax) out.push("too_many_options");
  } else {
    if (options.length < 1) out.push("too_few_options");
    if (options.length > LIMITS.openListMax) out.push("too_many_options");
  }
  return out;
}

// ---------------------------------------------------------------------------
// Who may do what
// ---------------------------------------------------------------------------

export type Action =
  | { kind: "pick"; placeId: PlaceId }
  | { kind: "vote"; placeId: PlaceId; value: Vote["value"] }
  | { kind: "cant"; placeId: PlaceId }
  | { kind: "suggest" }
  | { kind: "slot"; slotId: string };

export type Refusal =
  | "not_in"
  | "named_guest"
  | "not_open"
  | "rsvp_plan"
  | "simple_mode"
  | "open_vote"
  | "love_not_offered"
  | "suggest_off"
  | "no_slots_on_shape"
  | "cant_used";

/**
 * Can this person do this now? Shape D refuses votes, Can't and suggestions.
 * Simple mode takes only a pick (an In on one option): no Maybe, Pass, Can't or
 * suggestion ("Suggest another" only when the organiser turned it on).
 */
export function canAct(
  plan: Plan,
  person: Person | undefined,
  action: Action,
  ctx: { cants?: Cant[] } = {},
): { ok: true } | { ok: false; reason: Refusal } {
  const no = (reason: Refusal) => ({ ok: false as const, reason });
  if (!person || !person.in) return no("not_in");
  if (person.kind === "named_guest") return no("named_guest");
  if (plan.shape === "rsvp") return no("rsvp_plan");
  if (plan.state !== "open") return no("not_open");
  switch (action.kind) {
    case "pick":
      return plan.mode === "simple" && plan.shape === "pick_place" ? { ok: true } : no("open_vote");
    case "vote":
      if (plan.mode === "simple") return no("simple_mode");
      if (plan.shape === "pick_time") return no("no_slots_on_shape");
      return action.value === "love" ? no("love_not_offered") : { ok: true };
    case "cant":
      if (plan.mode === "simple") return no("simple_mode");
      if (ctx.cants?.some((c) => c.personId === person.id)) return no("cant_used");
      return { ok: true };
    case "suggest":
      if (plan.mode === "simple") return plan.suggestAnotherOn ? { ok: true } : no("suggest_off");
      return { ok: true };
    case "slot":
      return plan.shape === "pick_time" || plan.shape === "pick_both" ? { ok: true } : no("no_slots_on_shape");
  }
}

// ---------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------

export interface SlotAnswer {
  personId: PersonId;
  slotId: string;
}

export interface SlotDecision {
  slotId?: string;
  start?: EpochMs;
  counts: { slotId: string; start: EpochMs; works: number }[];
  why: Why;
}

/** Shapes B and C: the slot most people who are in said works; a tie goes to the earlier slot. */
export function decideSlot(slots: Slot[], answers: SlotAnswer[], people: Person[], utcOffsetMin = 0): SlotDecision {
  const can = new Set(voters(people).map((p) => p.id));
  const seen = new Set<string>();
  const counts = new Map(slots.map((s) => [s.id, 0]));
  for (const a of answers) {
    const key = `${a.personId}\u0000${a.slotId}`;
    if (!can.has(a.personId) || !counts.has(a.slotId) || seen.has(key)) continue;
    seen.add(key);
    counts.set(a.slotId, (counts.get(a.slotId) ?? 0) + 1);
  }
  const list = slots
    .map((s) => ({ slotId: s.id, start: s.start, works: counts.get(s.id) ?? 0 }))
    .sort((a, b) => b.works - a.works || a.start - b.start);
  const [first, second] = list;
  if (!first) return { counts: [], why: { code: "slot_most_in", line: "No time slots were set." } };
  const time = `the ${slotLabel(first.start, utcOffsetMin)} slot`;
  const why: Why =
    second && second.works === first.works
      ? { code: "slot_tie_earlier", line: `A tie, ${first.works} each. ${capital(time)} won because it is earlier.` }
      : { code: "slot_most_in", line: `${capital(time)} won. ${first.works} of ${can.size} said it works.` };
  return { slotId: first.slotId, start: first.start, counts: list, why };
}

function slotLabel(start: EpochMs, utcOffsetMin: number): string {
  const { min } = localParts(start, utcOffsetMin);
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// One entry point per plan
// ---------------------------------------------------------------------------

export interface PlanInput {
  plan: Plan;
  people: Person[];
  options: Option[];
  votes: Vote[];
  cants?: Cant[];
  overrides?: Partial<Record<PlaceId, CantOverride>>;
  slots?: Slot[];
  slotAnswers?: SlotAnswer[];
  now: EpochMs;
}

export interface PlanDecision {
  place: Decision;
  slot?: SlotDecision;
}

/**
 * Decide a plan by its mode and shape. Shape A: Simple mode or the open vote.
 * Shape B: the place is fixed, the slot is decided. Shape C: both. Shape D:
 * the fixed place, locked from the start.
 */
export function decidePlan(input: PlanInput): PlanDecision {
  const { plan, people, options } = input;
  const organiserName = people.find((p) => p.id === plan.organiserId)?.name ?? "The organiser";
  const fixed = (): Decision => {
    const o = options[0];
    return {
      status: o ? "decided" : "nothing_passes",
      ...(o ? { placeId: o.placeId } : {}),
      why: {
        code: plan.lockReason === "concierge_pick" ? "concierge_pick" : "organiser_pick",
        line:
          plan.lockReason === "concierge_pick"
            ? `Plansy's pick, confirmed by ${organiserName}.`
            : `${organiserName} picked ${o?.name ?? "the place"}.`,
      },
      ranking: [],
      removed: [],
      organiserNotes: [],
    };
  };
  const slot = () => decideSlot(input.slots ?? [], input.slotAnswers ?? [], people, plan.utcOffsetMin);
  const atLockConfirm = isAtLockConfirm(plan, input.now);
  const open = () =>
    decideOpen({
      planId: plan.id,
      organiserId: plan.organiserId,
      people,
      options,
      votes: input.votes,
      cants: input.cants ?? [],
      overrides: input.overrides ?? {},
      atLockConfirm,
    });
  switch (plan.shape) {
    case "rsvp":
      return { place: fixed() };
    case "pick_time":
      return { place: fixed(), slot: slot() };
    case "pick_both":
      return { place: open(), slot: slot() };
    case "pick_place":
      return {
        place:
          plan.mode === "simple"
            ? decideSimple({ planId: plan.id, organiserId: plan.organiserId, people, options, votes: input.votes })
            : open(),
      };
  }
}

// ---------------------------------------------------------------------------
// Cutoff and lock (T2 to T5)
// ---------------------------------------------------------------------------

/**
 * The cutoff: the organiser's, or K1 (always before the table time). With a hold, never past K7 minus 20
 * minutes (K8). Shape D and an "I decide" plan have no cutoff.
 */
export function cutoffOf(plan: Plan, holdConfirmBy?: EpochMs): EpochMs | undefined {
  if (plan.shape === "rsvp" || plan.noCutoff === true) return undefined;
  const base = plan.cutoffOverride ?? Math.min(k1Cutoff(plan), lastCutoff(plan.createdAt, plan.tableTime) ?? Infinity);
  return holdConfirmBy !== undefined ? Math.min(base, k8LatestCutoffWithHold(holdConfirmBy)) : base;
}

/** Shape D's "RSVP by" prompt (K4). Not a state change. */
export function rsvpByOf(plan: Plan): EpochMs | undefined {
  return plan.shape === "rsvp" ? k4RsvpBy(plan) : undefined;
}

/** When the plan locks by itself: K2, or the cutoff when K2 comes too close to the table time. */
export function lockAtOf(plan: Plan): EpochMs | undefined {
  const cutoff = cutoffOf(plan);
  return cutoff === undefined ? undefined : lockAtFor(cutoff, plan.tableTime);
}

/** The lock time has passed: the plan locks on the leader, and a full tie goes to the coin. */
export function isAtLockConfirm(plan: Plan, now: EpochMs): boolean {
  const lockAt = lockAtOf(plan);
  return lockAt !== undefined && now >= lockAt;
}

export function headCount(plan: Plan, people: Person[]): number {
  return plan.headCountOverride ?? people.filter((p) => p.in).length;
}

export type LockStep =
  | { action: "none" }
  | { action: "prompt"; prompt: "early_agree" | "everyone_voted" | "cutoff"; placeId?: PlaceId }
  | { action: "lock"; reason: "deadline" | "default_pick"; placeId?: PlaceId };

/**
 * What the timer does now. K1: the organiser sees "Lock on X? Yes / Pick
 * another". K2 (or K1, when K2 is too close to the table time): it locks on the leader, reason `deadline`, or `default_pick`
 * when nobody but the organiser replied. K5, or everyone who is in voted on
 * everything and the number in equals the head count: a prompt (T3). There is
 * no automatic "everyone voted" lock.
 */
export function lockStep(input: PlanInput, decision: Decision = decidePlan(input).place): LockStep {
  const { plan, people, now } = input;
  if (plan.state !== "open") return { action: "none" };
  const cutoff = cutoffOf(plan);
  if (cutoff === undefined) return { action: "none" };
  const placeId = decision.placeId;
  const leader = placeId !== undefined ? { placeId } : {};
  // Nothing passes (everyone passed, or no place left): never lock on its own.
  if (decision.status === "nothing_passes") return now >= cutoff ? { action: "prompt", prompt: "cutoff" } : { action: "none" };
  if (isAtLockConfirm(plan, now)) {
    const replied = new Set(
      [...input.votes.map((v) => v.personId), ...(input.slotAnswers ?? []).map((a) => a.personId)].filter(
        (id) => id !== plan.organiserId,
      ),
    );
    return { action: "lock", reason: replied.size === 0 ? "default_pick" : "deadline", ...leader };
  }
  if (now >= cutoff) return { action: "prompt", prompt: "cutoff", ...leader };

  const leaderTally = decision.ranking.find((t) => t.placeId === placeId);
  if (leaderTally && plan.sharedAt !== undefined) {
    const early = k5EarlyAgreement({
      inOnLeader: leaderTally.in,
      passOnLeader: leaderTally.pass,
      headCount: headCount(plan, people),
      sharedAt: plan.sharedAt,
      now,
    });
    if (early) return { action: "prompt", prompt: "early_agree", ...leader };
  }
  if (everyoneVoted(input) && voters(people).length === headCount(plan, people)) {
    return { action: "prompt", prompt: "everyone_voted", ...leader };
  }
  return { action: "none" };
}

/** Everyone who is in has answered: one pick each (Simple mode), or a vote on every place (open vote). */
export function everyoneVoted(input: PlanInput): boolean {
  const { plan, people, options } = input;
  const who = voters(people);
  if (who.length === 0) return false;
  const ids = options.filter((o) => !o.breaksLimit).map((o) => o.placeId);
  if (plan.mode === "simple") {
    const picks = latestPicks(input.votes, people, ids);
    return who.every((p) => picks.has(p.id));
  }
  const votes = votesWithPicks(input.votes, people, ids);
  const have = new Set(votes.map((v) => `${v.personId}\u0000${v.placeId}`));
  return who.every((p) => ids.every((id) => have.has(`${p.id}\u0000${id}`)));
}

export type PickResult =
  | { ok: true; placeId: PlaceId; lockReason: LockReason; why: Why; askFirst?: string }
  | { ok: false; reason: "not_allowed" | "breaks_limit" | "not_open" | "unknown_place" };

/**
 * "Just pick" (GD-1, T2): the organiser or co-organiser locks on any place that
 * breaks no profile limit, at any time. Against the vote it asks first, and the
 * line always shows the vote (GD-14).
 */
export function justPick(input: PlanInput, by: PersonId, placeId: PlaceId, decision?: Decision): PickResult {
  const { plan, people, options } = input;
  if (by !== plan.organiserId && by !== plan.coOrganiserId) return { ok: false, reason: "not_allowed" };
  if (plan.state !== "open") return { ok: false, reason: "not_open" };
  const option = options.find((o) => o.placeId === placeId);
  if (!option) return { ok: false, reason: "unknown_place" };
  if (option.breaksLimit) return { ok: false, reason: "breaks_limit" };
  const d = decision ?? decidePlan(input).place;
  const name = people.find((p) => p.id === by)?.name ?? "The organiser";
  const count = (t: { in: number; picks: number }) => (plan.mode === "simple" ? t.picks : t.in);
  const unit = plan.mode === "simple" ? "picks" : "In";
  const leader = d.ranking.find((t) => t.placeId === d.placeId);
  const mine = d.ranking.find((t) => t.placeId === placeId);
  const anyVote = d.ranking.some((t) => count(t) > 0);
  let line: string;
  let askFirst: string | undefined;
  if (!anyVote) {
    line = `${name} picked this.`;
  } else if (leader && leader.placeId !== placeId && count(leader) > (mine ? count(mine) : 0)) {
    line = `${name} picked this. The vote had ${leader.name} ahead, ${count(leader)} to ${mine ? count(mine) : 0}.`;
    askFirst = `The group is leaning to ${leader.name} (${count(leader)} ${unit}). Pick ${option.name} anyway?`;
  } else {
    line = `${name} picked this. It was also leading, ${mine ? count(mine) : 0} ${unit}.`;
  }
  return {
    ok: true,
    placeId,
    lockReason: "organiser_pick",
    why: { code: "organiser_pick", line, ...(mine ? { winner: mine } : {}), ...(leader && leader !== mine ? { runnerUp: leader } : {}) },
    ...(askFirst ? { askFirst } : {}),
  };
}

/** T5: "We decided in the chat". Votes kept, not counted. */
export function decidedInChat(placeId: PlaceId): { placeId: PlaceId; lockReason: LockReason; why: Why } {
  return { placeId, lockReason: "outside", why: { code: "outside", line: "Decided in the group chat." } };
}

/**
 * The organiser says Yes to the T4 prompt (or K2 locks). A no-vote leader gets
 * "Wanjiru confirmed it." added.
 */
export function confirmLeader(
  decision: Decision,
  organiserName: string,
  reason: LockReason,
): { placeId: PlaceId; lockReason: LockReason; why: Why } | undefined {
  if (decision.placeId === undefined) return undefined;
  const why =
    decision.why.code === "no_votes" && reason !== "default_pick"
      ? { ...decision.why, line: `${decision.why.line} ${organiserName} confirmed it.` }
      : decision.why;
  return { placeId: decision.placeId, lockReason: reason, why };
}

/** K5's numbers, for callers that show "2 hours since sharing". */
export const EARLY_AGREEMENT = K.K5;
