/**
 * Types for the huddle engine v2: the group loop of `docs/product/04-group-decision.md`
 * (G0, 2 Dec 2026) and `plan/12` sections 1.0 to 1.9.
 *
 * Times are epoch milliseconds. Every time rule is in `ktable.ts`.
 */

import type { EpochMs, PlaceId } from "../types.js";

export type PersonId = string;

/** Simple mode is the default (decision 36); the open vote runs after "More options". */
export type Mode = "simple" | "open";

/** A pick_place (default), B pick_time, C pick_both, D rsvp. */
export type Shape = "pick_place" | "pick_time" | "pick_both" | "rsvp";

export type PlanState =
  | "draft"
  | "open"
  | "locked"
  | "booking"
  | "booked"
  | "happened"
  | "cancelled"
  | "expired";

export type LockReason =
  | "early_agree"
  | "deadline"
  | "default_pick"
  | "organiser_pick"
  | "concierge_pick"
  | "outside"
  | "repick_swap"
  | "repick_vote";

/**
 * Who someone is in a plan. A named guest counts for the head count only.
 * `reachable`: a member (push), or a light guest who took WhatsApp updates.
 */
export interface Person {
  id: PersonId;
  kind: "member" | "light_guest" | "named_guest";
  /** First name, shown in "why" lines. Made-up names in tests only. */
  name: string;
  in: boolean;
  reachable: boolean;
  joinedAt: EpochMs;
  /** True when the person gave a start area (needed for the shorter-trip step). */
  hasStartArea?: boolean;
}

/** One place on the plan's list. */
export interface Option {
  placeId: PlaceId;
  name: string;
  /**
   * The fit score (0 to 1) from the caller: orders options, breaks ties, and
   * chooses when nobody voted. Never decides on its own when people voted.
   */
  fit: number;
  /** Breaks a profile limit, the hours or the head count (step 1). Can never win or be kept. */
  breaksLimit?: boolean;
  /** Travel minutes per person, for people with a start area. */
  travelMinutes?: Record<PersonId, number>;
  /** Who added it: a person, or the concierge. */
  addedBy?: PersonId | "concierge";
  addedAt?: EpochMs;
}

/** A stored vote value. `love` is kept in the type and counts as In; the app never offers it. */
export type VoteValue = "in" | "maybe" | "pass" | "love";

/** `pick` in Simple mode, `vote` in the open vote, `repick` in a quick re-pick. */
export type VoteKind = "pick" | "vote" | "repick";

export interface Vote {
  personId: PersonId;
  placeId: PlaceId;
  value: VoteValue;
  kind: VoteKind;
  at: EpochMs;
}

/** A Can't, separate from the vote. One per person per plan. */
export interface Cant {
  personId: PersonId;
  placeId: PlaceId;
  /** A member's Can't removes the place; a light guest's does not. */
  source: "member" | "guest";
  at: EpochMs;
  /** When the organiser chose "remove" on this place, if they did. Orders the removal in the queue. */
  removedAt?: EpochMs;
}

/** The organiser's answer to a tapped Can't on a place. */
export type CantOverride = "keep" | "remove";

export interface Slot {
  id: string;
  start: EpochMs;
}

export interface Plan {
  id: string;
  mode: Mode;
  shape: Shape;
  state: PlanState;
  organiserId: PersonId;
  coOrganiserId?: PersonId;
  createdAt: EpochMs;
  sharedAt?: EpochMs;
  /** The table time (the fixed time on shapes A and D; the winning slot on B and C). */
  tableTime: EpochMs;
  utcOffsetMin: number;
  /** The organiser changed the cutoff. Otherwise K1 applies. */
  cutoffOverride?: EpochMs;
  /** Set by hand; otherwise everyone who is in. */
  headCountOverride?: number;
  lockedAt?: EpochMs;
  lockReason?: LockReason;
  lockedPlaceId?: PlaceId;
  /** Re-pick asks on (the organiser can turn them off). Default on. */
  repickAsksOn?: boolean;
  /** Simple mode's "Suggest another" link, off unless the organiser turns it on. */
  suggestAnotherOn?: boolean;
  /** A quick re-pick has already run on this plan. */
  quickRepickUsed?: boolean;
}

/** A step of the winner rule, or the reason a non-vote decision was made. */
export type WhyCode =
  // Simple mode
  | "most_picks"
  | "tie_organiser_pick"
  | "tie_fit"
  | "no_picks_default"
  | "concierge_pick"
  // The open vote (04 step 7)
  | "most_in"
  | "fewest_pass"
  | "most_maybe"
  | "shorter_trip"
  | "fit_score"
  | "organiser_tiebreak"
  | "coin_flip"
  | "guard"
  | "no_votes"
  | "everyone_passed"
  // Locks that are not a count
  | "organiser_pick"
  | "outside"
  // After the lock
  | "repick_swap"
  | "repick_vote"
  | "repick_tie_keep"
  | "next_after_decline"
  // Slots
  | "slot_most_in"
  | "slot_tie_earlier";

export interface PlaceTally {
  placeId: PlaceId;
  name: string;
  in: number;
  maybe: number;
  pass: number;
  /** People who voted on this place at all (In, Maybe or Pass). */
  voters: number;
  /** Simple mode: picks. */
  picks: number;
  /** Member Can'ts on the place (a count, never who). */
  cants: number;
  guestCants: number;
}

/** Why a place won: the step that decided, the counts behind it, and one line for the card. */
export interface Why {
  code: WhyCode;
  /** One plain line for the decided card. Never empty. */
  line: string;
  winner?: PlaceTally;
  /** The place that came closest, when one exists. */
  runnerUp?: PlaceTally;
  /** A place the guard stopped. */
  guarded?: PlaceTally;
  /** Can'ts the organiser overrode on the winner. */
  cantsOverridden?: number;
}

export type DecisionStatus =
  /** A winner exists. */
  | "decided"
  /** The organiser must choose (a tie at step 7 before K2, or nobody voted). The leader stands. */
  | "needs_organiser"
  /** Every option breaks a limit or is removed: Tilly offers 2 new options. */
  | "nothing_passes";

export interface Decision {
  status: DecisionStatus;
  /** The leader, or the winner. Undefined only when nothing passes. */
  placeId?: PlaceId;
  why: Why;
  /** Places that can still win, best first (the winner first). */
  ranking: PlaceTally[];
  /** Places removed at step 1, with the reason. */
  removed: { placeId: PlaceId; reason: "limit" | "cant" }[];
  /** Notes for the organiser only (for example a Can't past the floor). */
  organiserNotes: string[];
}
