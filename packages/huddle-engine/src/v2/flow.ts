/**
 * The group flow behind the plan screens (plan/19 3b.3, F13, F20, F21): what step a plan is in, when
 * the vote decides, Simply decide with the second best on a reject, and who may confirm, book or
 * override. Pure functions on top of `decide.ts` and `plan.ts`; no new timers (every time is a K
 * number or the organiser's own).
 *
 * The rules, in words (also in `docs/product/04-group-decision.md`, "Decision rules and simulation"):
 *
 * R1  Join and pitch (open vote only, F20). When the organiser sets a "join and pitch until" time,
 *     people join and add places until then and nobody votes; the vote opens at that time. Without
 *     one, the plan works as before (suggestions close at K3, votes from the start).
 * R2  The vote decides only when everyone who is in has voted, or the time ends (the cutoff, K1).
 *     Before that there is a leader but no result. The result goes to the organiser to confirm.
 * R3  Simply decide (F13): the organiser gets the strongest options in order. If someone who is in
 *     rejects the one on top, the second best comes up. With nothing left, the next step is
 *     always named: Plansy offers 2 new options, or the organiser opens the vote or just picks.
 * R4  Every result carries a winner, a reason line and the runner-up (when one exists).
 * R5  Only the organiser (or the co-organiser they made) confirms, books or overrides. A member or
 *     guest never can.
 * R6  No result is ever a dead end: every status maps to one next action for a named person.
 */

import type { EpochMs, PlaceId } from "../types.js";
import { decideSimple, voters, type SimpleInput } from "./decide.js";
import { canAct, cutoffOf, decidePlan, everyoneVoted, type Action, type PlanInput, type Refusal } from "./plan.js";
import type { Cant, Decision, Person, PersonId, Plan, PlaceTally, Why } from "./types.js";

// ---------------------------------------------------------------------------
// R1: join and pitch
// ---------------------------------------------------------------------------

export type Phase = "join_pitch" | "vote" | "decided" | "closed";

/** Why an organiser's "join and pitch until" time is refused. */
export type PitchTimeProblem = "not_open_vote" | "in_the_past" | "after_cutoff";

/**
 * Check the organiser's "join and pitch until" time: open vote only, in the future, and before the
 * cutoff (so there is time to vote).
 */
export function checkPitchUntil(plan: Plan, pitchUntil: EpochMs, now: EpochMs): PitchTimeProblem | undefined {
  if (plan.mode !== "open" || plan.shape === "rsvp" || plan.shape === "pick_time") return "not_open_vote";
  if (pitchUntil <= now) return "in_the_past";
  const cutoff = cutoffOf(plan);
  if (cutoff !== undefined && pitchUntil >= cutoff) return "after_cutoff";
  return undefined;
}

/** The step a plan is in now. `pitchUntil` is the organiser's join-and-pitch time, if set. */
export function phaseOf(plan: Plan, now: EpochMs, pitchUntil?: EpochMs): Phase {
  if (plan.state === "cancelled" || plan.state === "expired" || plan.state === "happened") return "closed";
  if (plan.state !== "open" && plan.state !== "draft") return "decided";
  if (plan.mode === "open" && pitchUntil !== undefined && now < pitchUntil) return "join_pitch";
  return "vote";
}

export type FlowRefusal = Refusal | "join_pitch_open" | "pitching_closed";

/**
 * `canAct` plus the join-and-pitch step: while it runs nobody votes or taps Can't; after it nobody
 * but the organiser adds a place. Joining and saying In or out are never refused here.
 */
export function canActInFlow(
  plan: Plan,
  person: Person | undefined,
  action: Action,
  ctx: { now: EpochMs; pitchUntil?: EpochMs; cants?: Cant[] },
): { ok: true } | { ok: false; reason: FlowRefusal } {
  const base = canAct(plan, person, action, ctx.cants ? { cants: ctx.cants } : {});
  if (!base.ok) return base;
  if (plan.mode !== "open" || ctx.pitchUntil === undefined) return base;
  const pitching = ctx.now < ctx.pitchUntil;
  if (pitching && (action.kind === "vote" || action.kind === "cant")) return { ok: false, reason: "join_pitch_open" };
  if (!pitching && action.kind === "suggest" && person?.id !== plan.organiserId && person?.id !== plan.coOrganiserId)
    return { ok: false, reason: "pitching_closed" };
  return base;
}

// ---------------------------------------------------------------------------
// R6: the next action
// ---------------------------------------------------------------------------

export type NextAction =
  /** Votes are still coming in; the organiser can nudge or just pick. */
  | { kind: "wait_for_votes"; who: "group"; until?: EpochMs }
  /** People are joining and adding places; the vote opens at `until`. */
  | { kind: "wait_for_pitches"; who: "group"; until: EpochMs }
  /** A result exists: the organiser confirms it (or overrides). */
  | { kind: "organiser_confirm"; who: "organiser"; placeId: PlaceId }
  /** A full tie, or nobody voted: the organiser picks (the leader stands until K2). */
  | { kind: "organiser_pick"; who: "organiser"; placeId: PlaceId }
  /** Nothing can win: Plansy offers 2 new options, or the organiser opens the vote or just picks. */
  | { kind: "offer_new_options"; who: "organiser"; also: ("open_vote" | "just_pick")[] }
  /** The plan is decided: the organiser (or co-organiser) books. */
  | { kind: "book"; who: "organiser"; placeId: PlaceId };

/** The next action for a decision. Never undefined: no result is a dead end (R6). */
export function nextActionOf(decision: Decision, opts: { ready: boolean; mode: Plan["mode"] }): NextAction {
  if (decision.status === "nothing_passes" || decision.placeId === undefined)
    return { kind: "offer_new_options", who: "organiser", also: opts.mode === "simple" ? ["open_vote", "just_pick"] : ["just_pick"] };
  if (!opts.ready) return { kind: "wait_for_votes", who: "group" };
  if (decision.status === "needs_organiser") return { kind: "organiser_pick", who: "organiser", placeId: decision.placeId };
  return { kind: "organiser_confirm", who: "organiser", placeId: decision.placeId };
}

// ---------------------------------------------------------------------------
// R2 and R4: when the vote decides, and what it says
// ---------------------------------------------------------------------------

/** A result for the organiser: the winner, the reason and the runner-up (R4). */
export interface Proposal {
  placeId: PlaceId;
  winner: PlaceTally | undefined;
  reason: string;
  runnerUp: PlaceTally | undefined;
  why: Why;
}

export interface VoteResult {
  /** The vote has decided: everyone in has voted, or the time ended (R2). */
  ready: boolean;
  because: "all_voted" | "time_ended" | "waiting" | "join_pitch";
  phase: Phase;
  decision: Decision;
  proposal?: Proposal;
  next: NextAction;
}

function proposalOf(d: Decision): Proposal | undefined {
  if (d.placeId === undefined) return undefined;
  const winner = d.why.winner ?? d.ranking.find((t) => t.placeId === d.placeId);
  const runnerUp = d.why.runnerUp ?? d.ranking.find((t) => t.placeId !== d.placeId);
  return { placeId: d.placeId, winner, reason: d.why.line, runnerUp, why: d.why };
}

/**
 * The vote's result now (R2). It is `ready` only when everyone who is in has voted (one pick each in
 * Simple mode, a vote on every place in the open vote) or the cutoff has passed. Before that the
 * leader is shown but nothing is decided; during join and pitch there is no vote at all.
 */
export function voteResult(input: PlanInput, opts: { pitchUntil?: EpochMs } = {}): VoteResult {
  const { plan, now } = input;
  const phase = phaseOf(plan, now, opts.pitchUntil);
  const decision = decidePlan(input).place;
  if (phase === "join_pitch") {
    return { ready: false, because: "join_pitch", phase, decision, next: { kind: "wait_for_pitches", who: "group", until: opts.pitchUntil! } };
  }
  const cutoff = cutoffOf(plan);
  const timeEnded = cutoff !== undefined && now >= cutoff;
  const all = voters(input.people).length > 0 && everyoneVoted(input);
  const ready = phase === "vote" && (all || timeEnded);
  const because = all ? "all_voted" : timeEnded ? "time_ended" : "waiting";
  const proposal = ready ? proposalOf(decision) : undefined;
  const next =
    phase === "decided" && plan.lockedPlaceId
      ? ({ kind: "book", who: "organiser", placeId: plan.lockedPlaceId } as const)
      : nextActionOf(decision, { ready, mode: plan.mode });
  const waitNext: NextAction = next.kind === "wait_for_votes" && cutoff !== undefined ? { ...next, until: cutoff } : next;
  return { ready, because, phase, decision, ...(proposal ? { proposal } : {}), next: waitNext };
}

// ---------------------------------------------------------------------------
// R3: Simply decide, with the second best on a reject
// ---------------------------------------------------------------------------

/** "Not this one": someone who is in turns down the option on top. Kept per person per place. */
export interface Reject {
  personId: PersonId;
  placeId: PlaceId;
  at: EpochMs;
}

export type RejectRefusal = "not_in" | "named_guest" | "not_open" | "not_simple" | "unknown_place";

/** May this person turn down this option now? Anyone who is in and can pick may (not a named guest). */
export function canReject(plan: Plan, person: Person | undefined, placeId: PlaceId, options: { placeId: PlaceId }[]): { ok: true } | { ok: false; reason: RejectRefusal } {
  if (!person || !person.in) return { ok: false, reason: "not_in" };
  if (person.kind === "named_guest") return { ok: false, reason: "named_guest" };
  if (plan.state !== "open") return { ok: false, reason: "not_open" };
  if (plan.mode !== "simple" || plan.shape !== "pick_place") return { ok: false, reason: "not_simple" };
  if (!options.some((o) => o.placeId === placeId)) return { ok: false, reason: "unknown_place" };
  return { ok: true };
}

export interface SimplyDecided {
  /** `decided`: a proposal stands; `no_second_best`: every option was turned down or breaks a limit. */
  status: "decided" | "needs_organiser" | "no_second_best";
  proposal?: Proposal;
  /** The options still standing, best first. */
  ranking: PlaceTally[];
  /** Places turned down, in the order the first reject on each arrived. */
  rejected: PlaceId[];
  /** True when the proposal is not the first choice because the ones above it were turned down. */
  secondBest: boolean;
  next: NextAction;
}

/**
 * Simply decide (F13, R3): Simple mode's rule on the options nobody has turned down. A reject by
 * anyone who is in takes the option out, so the second best comes up with its own reason line
 * ("Place A was turned down, so Place B, the next best, comes up."). Rejects from people who are
 * not in, or on places not offered, are ignored. Nothing left: Plansy offers 2 new options, or the
 * organiser opens the vote or just picks; never a dead end.
 */
export function simplyDecide(input: SimpleInput & { rejects: Reject[] }): SimplyDecided {
  const inIds = new Set(voters(input.people).map((p) => p.id));
  const offered = new Set(input.options.map((o) => o.placeId));
  const firstAt = new Map<PlaceId, number>();
  for (const r of input.rejects) {
    if (!inIds.has(r.personId) || !offered.has(r.placeId)) continue;
    firstAt.set(r.placeId, Math.min(firstAt.get(r.placeId) ?? Infinity, r.at));
  }
  const rejected = [...firstAt.keys()].sort((a, b) => firstAt.get(a)! - firstAt.get(b)! || a.localeCompare(b));
  const full = decideSimple(input);
  const left = input.options.filter((o) => !firstAt.has(o.placeId));
  const offer: NextAction = { kind: "offer_new_options", who: "organiser", also: ["open_vote", "just_pick"] };
  if (left.length === 0 || left.every((o) => o.breaksLimit)) {
    return { status: "no_second_best", ranking: [], rejected, secondBest: false, next: offer };
  }
  const d = decideSimple({ ...input, options: left });
  if (d.placeId === undefined) return { status: "no_second_best", ranking: [], rejected, secondBest: false, next: offer };
  const secondBest = rejected.length > 0 && full.placeId !== undefined && full.placeId !== d.placeId;
  let why = d.why;
  if (secondBest) {
    const names = rejected.map((id) => input.options.find((o) => o.placeId === id)?.name ?? id);
    const winnerName = input.options.find((o) => o.placeId === d.placeId)?.name ?? d.placeId;
    const turned = names.length === 1 ? `${names[0]} was turned down` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)} were turned down`;
    why = { ...d.why, line: `${turned}, so ${winnerName}, the next best, comes up. ${d.why.line}`.trim() };
  }
  const proposal = proposalOf({ ...d, why });
  return {
    status: d.status === "needs_organiser" ? "needs_organiser" : "decided",
    ...(proposal ? { proposal } : {}),
    ranking: d.ranking,
    rejected,
    secondBest,
    next:
      d.status === "needs_organiser"
        ? { kind: "organiser_pick", who: "organiser", placeId: d.placeId }
        : { kind: "organiser_confirm", who: "organiser", placeId: d.placeId },
  };
}

// ---------------------------------------------------------------------------
// R5: who confirms, books or overrides
// ---------------------------------------------------------------------------

export type OrganiserAct = "confirm" | "override" | "book";

/** Only the organiser, or the co-organiser they made, confirms, overrides or books (R5). */
export function mayDecide(plan: Plan, by: PersonId): boolean {
  return by === plan.organiserId || (plan.coOrganiserId !== undefined && by === plan.coOrganiserId);
}

export type DecideRefusal = "not_organiser" | "not_ready" | "not_open" | "no_result" | "unknown_place" | "breaks_limit" | "not_decided";

/**
 * The organiser acts on the result (F21: "organiser confirms, books or overrides"). `confirm` takes
 * the proposal as it stands (only once the vote is ready, or Simply decide has one); `override`
 * picks another listed place that breaks no limit (any time while open; the line shows the vote, as
 * "Just pick"); `book` is allowed once the plan is decided.
 */
export function organiserDecides(
  plan: Plan,
  by: PersonId,
  act: { kind: "confirm"; proposal?: Proposal; ready: boolean } | { kind: "override"; placeId: PlaceId; options: { placeId: PlaceId; breaksLimit?: boolean }[] } | { kind: "book" },
): { ok: true; placeId?: PlaceId } | { ok: false; reason: DecideRefusal } {
  if (!mayDecide(plan, by)) return { ok: false, reason: "not_organiser" };
  if (act.kind === "book") return plan.state === "locked" || plan.state === "booking" ? { ok: true } : { ok: false, reason: "not_decided" };
  if (plan.state !== "open") return { ok: false, reason: "not_open" };
  if (act.kind === "confirm") {
    if (!act.proposal) return { ok: false, reason: "no_result" };
    if (!act.ready) return { ok: false, reason: "not_ready" };
    return { ok: true, placeId: act.proposal.placeId };
  }
  const o = act.options.find((x) => x.placeId === act.placeId);
  if (!o) return { ok: false, reason: "unknown_place" };
  if (o.breaksLimit) return { ok: false, reason: "breaks_limit" };
  return { ok: true, placeId: act.placeId };
}
