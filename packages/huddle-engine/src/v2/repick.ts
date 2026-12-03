/**
 * After the lock: the venue says no, "Ask for another place", the quick
 * re-pick, the helper and the head count.
 * `docs/product/04-group-decision.md` steps 9 and 10; `plan/12` 1.4 and 1.8.
 */

import type { EpochMs, PlaceId } from "../types.js";
import { decideOpen, voters } from "./decide.js";
import { LIMITS, k16RepickCloseAt, k17AskLapsesAt, k18QuickRepickEndsAt } from "./ktable.js";
import type { Decision, LockReason, Option, Person, PersonId, Plan, Vote, Why } from "./types.js";

// ---------------------------------------------------------------------------
// The venue says no: the next place
// ---------------------------------------------------------------------------

export interface NextPlace {
  placeId?: PlaceId;
  why: Why;
}

/**
 * The venue said no, or did not reply: the next place that passed step 1 of
 * the winner rule, whatever its score (one tap for the organiser). The
 * ranking already holds only places that passed step 1, best first.
 */
export function nextAfterDecline(decision: Decision, declined: PlaceId[]): NextPlace {
  const out = new Set(declined);
  const last = decision.ranking.find((t) => out.has(t.placeId));
  const next = decision.ranking.find((t) => !out.has(t.placeId));
  const who = last ? `${last.name} said no.` : "The venue said no.";
  if (!next) {
    return {
      why: {
        code: "next_after_decline",
        line: `${who} No other place on the list is left, so walk-in places and new options come next.`,
      },
    };
  }
  const counts = next.picks > 0 ? `${next.picks} picked it` : next.in > 0 ? `${next.in} In` : "no votes yet";
  return {
    placeId: next.placeId,
    why: {
      code: "next_after_decline",
      line: `${who} Next up is the runner-up, ${next.name} (${counts}).`,
      winner: next,
      ...(last ? { runnerUp: last } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// "Ask for another place" (GD-12)
// ---------------------------------------------------------------------------

export interface RepickAsk {
  personId: PersonId;
  at: EpochMs;
  /** A late joiner's ask because of a profile limit: outside the two per plan. */
  free?: boolean;
}

/** Why this person may ask. Each comes from `plan/12` 1.8 "Who". */
export type AskGround =
  | "pick_lost"
  | "passed_on_winner"
  | "suggestions_lost"
  | "in_overridden"
  | "late_limit";

export interface AskContext {
  plan: Plan;
  person: Person | undefined;
  now: EpochMs;
  tableConfirmed: boolean;
  depositPaidAt?: EpochMs;
  asks: RepickAsk[];
  /** The place the plan locked on. */
  winnerPlaceId: PlaceId;
  votes: Vote[];
  /** Places this person suggested. */
  suggested?: PlaceId[];
  /** True when the person joined late and the winner breaks their profile limit. */
  lateJoinerLimit?: boolean;
}

export type AskRefusal =
  | "not_in"
  | "organiser"
  | "rsvp_plan"
  | "asks_off"
  | "not_locked"
  | "too_late"
  | "already_asked"
  | "plan_limit"
  | "no_ground";

/** Who may ask for another place, and when (from the lock until K16). */
export function repickEligibility(
  ctx: AskContext,
): { eligible: true; ground: AskGround; free: boolean; closeAt: EpochMs } | { eligible: false; reason: AskRefusal } {
  const { plan, person, now } = ctx;
  const no = (reason: AskRefusal) => ({ eligible: false as const, reason });
  if (!person || !person.in || person.kind === "named_guest") return no("not_in");
  if (person.id === plan.organiserId) return no("organiser");
  if (plan.shape === "rsvp") return no("rsvp_plan");
  if (plan.repickAsksOn === false) return no("asks_off");
  if (!["locked", "booking", "booked"].includes(plan.state) || plan.lockedAt === undefined || now < plan.lockedAt) {
    return no("not_locked");
  }
  const closeAt = k16RepickCloseAt(plan.tableTime, { tableConfirmed: ctx.tableConfirmed, depositPaidAt: ctx.depositPaidAt });
  if (now >= closeAt) return no("too_late");

  const ground = groundFor(ctx);
  if (!ground) return no("no_ground");
  const free = ground === "late_limit";
  if (!free) {
    if (ctx.asks.some((a) => a.personId === person.id && !a.free)) return no("already_asked");
    if (ctx.asks.filter((a) => !a.free).length >= LIMITS.repickAsksPerPlan) return no("plan_limit");
  }
  return { eligible: true, ground, free, closeAt };
}

function groundFor(ctx: AskContext): AskGround | undefined {
  const id = ctx.person!.id;
  if (ctx.lateJoinerLimit) return "late_limit";
  const mine = ctx.votes.filter((v) => v.personId === id);
  const latestOn = (placeId: PlaceId) => mine.filter((v) => v.kind === "vote" && v.placeId === placeId).sort((a, b) => b.at - a.at)[0];
  const lastPick = mine.filter((v) => v.kind === "pick").sort((a, b) => b.at - a.at)[0];
  // Their pick counts as an In on that place until they vote on it (04 step 5).
  const effectiveIn = new Set<PlaceId>();
  for (const placeId of new Set(mine.filter((v) => v.kind === "vote").map((v) => v.placeId))) {
    const v = latestOn(placeId);
    if (v && (v.value === "in" || v.value === "love")) effectiveIn.add(placeId);
  }
  if (lastPick && !latestOn(lastPick.placeId)) effectiveIn.add(lastPick.placeId);
  if (ctx.plan.lockReason === "organiser_pick" && [...effectiveIn].some((p) => p !== ctx.winnerPlaceId)) {
    return "in_overridden";
  }
  if (lastPick && lastPick.placeId !== ctx.winnerPlaceId && !latestOn(lastPick.placeId)) return "pick_lost";
  const onWinner = mine.filter((v) => v.kind === "vote" && v.placeId === ctx.winnerPlaceId).sort((a, b) => b.at - a.at)[0];
  if (onWinner?.value === "pass") return "passed_on_winner";
  const suggested = ctx.suggested ?? [];
  if (suggested.length > 0 && !suggested.includes(ctx.winnerPlaceId)) return "suggestions_lost";
  return undefined;
}

/** K17: an ask lapses (the decision stays). */
export function askLapsesAt(ask: RepickAsk, closeAt: EpochMs): EpochMs {
  return k17AskLapsesAt(ask.at, closeAt);
}

/** Swap (runner-up, or the asker's place): a new lock with reason `repick_swap`. */
export function swapWhy(placeId: PlaceId): { placeId: PlaceId; lockReason: LockReason; why: Why } {
  return { placeId, lockReason: "repick_swap", why: { code: "repick_swap", line: "Changed after a request." } };
}

// ---------------------------------------------------------------------------
// Quick re-pick
// ---------------------------------------------------------------------------

export type QuickRepickRefusal = "used" | "rsvp_plan" | "too_many_places" | "nobody_reachable" | "too_late" | "not_allowed";

/**
 * May the organiser (or co-organiser) start a quick re-pick? Once per plan, at
 * most 3 places, before K16, not on shape D. When no other reachable person is
 * in, the app gives the organiser a line to post instead (`postLine`).
 */
export function canStartQuickRepick(
  plan: Plan,
  people: Person[],
  by: PersonId,
  places: Option[],
  now: EpochMs,
  closeAt: EpochMs,
): { ok: true; endsAt: EpochMs; postLine: boolean } | { ok: false; reason: QuickRepickRefusal } {
  if (by !== plan.organiserId && by !== plan.coOrganiserId) return { ok: false, reason: "not_allowed" };
  if (plan.shape === "rsvp") return { ok: false, reason: "rsvp_plan" };
  if (plan.quickRepickUsed) return { ok: false, reason: "used" };
  if (places.length < 1 || places.length > LIMITS.quickRepickMax) return { ok: false, reason: "too_many_places" };
  if (now >= closeAt) return { ok: false, reason: "too_late" };
  const others = people.filter((p) => p.in && p.reachable && p.id !== by && p.kind !== "named_guest");
  return { ok: true, endsAt: k18QuickRepickEndsAt(now, closeAt), postLine: others.length === 0 };
}

export interface QuickRepickInput {
  plan: Plan;
  people: Person[];
  /** The place the plan is locked on now. */
  currentPlaceId: PlaceId;
  /** At most 3 places. */
  places: Option[];
  /** Votes of kind `repick`: In, Maybe or Pass. */
  votes: Vote[];
  startedAt: EpochMs;
  closeAt: EpochMs;
  now: EpochMs;
}

export interface QuickRepickResult {
  status: "running" | "done";
  endsAt: EpochMs;
  placeId: PlaceId;
  /** True when the place changes (a new lock, reason `repick_vote`). */
  changed: boolean;
  why: Why;
}

/**
 * The quick re-pick: most In wins; a tie keeps the current place. A tie
 * that does not include the current place goes through the open vote's
 * steps (fewest Pass, most Maybe, ...). It ends at K18.
 */
export function quickRepick(input: QuickRepickInput): QuickRepickResult {
  const endsAt = k18QuickRepickEndsAt(input.startedAt, input.closeAt);
  const status = input.now >= endsAt ? "done" : "running";
  const places = input.places.slice(0, LIMITS.quickRepickMax);
  const d = decideOpen({
    planId: input.plan.id,
    organiserId: input.plan.organiserId,
    people: input.people,
    options: places,
    votes: input.votes.filter((v) => v.at < endsAt),
    kind: "repick",
    atLockConfirm: true,
  });
  const score = d.ranking.map((t) => `${t.name} ${t.in}`).join(", ");
  const top = d.ranking[0];
  const current = d.ranking.find((t) => t.placeId === input.currentPlaceId);
  const keep = (line: string): QuickRepickResult => ({
    status,
    endsAt,
    placeId: input.currentPlaceId,
    changed: false,
    why: { code: "repick_tie_keep", line, ...(current ? { winner: current } : {}) },
  });
  if (!top || top.in === 0) return keep("Quick re-pick: nobody said In, so the plan stays as it is.");
  if (current && current.in === top.in) {
    return keep(`Quick re-pick: a tie, ${top.in} In each. ${current.name} stays.`);
  }
  const winnerId = d.placeId ?? top.placeId;
  const winner = d.ranking.find((t) => t.placeId === winnerId) ?? top;
  return {
    status,
    endsAt,
    placeId: winner.placeId,
    changed: winner.placeId !== input.currentPlaceId,
    why: { code: "repick_vote", line: `Quick re-pick: ${score}.`, winner, ...(current && current !== winner ? { runnerUp: current } : {}) },
  };
}

// ---------------------------------------------------------------------------
// Helper and head count
// ---------------------------------------------------------------------------

/**
 * K9's helper: reachable members who are in, oldest first, never the
 * organiser or the current co-organiser. Guests are never asked.
 */
export function helperCandidates(plan: Plan, people: Person[]): Person[] {
  return people
    .filter((p) => p.kind === "member" && p.in && p.reachable && p.id !== plan.organiserId && p.id !== plan.coOrganiserId)
    .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
}

/**
 * The head-count rule (the only one): after a table is asked for, a change of
 * 1 is never sent (the venue is told on arrival); a change of 2 or more goes
 * to the venue after one tap. A hold confirms with no new tap only within 1.
 */
export function headCountChange(onSheet: number, now: number): {
  send: "nothing" | "tell_on_arrival" | "after_one_tap";
  holdMayAutoConfirm: boolean;
} {
  const d = Math.abs(now - onSheet);
  return {
    send: d === 0 ? "nothing" : d < LIMITS.headCountSendFrom ? "tell_on_arrival" : "after_one_tap",
    holdMayAutoConfirm: d < LIMITS.headCountSendFrom,
  };
}

/** People who can pick or vote (members and light guests who are in). */
export { voters };
