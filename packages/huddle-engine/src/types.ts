/**
 * Core types for the huddle engine.
 *
 * Times are Unix epoch milliseconds. Money is a plain number in the plan's
 * local currency (KES in Nairobi). Travel is in minutes.
 */

export type MemberId = string;
export type PlaceId = string;
export type CrewId = string;
export type PlanId = string;
export type EpochMs = number;

/** A closed-open time range [start, end) in epoch ms. */
export interface TimeRange {
  start: EpochMs;
  end: EpochMs;
}

/** Diet and faith rules from the profile (feature A5). */
export type Diet =
  | "vegan"
  | "vegetarian"
  | "pescatarian"
  | "jain"
  | "hindu_vegetarian"
  | "halal"
  | "kosher"
  | "no_pork"
  | "no_alcohol";

/** Allergens we filter on. Free strings are allowed for rarer ones. */
export type Allergen =
  | "peanut"
  | "tree_nut"
  | "gluten"
  | "dairy"
  | "egg"
  | "fish"
  | "shellfish"
  | "soy"
  | "sesame"
  | (string & {});

/** Feature name to weight. Weights are in [-1, 1]; negative means dislike. */
export type TasteVector = Record<string, number>;

/** A person in a crew, with the profile and private plan settings the engine needs. */
export interface Member {
  id: MemberId;
  /** When the member joined the plan. Used for organiser hand-over. */
  joinedAt: EpochMs;
  diets: Diet[];
  allergies: Allergen[];
  /** Private budget per head. `usual` is everyday spend, `cap` is the hard limit for this plan. */
  budget?: { usual?: number; cap?: number };
  /** Start area id (area level, never an exact address). Travel minutes are looked up per place. */
  startArea?: string;
  taste: TasteVector;
  /** True only if the member has said themselves that they are under 18. Missing is no answer, and rules nothing out. */
  under18?: boolean;
  /** Place tags this member does not want tonight, for example "club" or "alcohol". */
  notTonight?: string[];
  /** Area ids this member cannot travel to. A hard limit: a place in one of them cannot win. */
  cantTravelTo?: string[];
}

/** A crew is a saved group of people. */
export interface Crew {
  id: CrewId;
  memberIds: MemberId[];
}

export type Occasion =
  | "breakfast"
  | "brunch"
  | "lunch"
  | "dinner"
  | "munchies"
  | "drinks"
  | "coffee"
  | "night_out"
  | "event"
  | "party"
  | "date"
  | "birthday"
  | "team_outing";

/** A member's answer to "does this time work for you?". */
export type TimeAnswer =
  | { kind: "works" }
  | { kind: "custom"; ranges: TimeRange[] }
  | { kind: "cant"; at: EpochMs };

/** A group plan for one occasion. */
export interface Plan {
  id: PlanId;
  crewId?: CrewId;
  organiserId: MemberId;
  occasion: Occasion;
  createdAt: EpochMs;
  /** The organiser's suggested window. */
  suggestedWindow: TimeRange;
  /** The window the organiser confirmed (or the app took after 2 hours). */
  agreedWindow?: TimeRange;
  /** Decide-by time. If missing, the default deadline rule applies. */
  deadline?: EpochMs;
  /** True once the one-off 30-minute extension has been used. */
  extended?: boolean;
  /** Member id to their answer. Members with no entry have not answered yet. */
  answers: Record<MemberId, TimeAnswer>;
  /** Everyone invited to the plan (crew members plus extra people and web guests). */
  memberIds: MemberId[];
  /** Invited, and never said they are in. A vote, a pitch or a time answer also ends this. */
  unanswered?: MemberId[];
  /** Organiser setting: raise the pitch limit, at most 5. */
  pitchLimitOverride?: number;
  /** Organiser setting: concierge picks on (default true). */
  conciergePicks?: boolean;
  /** The place this crew picked last time, for the variety penalty. */
  lastWinnerPlaceId?: PlaceId;
  /** City and occasion pick the scoring weights. */
  city?: string;
}

/** Where a pitch came from. */
export type PitchSource =
  | "search"
  | "feed"
  | "favourites"
  | "right_now"
  | "collection"
  | "events"
  | "link"
  | "concierge";

export const CONCIERGE = "concierge" as const;
export type PitcherId = MemberId | typeof CONCIERGE;

/** A place suggested into a plan. */
export interface Pitch {
  id: string;
  placeId: PlaceId;
  by: PitcherId;
  source: PitchSource;
  at: EpochMs;
  /** Concierge picks carry a one-line reason. */
  reason?: string;
  /**
   * A person's pitch with no member behind it: a guest on the plan link. It counts like anyone's
   * pitch, Tilly's picks on or off, so its hard limits are always checked.
   */
  guest?: boolean;
}

/** Vote values from the product spec. */
export type VoteValue = "love" | "yes" | "fine" | "no";

/** Brand words for the same scale: In = yes, Maybe = fine, Pass = no, plus Love. */
export type HuddleWord = "love" | "in" | "maybe" | "pass";

export interface Vote {
  memberId: MemberId;
  placeId: PlaceId;
  value: VoteValue;
  at: EpochMs;
}

/** Swipe mode: right Yes, left No, up Love, tap Fine. */
export type SwipeDirection = "right" | "left" | "up" | "tap";

export interface Swipe {
  memberId: MemberId;
  placeId: PlaceId;
  direction: SwipeDirection;
  at: EpochMs;
}

export type Bookability = "instant" | "whatsapp_fast" | "call" | "walkin_queue" | "unknown";

/** What the engine knows about a candidate place (or event). */
export interface Place {
  id: PlaceId;
  name: string;
  tags: string[];
  /** Taste features. If missing, each tag counts as a feature with weight 1. */
  features?: TasteVector;
  /** Typical price per head. For events: ticket price plus typical spend. */
  pricePerHead?: number;
  /** Known opening times. Missing means unknown. An empty array means closed. */
  opening?: TimeRange[];
  /** The opening times are old: open by them is only likely, so it is listed as not confirmed. Closed by them still counts. */
  openingStale?: boolean;
  /** Largest party the place can take. Missing means unknown. */
  capacity?: number;
  /** 18+ only. Missing means no age rule known. */
  adultsOnly?: boolean;
  /** Per diet: true = supported, false = not supported, missing = unknown. */
  diets?: Partial<Record<Diet, boolean>>;
  /** Per allergen: true = safe options, false = not safe, missing = unknown. */
  allergenSafe?: Partial<Record<Allergen, boolean>>;
  /** Area the place is in. Missing means unknown, so a "can't travel to" limit is listed as not confirmed. */
  areaId?: string;
  quality?: QualityInput;
  bookability?: Bookability;
  /** Member id to travel minutes from their start area at the plan time. */
  travelMinutes?: Record<MemberId, number | undefined>;
  /** When the place data was last checked. Used for the freshness factor. */
  lastCheckedAt?: EpochMs;
}

/** Inputs for the quality score. Ratings are on a 0 to 5 scale and already trust-weighted. */
export interface QualityInput {
  /** Our own reviews. */
  rating?: number;
  count?: number;
  /** Ratings from the members' friends (count double). */
  friendRating?: number;
  friendCount?: number;
  /** Third-party ratings, used only when the data plan allows it for this market. */
  thirdPartyRating?: number;
  thirdPartyCount?: number;
  thirdPartyAllowed?: boolean;
}

/** Kinds of hard limit. */
export type ConstraintKind =
  | "hours"
  | "diet"
  | "allergy"
  | "not_tonight"
  | "budget"
  | "capacity"
  | "age"
  | "area";

/**
 * One hard-limit outcome for a place.
 * `memberIds` is for the server only. Never show it to the group: the spec says
 * nobody sees anyone else's private needs. Use `publicText` in the app.
 */
export interface Constraint {
  kind: ConstraintKind;
  status: "fail" | "unknown";
  /** Which diet, allergen or tag, if any. */
  detail?: string;
  memberIds: MemberId[];
  /** Plain words that name no person. */
  publicText: string;
}

/** Per-member score parts for one place. */
export interface MemberScore {
  memberId: MemberId;
  vote?: VoteValue;
  V: number;
  T: number;
  R: number;
  B: number;
  /** This person gave a budget and the place's price is known, so B says whether it fits theirs. */
  budgetGiven?: true;
  /** Fairness weight used in the mean (1 + credit). */
  weight: number;
  u: number;
  travelMinutes: number;
}

/** Everything that made up a place's group score, so the app can explain it. */
export interface ScoreParts {
  meanU: number;
  minU: number;
  fairnessTravel: number;
  quality: number;
  /** Freshness factor already applied inside `quality`. */
  freshness: number;
  bookability: number;
  penalties: {
    extraNos: number;
    unconfirmedData: number;
    repeatWinner: number;
    total: number;
  };
  /** Weighted parts before penalties, as added into the total. */
  weighted: {
    meanU: number;
    minU: number;
    fairnessTravel: number;
    quality: number;
    bookability: number;
  };
  total: number;
}

export interface VoteCounts {
  love: number;
  yes: number;
  fine: number;
  no: number;
  none: number;
}

export interface PlaceScore {
  placeId: PlaceId;
  name: string;
  /** Passes every hard filter. */
  eligible: boolean;
  /** More than a third of "in" members said No. */
  vetoed: boolean;
  /** Can win: eligible and not vetoed. */
  canWin: boolean;
  score: number;
  parts: ScoreParts;
  members: MemberScore[];
  votes: VoteCounts;
  /** `known`: every member's own travel time was given. Otherwise a stand-in filled the gaps: never say it to people. */
  travel: { average: number; longest: number; known: boolean };
  failures: Constraint[];
  unknowns: Constraint[];
  /** Who pitched it (for tie-break 5). */
  pitchedBy: PitcherId[];
  /** A limit-only guest's cap is below the price (the place may still pass within the margin). Never says whose. */
  guestOverBudget?: true;
}

export type TieBreakStep =
  | "min_u"
  | "fewer_nos"
  | "shorter_longest_travel"
  | "bookability"
  | "pitcher_fairness"
  | "coin_flip";

export interface TieInfo {
  /** The two places that were within the tie margin. */
  placeIds: [PlaceId, PlaceId];
  decidedBy: TieBreakStep;
  /** Shown only for a coin flip: "It was a tie, so we flipped a coin". */
  message?: string;
}

export type ResultStatus =
  | "decided"
  | "no_members"
  | "no_pitches"
  | "no_eligible"
  | "all_vetoed";

export interface Result {
  status: ResultStatus;
  winner?: PlaceScore;
  /** Places that can win, best first, then the rest (vetoed, then failing hard filters). */
  ranking: PlaceScore[];
  /** Top two reasons in plain words, never numbers. */
  reasons: string[];
  /** One sentence for the decided screen. */
  summary?: string;
  tie?: TieInfo;
  /** For no_eligible: limit kinds that block most places, in general terms. */
  blockers?: ConstraintKind[];
  /** Plain-words help when nothing could win. */
  help?: string;
  /** What to do next when nothing could win. No limit is dropped or relaxed. */
  nextAction?: "add_places" | "change_time" | "split_group";
  /** True when the organiser must confirm (lock after an extension without quorum). */
  needsOrganiserConfirm: boolean;
  inMemberIds: MemberId[];
  /**
   * In members whose profile was not passed in. Their allergies and diet could
   * not be checked, so every place carries a "not confirmed" flag. The caller
   * should load their profiles, or ask the organiser to confirm. Server only.
   */
  missingProfileIds: MemberId[];
}
