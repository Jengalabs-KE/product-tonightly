/**
 * The winner rules of `docs/product/04-group-decision.md` step 7, as pure functions.
 *
 * Simple mode: most picks; a tie to the organiser's pick, then the fit score;
 * nobody picked: the first option stands and the organiser is asked.
 *
 * The open vote (GD-8): step 1 removes places that break a limit or were removed
 * by a Can't; then most In; fewest Pass; most Maybe; the shorter trip for whoever
 * travels furthest; the fit score; the organiser (a seeded coin flip at K2).
 * The guard: a place cannot win if more than half of those who voted on it
 * passed, while another place is still in.
 */

import type { PlaceId } from "../types.js";
import { hashString } from "../util.js";
import { LIMITS } from "./ktable.js";
import type {
  Cant,
  CantOverride,
  Decision,
  Option,
  Person,
  PersonId,
  PlaceTally,
  Vote,
  VoteKind,
  Why,
  WhyCode,
} from "./types.js";

// ---------------------------------------------------------------------------
// Counting
// ---------------------------------------------------------------------------

/** People who are in and can vote or pick (named guests count for the head count only). */
export function voters(people: Person[]): Person[] {
  return people.filter((p) => p.in && p.kind !== "named_guest");
}

/**
 * The latest vote of each person on each place, of one kind, from people who
 * are in and can vote, on places in `placeIds`. Silence is simply no entry.
 */
export function latestVotes(votes: Vote[], kind: VoteKind, people: Person[], placeIds: PlaceId[]): Vote[] {
  const can = new Set(voters(people).map((p) => p.id));
  const places = new Set(placeIds);
  const latest = new Map<string, Vote>();
  for (const v of votes) {
    if (v.kind !== kind || !can.has(v.personId) || !places.has(v.placeId)) continue;
    if (v.value !== "in" && v.value !== "maybe" && v.value !== "pass" && v.value !== "love") continue;
    const key = `${v.personId}\u0000${v.placeId}`;
    const prev = latest.get(key);
    if (!prev || v.at >= prev.at) latest.set(key, v);
  }
  return [...latest.values()];
}

/** Simple mode: one pick per person, their latest `in` pick. */
export function latestPicks(votes: Vote[], people: Person[], placeIds: PlaceId[]): Map<PersonId, PlaceId> {
  const can = new Set(voters(people).map((p) => p.id));
  const places = new Set(placeIds);
  const out = new Map<PersonId, { placeId: PlaceId; at: number }>();
  for (const v of votes) {
    if (v.kind !== "pick" || v.value !== "in" || !can.has(v.personId) || !places.has(v.placeId)) continue;
    const prev = out.get(v.personId);
    if (!prev || v.at >= prev.at) out.set(v.personId, { placeId: v.placeId, at: v.at });
  }
  return new Map([...out].map(([k, v]) => [k, v.placeId]));
}

/**
 * The votes the open vote counts (04 step 5, "Picks are never dropped"): each
 * person's latest `vote`s, plus their Simple-mode pick as one In on that place
 * until they vote on that place. One In per person per place.
 */
export function votesWithPicks(votes: Vote[], people: Person[], placeIds: PlaceId[]): Vote[] {
  const real = latestVotes(votes, "vote", people, placeIds);
  const have = new Set(real.map((v) => `${v.personId}\u0000${v.placeId}`));
  const picks = latestPicks(votes, people, placeIds);
  const out = [...real];
  for (const [personId, placeId] of picks) {
    if (have.has(`${personId}\u0000${placeId}`)) continue;
    const src = votes.filter((v) => v.kind === "pick" && v.personId === personId && v.placeId === placeId).sort((a, b) => b.at - a.at)[0];
    out.push({ personId, placeId, value: "in", kind: "vote", at: src?.at ?? 0 });
  }
  return out;
}

function emptyTally(o: Option): PlaceTally {
  return { placeId: o.placeId, name: o.name, in: 0, maybe: 0, pass: 0, voters: 0, picks: 0, cants: 0, guestCants: 0 };
}

/** Counts per place. A stored Love counts as In. */
export function tally(options: Option[], votes: Vote[]): Map<PlaceId, PlaceTally> {
  const out = new Map(options.map((o) => [o.placeId, emptyTally(o)]));
  for (const v of votes) {
    const t = out.get(v.placeId);
    if (!t) continue;
    t.voters++;
    if (v.value === "in" || v.value === "love") t.in++;
    else if (v.value === "maybe") t.maybe++;
    else if (v.value === "pass") t.pass++;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Step 1: limits and Can'ts
// ---------------------------------------------------------------------------

export interface CantResult {
  /** Places still in, in list order. */
  inList: Option[];
  removed: { placeId: PlaceId; reason: "limit" | "cant" }[];
  /** Member and guest Can't counts per place (counts only, never who). */
  counts: Map<PlaceId, { member: number; guest: number }>;
  /** Member and guest Can'ts the organiser overrode with "keep", per place. */
  overridden: Map<PlaceId, number>;
  organiserNotes: string[];
}

/**
 * Step 1 of the winner rule. Places that break a profile limit are removed and
 * can never be kept. A member's Can't removes the place unless the organiser
 * chose "keep"; a guest's Can't only flags it, unless the organiser chose
 * "remove". Can'ts never take the list below the floor of 2; past it, a Can't
 * becomes a note to the organiser. One Can't per person per plan (their latest).
 */
export function applyStep1(
  options: Option[],
  cants: Cant[],
  people: Person[],
  overrides: Partial<Record<PlaceId, CantOverride>> = {},
): CantResult {
  const removed: CantResult["removed"] = [];
  const organiserNotes: string[] = [];
  let inList = options.filter((o) => {
    if (o.breaksLimit) removed.push({ placeId: o.placeId, reason: "limit" });
    return !o.breaksLimit;
  });

  const inIds = new Set(people.filter((p) => p.in).map((p) => p.id));
  const latest = new Map<PersonId, Cant>();
  for (const c of cants) {
    if (!inIds.has(c.personId)) continue;
    const prev = latest.get(c.personId);
    if (!prev || c.at >= prev.at) latest.set(c.personId, c);
  }

  const counts = new Map<PlaceId, { member: number; guest: number }>();
  // When a place would come off the list: its first member Can't, or the organiser's Remove,
  // whichever is first. A guest flag alone never moves a place earlier in the queue.
  const firstAt = new Map<PlaceId, number>();
  const guestAt = new Map<PlaceId, number>();
  for (const c of latest.values()) {
    const n = counts.get(c.placeId) ?? { member: 0, guest: 0 };
    if (c.source === "member") {
      n.member++;
      firstAt.set(c.placeId, Math.min(firstAt.get(c.placeId) ?? Infinity, c.at));
    } else {
      n.guest++;
      guestAt.set(c.placeId, Math.min(guestAt.get(c.placeId) ?? Infinity, c.at));
    }
    counts.set(c.placeId, n);
    if (c.removedAt != null) firstAt.set(c.placeId, Math.min(firstAt.get(c.placeId) ?? Infinity, c.removedAt));
  }
  // A "remove" with no recorded time falls back to the first guest flag.
  for (const [placeId, at] of guestAt) if (!firstAt.has(placeId)) firstAt.set(placeId, at);

  const overridden = new Map<PlaceId, number>();
  // Removals in the order the place's removal time arrived, so the floor is fair to time.
  const order = [...counts.keys()].sort((a, b) => (firstAt.get(a) ?? 0) - (firstAt.get(b) ?? 0) || a.localeCompare(b));
  for (const placeId of order) {
    const n = counts.get(placeId);
    if (!n || !inList.some((o) => o.placeId === placeId)) continue;
    const choice = overrides[placeId];
    const removes = choice === "remove" || (choice !== "keep" && n.member > 0);
    if (choice === "keep" && n.member + n.guest > 0) overridden.set(placeId, n.member + n.guest);
    if (!removes) continue;
    if (inList.length <= LIMITS.cantFloor) {
      const name = options.find((o) => o.placeId === placeId)?.name ?? placeId;
      organiserNotes.push(`Someone can't do ${name}, but the list is already at ${LIMITS.cantFloor} places, so it stays.`);
      continue;
    }
    inList = inList.filter((o) => o.placeId !== placeId);
    removed.push({ placeId, reason: "cant" });
  }
  return { inList, removed, counts, overridden, organiserNotes };
}

// ---------------------------------------------------------------------------
// Lines
// ---------------------------------------------------------------------------

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

function cantLine(organiserName: string, n: number): string {
  return `${organiserName} kept this place although ${n} ${plural(n, "person", "people")} said they can't.`;
}

function withCants(why: Why, organiserName: string, overridden: Map<PlaceId, number>): Why {
  const n = why.winner ? overridden.get(why.winner.placeId) ?? 0 : 0;
  if (n <= 0) return why;
  return { ...why, line: `${why.line} ${cantLine(organiserName, n)}`, cantsOverridden: n };
}

// ---------------------------------------------------------------------------
// Simple mode
// ---------------------------------------------------------------------------

export interface SimpleInput {
  planId: string;
  organiserId: PersonId;
  people: Person[];
  /** The 2 or 3 options, in the order shown. */
  options: Option[];
  /** Picks: votes of kind `pick` with value `in`. Anything else is ignored. */
  votes: Vote[];
}

/**
 * Simple mode's rule: the option with the most picks; a tie goes to the
 * organiser's pick, then the better fit score. Nobody picked: the first option
 * stands and the organiser is asked (it locks at K2). If every option breaks a
 * profile limit, nothing passes and Tilly offers 2 new options; Simple mode
 * never opens a vote by itself.
 */
export function decideSimple(input: SimpleInput): Decision {
  const organiser = input.people.find((p) => p.id === input.organiserId);
  const orgName = organiser?.name ?? "The organiser";
  const step1 = applyStep1(input.options, [], input.people);
  const list = step1.inList;
  const removed = step1.removed;
  if (list.length === 0) {
    return {
      status: "nothing_passes",
      why: { code: "no_picks_default", line: "None of these places works for everyone. Plansy will offer 2 new options." },
      ranking: [],
      removed,
      organiserNotes: [],
    };
  }

  const picks = latestPicks(input.votes, input.people, list.map((o) => o.placeId));
  const tallies = new Map(list.map((o) => [o.placeId, emptyTally(o)]));
  for (const placeId of picks.values()) {
    const t = tallies.get(placeId);
    if (t) {
      t.picks++;
      t.in++;
      t.voters++;
    }
  }
  const index = new Map(list.map((o, i) => [o.placeId, i]));
  const fit = new Map(list.map((o) => [o.placeId, o.fit]));
  const organiserPick = picks.get(input.organiserId);
  const total = voters(input.people).length;

  const ranked = [...tallies.values()].sort(
    (a, b) =>
      b.picks - a.picks ||
      Number(b.placeId === organiserPick) - Number(a.placeId === organiserPick) ||
      (fit.get(b.placeId) ?? 0) - (fit.get(a.placeId) ?? 0) ||
      (index.get(a.placeId) ?? 0) - (index.get(b.placeId) ?? 0),
  );
  const [first, second] = ranked;
  if (!first) throw new Error("unreachable: list is not empty");

  if (picks.size === 0) {
    const leader = tallies.get(list[0]!.placeId)!;
    return {
      status: "needs_organiser",
      placeId: leader.placeId,
      why: {
        code: "no_picks_default",
        line: `Nobody has picked yet, so the first option, ${leader.name}, stands. ${orgName} is asked to confirm.`,
        winner: leader,
      },
      ranking: [leader, ...ranked.filter((t) => t !== leader)],
      removed,
      organiserNotes: [],
    };
  }

  let why: Why;
  if (!second || first.picks > second.picks) {
    why = {
      code: "most_picks",
      line: `${first.name} won. ${first.picks} of ${total} picked it.`,
      winner: first,
      ...(second ? { runnerUp: second } : {}),
    };
  } else if (first.placeId === organiserPick) {
    why = {
      code: "tie_organiser_pick",
      line: `A tie, ${first.picks} each. ${orgName}'s pick, ${first.name}, stands.`,
      winner: first,
      runnerUp: second,
    };
  } else {
    why = {
      code: "tie_fit",
      line: `A tie, ${first.picks} each. ${first.name} fits the group a little better.`,
      winner: first,
      runnerUp: second,
    };
  }
  return { status: "decided", placeId: first.placeId, why, ranking: ranked, removed, organiserNotes: [] };
}

/** "Let Tilly pick": an RSVP plan (shape D) locked on the concierge's one place by the organiser's tap. */
export function conciergePickWhy(option: Option, organiserName: string): Why {
  return {
    code: "concierge_pick",
    line: `Plansy's pick, confirmed by ${organiserName}.`,
    winner: emptyTally(option),
  };
}

// ---------------------------------------------------------------------------
// The open vote
// ---------------------------------------------------------------------------

export interface OpenInput {
  planId: string;
  organiserId: PersonId;
  people: Person[];
  /** Up to 6 places, in list order. */
  options: Option[];
  votes: Vote[];
  cants?: Cant[];
  overrides?: Partial<Record<PlaceId, CantOverride>>;
  /** K2 has passed: a full tie is settled by a seeded coin flip instead of asking the organiser. */
  atLockConfirm?: boolean;
  /** Vote kind to count. Default `vote`. */
  kind?: VoteKind;
}

type Step = "most_in" | "fewest_pass" | "most_maybe" | "shorter_trip" | "fit_score";

/** Longest trip among people with a start area; undefined when fewer than 2 are known. */
function longestTrip(o: Option, known: PersonId[]): number | undefined {
  const times = known.map((id) => o.travelMinutes?.[id]).filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t >= 0);
  return times.length >= 2 ? Math.max(...times) : undefined;
}

/** Compare two places by steps 2 to 6. Negative when `a` ranks first. Returns the deciding step. */
function compareOpen(
  a: PlaceTally,
  b: PlaceTally,
  ctx: { option: Map<PlaceId, Option>; known: PersonId[] },
): { d: number; step?: Step } {
  if (a.in !== b.in) return { d: b.in - a.in, step: "most_in" };
  if (a.pass !== b.pass) return { d: a.pass - b.pass, step: "fewest_pass" };
  if (a.maybe !== b.maybe) return { d: b.maybe - a.maybe, step: "most_maybe" };
  if (ctx.known.length >= 2) {
    const ta = longestTrip(ctx.option.get(a.placeId)!, ctx.known);
    const tb = longestTrip(ctx.option.get(b.placeId)!, ctx.known);
    if (ta !== undefined && tb !== undefined && ta !== tb) return { d: ta - tb, step: "shorter_trip" };
  }
  const fa = ctx.option.get(a.placeId)?.fit ?? 0;
  const fb = ctx.option.get(b.placeId)?.fit ?? 0;
  if (fa !== fb) return { d: fb - fa, step: "fit_score" };
  return { d: 0 };
}

function guarded(t: PlaceTally): boolean {
  return t.voters > 0 && t.pass > t.voters / 2;
}

/** The open vote's winner rule (04 step 7), with the `why`. */
export function decideOpen(input: OpenInput): Decision {
  const organiser = input.people.find((p) => p.id === input.organiserId);
  const orgName = organiser?.name ?? "The organiser";
  const step1 = applyStep1(input.options, input.cants ?? [], input.people, input.overrides);
  const list = step1.inList;
  if (list.length === 0) {
    return {
      status: "nothing_passes",
      why: { code: "no_votes", line: "Nothing on the list works for everyone. Plansy will offer 2 new places." },
      ranking: [],
      removed: step1.removed,
      organiserNotes: step1.organiserNotes,
    };
  }

  const listIds = list.map((o) => o.placeId);
  const kind = input.kind ?? "vote";
  const counted = kind === "vote" ? votesWithPicks(input.votes, input.people, listIds) : latestVotes(input.votes, kind, input.people, listIds);
  const tallies = tally(list, counted);
  for (const [placeId, n] of step1.counts) {
    const t = tallies.get(placeId);
    if (t) {
      t.cants = n.member;
      t.guestCants = n.guest;
    }
  }
  const option = new Map(list.map((o) => [o.placeId, o]));
  const index = new Map(list.map((o, i) => [o.placeId, i]));
  const known = voters(input.people).filter((p) => p.hasStartArea).map((p) => p.id);
  const ctx = { option, known };
  const all = [...tallies.values()];
  const byRule = (a: PlaceTally, b: PlaceTally) =>
    compareOpen(a, b, ctx).d || (index.get(a.placeId) ?? 0) - (index.get(b.placeId) ?? 0);

  const base = { removed: step1.removed, organiserNotes: step1.organiserNotes };
  const total = voters(input.people).length;

  // No votes at all: the fit score chooses; the organiser is asked (T4).
  if (counted.length === 0) {
    const ranked = [...all].sort(
      (a, b) => (option.get(b.placeId)?.fit ?? 0) - (option.get(a.placeId)?.fit ?? 0) || (index.get(a.placeId) ?? 0) - (index.get(b.placeId) ?? 0),
    );
    const first = ranked[0]!;
    return {
      ...base,
      status: "needs_organiser",
      placeId: first.placeId,
      ranking: ranked,
      why: withCants(
        {
          code: "no_votes",
          line: "Nobody voted, so this is Plansy's best fit for the group.",
          winner: first,
          ...(ranked[1] ? { runnerUp: ranked[1] } : {}),
        },
        orgName,
        step1.overridden,
      ),
    };
  }

  // The guard: only while another place is still in.
  const free = all.filter((t) => !guarded(t));
  // Everyone who voted passed on every place: no winner (04 "Everyone passes on everything").
  if (free.length === 0 && all.every((t) => t.in === 0)) {
    return {
      ...base,
      status: "nothing_passes",
      why: {
        code: "everyone_passed",
        line: "Everyone passed on every place. Plansy will offer 2 new places, or the organiser can just pick.",
      },
      ranking: [...all].sort(byRule),
      organiserNotes: step1.organiserNotes,
      removed: step1.removed,
    };
  }
  const candidates = free.length > 0 ? free : all;
  const ranked = [...candidates].sort(byRule);
  const rest = all.filter((t) => !candidates.includes(t)).sort(byRule);
  const first = ranked[0]!;
  const second = ranked[1];
  const plainTop = [...all].sort(byRule)[0]!;

  // Step 7: a full tie on steps 2 to 6.
  if (second && compareOpen(first, second, ctx).d === 0) {
    const tied = ranked.filter((t) => compareOpen(first, t, ctx).d === 0);
    if (!input.atLockConfirm) {
      return {
        ...base,
        status: "needs_organiser",
        placeId: first.placeId,
        ranking: [...ranked, ...rest],
        why: withCants(
          {
            code: "organiser_tiebreak",
            line: `A full tie between ${tied.map((t) => t.name).join(" and ")}. ${orgName} picks.`,
            winner: first,
            runnerUp: second,
          },
          orgName,
          step1.overridden,
        ),
      };
    }
    const seed = hashString(`${input.planId}|${tied.map((t) => t.placeId).sort().join("|")}`);
    const pick = tied[seed % tied.length]!;
    const order = [pick, ...ranked.filter((t) => t !== pick)];
    return {
      ...base,
      status: "decided",
      placeId: pick.placeId,
      ranking: [...order, ...rest],
      why: withCants(
        {
          code: "coin_flip",
          line: `A full tie and no pick from ${orgName}, so Plansy flipped a coin: ${pick.name}.`,
          winner: pick,
          runnerUp: order[1]!,
        },
        orgName,
        step1.overridden,
      ),
    };
  }

  let why: Why;
  if (plainTop !== first && guarded(plainTop)) {
    why = {
      code: "guard",
      line: `${plainTop.name} had the most In, but more than half of those who voted on it passed. ${first.name} won.`,
      winner: first,
      guarded: plainTop,
      ...(second ? { runnerUp: second } : {}),
    };
  } else {
    const step: Step = second ? compareOpen(first, second, ctx).step ?? "fit_score" : "most_in";
    why = openLine(step, first, second, total);
  }
  return {
    ...base,
    status: "decided",
    placeId: first.placeId,
    ranking: [...ranked, ...rest],
    why: withCants(why, orgName, step1.overridden),
  };
}

function passText(n: number): string {
  return n === 0 ? "nobody passed" : `${n} passed`;
}

function openLine(step: Step, w: PlaceTally, r: PlaceTally | undefined, total: number): Why {
  const extra = r ? { runnerUp: r } : {};
  const lines: Record<Step, string> = {
    most_in: `${w.name} won. ${w.in} of ${total} said In, ${passText(w.pass)}.`,
    fewest_pass: `${w.in} In each. ${w.name} won because fewer people passed.`,
    most_maybe:
      w.pass === 0
        ? `${w.in} In each, nobody passed. ${w.name} won with more Maybes.`
        : `${w.in} In and ${w.pass} Pass each. ${w.name} won with more Maybes.`,
    shorter_trip: `A tie. ${w.name} is the shorter trip for whoever travels furthest.`,
    fit_score: `A tie. ${w.name} fits the group's taste a little better and is easier to book.`,
  };
  const code: WhyCode = step;
  return { code, line: lines[step], winner: w, ...extra };
}
