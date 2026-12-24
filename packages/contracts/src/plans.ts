import { z } from "zod";
import { PlanComing } from "./coming";
import { CurrencyCode, IsoDate, IsoTime, LatLng, TimeRange, Uuid } from "./common";
import { IDecideView } from "./i-decide";

export const Occasion = z.enum([
  "breakfast",
  "brunch",
  "lunch",
  "dinner",
  "munchies",
  "drinks",
  "coffee",
  "night_out",
  "event",
  "party",
  "date",
  "birthday",
  "team_outing",
]);

export const PlanStatus = z.enum([
  "draft",
  "gathering",
  "voting",
  "locked",
  "booking",
  "booked",
  "happened",
  "cancelled",
  "expired",
]);

export const PlanSettings = z.object({
  /** Hide who pitched each place. */
  anonymousPitches: z.boolean(),
  /** Show who voted what. Off: members see totals only. */
  openVoting: z.boolean(),
  showPitchedBy: z.boolean(),
  tillyPicks: z.boolean(),
  /** The organiser's raised pitch limit (at most 5); null means the group-size rule. */
  pitchLimit: z.number().int().min(1).max(5).nullable(),
  anyoneWithLink: z.boolean(),
  approvalNeeded: z.boolean(),
  /**
   * T39: "Hide votes until the vote closes". While the plan is open, members and guests see no counts
   * and nobody's votes; the organiser sees them. Off by default (and when left out, from an older server).
   */
  hideVotes: z.boolean().optional(),
});
export const PlanSettingsInput = PlanSettings.partial().strict();

/**
 * The group loop of plan/12 (G3). Simple mode is the default preset: 2 or 3 options, one pick each.
 * "More options" opens the vote (In / Maybe / Pass on up to 6 places). Shapes B and C (time slots)
 * exist under "More options" only; shape D is an RSVP plan, locked from the start.
 */
export const PlanMode = z.enum(["simple", "open"]);
export const PlanShape = z.enum(["pick_place", "pick_time", "pick_both", "rsvp"]);
/**
 * Presets fill the start of a Plan in one tap (docs/product/04 step 1; the three are named in
 * docs/REAPER-2026-11-30-group-loop-and-personas.md, section 1):
 *  - `dinner`: occasion Dinner, Simple mode, shape A.
 *  - `drinks`: occasion Drinks, Simple mode, shape A.
 *  - `picked`: "I've picked, who's in?": shape D (an RSVP plan on one place, locked from the start).
 *  - `simple`: Simple mode and shape A with an occasion of your own (the older plain default).
 * Anything the caller sends itself (occasion, mode, shape) wins over the preset.
 */
export const PlanPreset = z.enum(["simple", "dinner", "drinks", "picked"]);
export const LockReason = z.enum([
  "early_agree",
  "deadline",
  "default_pick",
  "organiser_pick",
  "concierge_pick",
  "outside",
  "repick_swap",
  "repick_vote",
]);
export const PlanSlot = z.object({
  id: Uuid,
  position: z.number().int(),
  startsAt: IsoTime,
  /** How many people who are in said this time works (a count, never who). */
  works: z.number().int().min(0).optional(),
});
/**
 * The card lines of the group loop. Counts and the organiser only: a line never names a friend
 * behind a Pass, a Can't, a budget or a missing reply, and a person who has not joined sees no first
 * names. `yourSay` is about the caller's own votes.
 */
export const PlanCard = z.object({
  whatChanged: z.object({ what: z.string(), summary: z.string(), at: IsoTime }).nullable(),
  waiting: z
    .object({ on: z.enum(["replies", "organiser", "venue"]), count: z.number().int().nullable(), line: z.string() })
    .nullable(),
  yourSay: z.object({ kind: z.enum(["pick", "vote"]), places: z.number().int(), line: z.string() }).nullable(),
  headCount: z.object({
    members: z.number().int(),
    lightGuests: z.number().int(),
    namedGuests: z.number().int(),
    total: z.number().int(),
    setByHand: z.boolean(),
    line: z.string(),
  }),
});
/** One place in a result: counts only, never who. */
export const PlanResultPlace = z.object({
  pitchId: Uuid,
  name: z.string(),
  in: z.number().int(),
  maybe: z.number().int(),
  pass: z.number().int(),
  picks: z.number().int(),
});
/**
 * The vote's result as it stands (ps34, plan/19 3b.3). `ready` only once everyone who is in has
 * voted or the time ended; then it carries the winner, the reason and the runner-up. `next` is what
 * happens next, and who does it: never a dead end.
 */
export const PlanLoopResult = z.object({
  ready: z.boolean(),
  because: z.enum(["all_voted", "time_ended", "waiting", "join_pitch"]),
  phase: z.enum(["join_pitch", "vote", "decided", "closed"]),
  winner: PlanResultPlace.nullable(),
  reason: z.string().nullable(),
  runnerUp: PlanResultPlace.nullable(),
  /** Simply decide: the places turned down so far, so the next best came up. A count of places, never who. */
  turnedDown: z.array(Uuid),
  next: z.object({
    kind: z.enum(["wait_for_votes", "wait_for_pitches", "organiser_confirm", "organiser_pick", "offer_new_options", "book"]),
    who: z.enum(["group", "organiser"]),
    pitchId: Uuid.nullable(),
    until: IsoTime.nullable(),
    also: z.array(z.enum(["open_vote", "just_pick"])),
  }),
});
export type PlanLoopResult = z.infer<typeof PlanLoopResult>;

/** T35: "Still coming?" as one person sees it (a member on the plan view, a guest on their card). */
export const StillComingState = z.object({ open: z.boolean(), answer: z.enum(["yes", "no", "late"]).nullable() });

/** The group-loop part of a Plan. Null on a Plan made before the group loop (B09). */
export const PlanLoop = z.object({
  mode: PlanMode,
  shape: PlanShape,
  /** Set by hand, or null: everyone who is in. */
  headCount: z.number().int().nullable(),
  /** K1 (or the organiser's own cutoff). Null on shape D. */
  cutoff: IsoTime.nullable(),
  /** K2: the Plan locks on the leader at this time. Null on shape D. */
  lockAt: IsoTime.nullable(),
  /**
   * The lock time has passed and no place can win: why, place by place, and what to do, as the caller
   * may read it. Null otherwise. Nothing locks until a place can win.
   */
  noWinner: z.string().nullable().optional(),
  /** K4, shape D only: the prompt to give the venue the final number. */
  rsvpBy: IsoTime.nullable(),
  lockReason: LockReason.nullable(),
  decidedPitchId: Uuid.nullable(),
  slots: z.array(PlanSlot),
  /** The organiser's "then:" line shown on the card ("then drinks at the rooftop, about 10pm"). Null when there is none. */
  thenNote: z.string().nullable().optional(),
  /**
   * Organiser only: "One limit is hiding 5 places" (plan/12 1.5). A count and a line, never who or how much.
   * Null for everyone else, and when no one limit hides more than half the list.
   */
  limitHiding: z.object({ places: z.number().int(), of: z.number().int(), line: z.string() }).nullable().optional(),
  /** The four card lines (plan/12 5.3), as the caller may see them. */
  card: PlanCard.optional(),
  /** Open vote: the organiser's "join and pitch until" time (votes open then), or null. */
  pitchUntil: IsoTime.nullable().optional(),
  /** The vote's result as it stands: winner, reason, runner-up and the next action (ps34). */
  result: PlanLoopResult.optional(),
  /** The organiser's pinned note (T37), or null. */
  pinnedNote: z.object({ text: z.string(), at: IsoTime }).nullable().optional(),
  /** Organiser and co-organiser only: how many people "Nudge N people" would reach now (T34). Null for everyone else. */
  nudgeable: z.number().int().nullable().optional(),
  /**
   * T35 "Still coming? Yes / No / Late" for the caller. `open`: show the question (from about 2.5 hours
   * before the table, or once the caller's plan reminder has gone out, DECISIONS #49). `answer`: theirs, or null.
   */
  stillComing: StillComingState.optional(),
  /** Present on an "I decide" Plan only (plan/25): one place, no vote, the organiser decides. */
  iDecide: IDecideView.optional(),
});

/** One person waiting for a seat, as the organiser sees the line (T36). */
export const SeatLineEntry = z.object({
  kind: z.enum(["member", "guest"]),
  /** The member's user id or the guest's id. */
  id: Uuid,
  firstName: z.string().nullable(),
  /** 1 is first in line. */
  position: z.number().int().min(1),
  /** Set while a seat is offered to them: they have until then to take it. */
  offerUntil: IsoTime.nullable(),
});
/**
 * "Most people" and the line (T36). Present when the organiser set a limit, or when someone is still
 * in line after the limit was taken off. `line` is the organiser's alone (null for everyone else);
 * `you` is the caller's own place in it.
 */
export const PlanSeats = z.object({
  /** The most people; null once the organiser took the limit off. */
  limit: z.number().int().nullable(),
  /** People going now (members and guests who are in). */
  going: z.number().int(),
  waiting: z.number().int(),
  you: z.object({ position: z.number().int().min(1), offerUntil: IsoTime.nullable() }).nullable(),
  line: z.array(SeatLineEntry).nullable(),
});
export type PlanSeats = z.infer<typeof PlanSeats>;

export const MemberRole = z.enum(["organiser", "co_organiser", "cohost", "member"]);
export const MemberState = z.enum(["invited", "in", "maybe", "out"]);

export const PlanMember = z.object({
  userId: Uuid,
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
  kind: z.enum(["member", "guest"]),
  role: MemberRole,
  state: MemberState,
  joinedVia: z.enum(["app", "link", "whatsapp", "keycode", "crew_link", "added_by_organiser", "name_chip"]),
  joinApproved: z.boolean(),
  answered: z.boolean(),
  joinedAt: IsoTime,
});

export const PitchAllowance = z.object({
  limit: z.number().int(),
  used: z.number().int(),
  left: z.number().int(),
});

// A plan made from an Ask (pbp62) -----------------------------------------------------------------
//
// "Start a plan with these 3": the request the Ask answered (date, window, area, budget a head, head
// count) and the cards it showed. The plan keeps all of it. The cards become pitches; the server
// reads each card's trust label and sources from its own data, never from the caller.

/** One card offered as a pitch: of the Ask's answer, or the one item of "Plan this". Exactly one of placeId, eventId or activityId. */
export const RequestCardInput = z
  .strictObject({
    placeId: Uuid.optional(),
    eventId: Uuid.optional(),
    /** A thing to do. */
    activityId: Uuid.optional(),
    // No `reason` here: a line sent by the caller (e.g. "You've been here 3 times") would reach every member of a shared plan.
  })
  .refine((c) => [c.placeId, c.eventId, c.activityId].filter(Boolean).length === 1, { message: "send exactly one of placeId, eventId or activityId" });

/**
 * The one input type of a plan made from an Ask (or from Explore's card list). It carries the five
 * fields the plan keeps and the cards. A body with `request` does not also send `planDate`,
 * `proposedWindow`, `areaId`, `headCount` or `options`: the request is where they come from.
 */
export const PlanRequestInput = z
  .strictObject({
    /** The day, in the city's calendar ("tonight" is today's date). */
    planDate: IsoDate,
    /** The time window the Ask meant ("tonight" is the evening). */
    window: TimeRange,
    areaId: Uuid.optional(),
    /** What the Ask said a head, in minor units (2,000 shillings is 200000). */
    budgetPerHeadMinor: z.number().int().nonnegative().max(100_000_000).optional(),
    /** Needed with a budget. */
    currency: CurrencyCode.optional(),
    /** "4 people". */
    headCount: z.number().int().min(1).max(40).optional(),
    /** The cards to pitch. 2 or 3 in Simple mode, up to 6 with the open vote. */
    cards: z.array(RequestCardInput).min(1).max(6),
  })
  .refine((r) => r.budgetPerHeadMinor === undefined || r.currency !== undefined, {
    message: "say the currency of the budget",
    path: ["currency"],
  });
export type PlanRequestInput = z.infer<typeof PlanRequestInput>;

/** A source a card was found in, with its credit line. */
export const RequestSource = z.object({ label: z.string(), url: z.string(), seenAt: IsoTime });
export const RequestTrust = z.enum(["verified", "found", "unconfirmed"]);
/** A card as the plan kept it when the plan was made (the pitch may change later; this does not). */
export const PlanRequestCard = z.object({
  placeId: Uuid.nullable(),
  eventId: Uuid.nullable(),
  /** Set on a thing to do only. */
  activityId: Uuid.nullable().optional(),
  /** The pitch the card became. */
  pitchId: Uuid.nullable(),
  name: z.string(),
  trust: RequestTrust,
  sources: z.array(RequestSource),
  /** Always null for now: no caller line reaches a shared plan. */
  reason: z.string().nullable(),
  checkedAt: IsoTime,
});
/** What a plan made from an Ask keeps. Null on every other plan. */
export const PlanRequest = z.object({
  planDate: IsoDate,
  window: TimeRange,
  areaId: Uuid.nullable(),
  budgetPerHeadMinor: z.number().int().nullable(),
  currency: z.string().nullable(),
  headCount: z.number().int().nullable(),
  cards: z.array(PlanRequestCard),
});
export type PlanRequest = z.infer<typeof PlanRequest>;

export const Plan = z.object({
  id: Uuid,
  title: z.string().nullable(),
  occasion: Occasion,
  kind: z.enum(["plan", "party"]),
  status: PlanStatus,
  crewId: Uuid.nullable(),
  cityId: Uuid.nullable(),
  areaId: Uuid.nullable(),
  planDate: IsoDate.nullable(),
  proposedWindow: TimeRange.nullable(),
  agreedWindow: TimeRange.nullable(),
  deadline: IsoTime.nullable(),
  extended: z.boolean(),
  settings: PlanSettings,
  linkCode: z.string().nullable(),
  /** 6 letters to say out loud; works while the Plan is open. */
  keycode: z.string().nullable(),
  organiserId: Uuid.nullable(),
  myRole: MemberRole,
  myState: MemberState,
  members: z.array(PlanMember),
  /** Who is coming, link guests and plus-ones included. Left out by older servers: read it with `comingOf`. */
  coming: PlanComing.optional(),
  pitchAllowance: PitchAllowance,
  version: z.number().int(),
  createdAt: IsoTime,
  /** Present on group-loop Plans (G3) only. */
  loop: PlanLoop.nullable().optional(),
  /** Present on a Plan made from an Ask (pbp62); null or left out on every other Plan. */
  request: PlanRequest.nullable().optional(),
  /** "Most people" and the line (T36); null or left out when there is no limit and nobody waits. */
  seats: PlanSeats.nullable().optional(),
});
export type Plan = z.infer<typeof Plan>;
export const PlanResponse = z.object({ plan: Plan });
/** POST /plans/:planId/cancel. */
export const CancelPlanResponse = PlanResponse.extend({
  /**
   * Group loop: one entry per self-route booking the cancel ended (walk-ins have none). The organiser
   * sends the text to the place themselves; Plansy sends nothing to a venue. Given once, here only.
   */
  toSend: z.array(z.object({ bookingId: Uuid, placeId: Uuid, messageToSend: z.string() })).optional(),
});
/** POST /plans/:planId/restore: Undo right after calling it off, or "Bring it back" later. */
export const RestorePlanResponse = PlanResponse.extend({
  restored: z.object({
    /** The status it had when it was called off. */
    from: PlanStatus,
    /** The status it has now: the same stage, but a Plan that was booking or booked comes back `locked`. */
    to: PlanStatus,
    /** The cancel ended a venue booking and it stays cancelled: book again for a table. */
    bookingStaysCancelled: z.boolean(),
  }),
});
/** POST /plans/:planId/reopen. */
export const ReopenPlanResponse = PlanResponse.extend({
  /**
   * Group loop, re-open from a booked self-route Plan: the cancel text for the table, as cancel gives
   * it. The organiser sends it to the place themselves; Plansy sends nothing. Given once, here only.
   * Empty for a walk-in.
   */
  toSend: z.array(z.object({ bookingId: Uuid, placeId: Uuid, messageToSend: z.string() })).optional(),
});

export const PlanSummary = z.object({
  id: Uuid,
  title: z.string().nullable(),
  occasion: Occasion,
  status: PlanStatus,
  planDate: IsoDate.nullable(),
  deadline: IsoTime.nullable(),
  myRole: MemberRole,
  myState: MemberState,
  memberCount: z.number().int(),
  /** True on an "I decide" Plan (plan/25): nobody votes on it. */
  iDecide: z.boolean().optional(),
});
export const PlanList = z.object({ plans: z.array(PlanSummary) });
export const PlanListQuery = z.strictObject({ status: PlanStatus.optional() });

const CreatePlanFields = z.strictObject({
  /** The sender's own id for this plan: sent again (a lost answer), it is the same plan, not a second. */
  clientId: Uuid.optional(),
  title: z.string().trim().min(1).max(80).optional(),
  /** Needed unless the preset is `dinner` or `drinks`, or `repeatOfPlanId` brings it from the old Plan. */
  occasion: Occasion.optional(),
  crewId: Uuid.optional(),
  cityId: Uuid.optional(),
  areaId: Uuid.optional(),
  /** Needed unless `request` brings it. */
  planDate: IsoDate.optional(),
  /** Needed unless `request` brings it. */
  proposedWindow: TimeRange.optional(),
  deadline: IsoTime.optional(),
  settings: PlanSettingsInput.optional(),
  /** People to invite now (they must share a Crew with you). */
  memberIds: z.array(Uuid).max(39).optional(),
  /**
   * Group loop (G3). Any of preset, mode, shape or options makes a group-loop Plan; mode then
   * defaults to Simple and shape to pick_place. Without them the Plan runs the older B09 flow,
   * which today's apps still call.
   */
  preset: PlanPreset.optional(),
  mode: PlanMode.optional(),
  shape: PlanShape.optional(),
  /** Places to offer now ("use these 3"): 2 or 3 in Simple mode, up to 6 in the open vote, 1 on shapes B and D. */
  options: z.array(Uuid).min(1).max(6).optional(),
  /** Shapes B and C: up to 3 start times. */
  slots: z.array(IsoTime).min(1).max(3).optional(),
  headCount: z.number().int().min(1).max(40).optional(),
  /**
   * T15, "Repeat this plan" / "same as last time": the Plan this one repeats. It must be over
   * (happened, cancelled or expired) and you must be in it. What you send wins; what you leave out
   * comes from the old Plan (title, occasion, Crew, area, city, mode, shape, head count, the people
   * you may invite). The picks are fresh: no votes, and the last winner is not offered again.
   */
  repeatOfPlanId: Uuid.optional(),
  /**
   * pbp62, "Start a plan with these 3": the Ask's request and its cards. The plan keeps the date,
   * the window, the area, the budget a head and the head count, and offers the cards as pitches.
   * It replaces `planDate`, `proposedWindow`, `areaId`, `headCount` and `options`: send those inside it.
   */
  request: PlanRequestInput.optional(),
});
export const CreatePlanBody = CreatePlanFields.refine(
  (b) => b.occasion !== undefined || b.repeatOfPlanId !== undefined || b.preset === "dinner" || b.preset === "drinks",
  { message: "say what the plan is for (occasion), or pick the Dinner or Drinks preset", path: ["occasion"] },
)
  .refine((b) => b.request !== undefined || (b.planDate !== undefined && b.proposedWindow !== undefined), {
    message: "say the day and the time window",
    path: ["planDate"],
  })
  .refine(
    (b) =>
      b.request === undefined ||
      (b.planDate === undefined && b.proposedWindow === undefined && b.areaId === undefined && b.headCount === undefined &&
        b.options === undefined && b.slots === undefined && b.repeatOfPlanId === undefined),
    { message: "a plan made from a request takes its day, window, area, head count and places from the request", path: ["request"] },
  );

/** What "same as last time" fills on the create screen (T15). The picks are suggestions to tap, never votes. */
export const RepeatDraft = z.object({
  repeatOfPlanId: Uuid,
  title: z.string().nullable(),
  occasion: Occasion,
  crewId: Uuid.nullable(),
  cityId: Uuid.nullable(),
  areaId: Uuid.nullable(),
  mode: PlanMode,
  shape: PlanShape,
  headCount: z.number().int().nullable(),
  /** The people from the old Plan you may invite again (never guests, never yourself). */
  memberIds: z.array(Uuid),
  /** Places the old Plan offered, without the one that won. Still-listed places only. */
  suggestedOptions: z.array(Uuid),
  /** The place that won last time. It is left out of a repeat's picks. */
  lastWinnerPlaceId: Uuid.nullable(),
});
export type RepeatDraft = z.infer<typeof RepeatDraft>;

export const UpdatePlanBody = z
  .strictObject({
    title: z.string().trim().min(1).max(80).nullable(),
    occasion: Occasion,
    areaId: Uuid.nullable(),
    proposedWindow: TimeRange,
    deadline: IsoTime,
    settings: PlanSettingsInput,
    /** Group loop: "More options" opens the vote. Picks become In votes. One way only. */
    mode: z.literal("open"),
    /** Group loop, shapes B and C: replace the time slots (up to 3). */
    slots: z.array(IsoTime).min(1).max(3),
    /** Group loop: the head count by hand, or null for everyone who is in. */
    headCount: z.number().int().min(1).max(40).nullable(),
    /**
     * Group loop: lock now on a place. `pick` is "Just pick" (T2, organiser or co-organiser, any
     * place that breaks no limit); `outside` is "We decided in the chat" (T5, organiser).
     * Locking on the leader is POST /plans/:planId/lock.
     */
    lock: z.strictObject({ pitchId: Uuid, how: z.enum(["pick", "outside"]) }),
    /** Group loop, after the lock: "Pick another" (T20), to another listed place. */
    repick: z.strictObject({ pitchId: Uuid }),
    /** Group loop (R9): the organiser's "then:" line, at most 200 characters. null (or empty) clears it. */
    thenNote: z.string().trim().max(200).nullable(),
    /**
     * Open vote (ps34, F20): "join and pitch until". Until then people join and add places and nobody
     * votes; the vote opens at this time. Must be in the future and before the cutoff. null clears it.
     */
    pitchUntil: IsoTime.nullable(),
    /**
     * T36, "Most people": at most this many going; anyone after waits in line. null takes the limit
     * off. It cannot go below the people already going. Also after the lock, until the night.
     */
    seatLimit: z.number().int().min(1).max(40).nullable(),
  })
  .partial()
  .refine((b) => !(b.lock || b.repick) || Object.keys(b).length === 1, {
    message: "lock and repick go alone",
  });

// Move to another day (G3, plg3m1b; plan/12 T13) -------------------------------------------------
//
// The organiser gives the Plan a new date and window. Everyone is asked In or Out again; the places
// and votes stay. A live self-route booking is never moved or cancelled silently: the first call
// (no `venueSaid`) changes nothing and returns the text the organiser sends to the venue
// themselves; the second call says what the venue answered.

export const MovePlanBody = z.strictObject({
  planDate: IsoDate,
  proposedWindow: TimeRange,
  /** What the venue answered, once the organiser has sent the change text. Only with a live self booking. */
  venueSaid: z.enum(["yes", "no"]).optional(),
});

export const MovePlanResponse = z.object({
  plan: Plan,
  /** True when the Plan now has the new day. False while the venue's answer is awaited, or when it said no. */
  moved: z.boolean(),
  /** The change text for the organiser to send to the venue (self route); null when nothing is to be sent. */
  messageToSend: z.string().nullable(),
});

// "Let Tilly pick" (G3, plg3d) ------------------------------------------------------------------
//
// The organiser taps "Let Tilly pick" and sees one place; one more tap shares it as a locked RSVP
// plan (shape D) with lock reason `concierge_pick`. Nothing is stored until that second tap: the
// proposal comes back with a short-lived token signed by the API, and the tap posts the token back.

/** What the organiser has set so far. The place, the shape and the cutoff are not theirs to send. */
export const TillyPickBody = z.strictObject({
  title: z.string().trim().min(1).max(80).optional(),
  occasion: Occasion,
  crewId: Uuid.optional(),
  cityId: Uuid.optional(),
  areaId: Uuid.optional(),
  planDate: IsoDate,
  proposedWindow: TimeRange,
  settings: PlanSettingsInput.optional(),
  memberIds: z.array(Uuid).max(39).optional(),
  headCount: z.number().int().min(1).max(40).optional(),
});

/** One place for the organiser to confirm. Names no member and no limit. */
export const TillyPickProposal = z.object({
  kind: z.literal("proposal"),
  place: z.object({
    id: Uuid,
    name: z.string(),
    area: z.string().nullable(),
    category: z.string().nullable(),
    pricePerHeadKes: z.number().int().nullable(),
  }),
  /** The time the plan will have (its window). */
  time: TimeRange,
  /** Why Tilly picked it, in words that name nobody's needs. */
  why: z.string(),
  /** The one engine's score (0 to 1) for this place, for this ask. */
  matchScore: z.number().optional(),
  /** Post this back to confirm. Signed by the API, good for about 15 minutes, works once. */
  token: z.string(),
  expiresAt: IsoTime,
});
/** Nothing fits everyone. No plan was made. */
export const TillyPickNothing = z.object({ kind: z.literal("nothing"), message: z.string() });
export const TillyPickResponse = z.discriminatedUnion("kind", [TillyPickProposal, TillyPickNothing]);

export const TillyPickConfirmBody = z.strictObject({ token: z.string().min(20).max(6000) });
/**
 * `created`: the plan is made, locked as `concierge_pick`. An expired or already used token never
 * locks anything: it comes back as a fresh `proposal` (or `nothing`), to be confirmed again.
 */
export const TillyPickConfirmResponse = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("created"), plan: Plan }),
  TillyPickProposal,
  TillyPickNothing,
]);

export const PlanPreview = z.object({
  title: z.string().nullable(),
  occasion: Occasion,
  planDate: IsoDate.nullable(),
  proposedWindow: TimeRange.nullable(),
  organiserFirstName: z.string().nullable(),
  memberCount: z.number().int(),
  status: PlanStatus,
  joinable: z.boolean(),
  approvalNeeded: z.boolean(),
});

const JoinExtras = {
  /** T14: the answer to "Leave Wanjiru's plan?". Only read when the Plan is a fork of a Plan you are in. */
  leaveFirst: z.boolean().optional(),
  /** The answer to `guestPlaceQuestion`. A guest place moves on "mine" and on nothing else. */
  guestPlace: z.enum(["mine", "not_mine"]).optional(),
  /**
   * What the join says. Left out: in. "out": a No. It never asks to join, and takes back a request that waits.
   * "keep": only move the guest place, with what the guest said; without one that is theirs, nobody is added.
   */
  answer: z.enum(["in", "out", "keep"]).optional(),
};
/** Join by the share link's code, or by the 6-letter keycode said out loud (docs/product/04 step 2). */
export const JoinPlanBody = z.union([
  z.strictObject({
    linkCode: z.string().regex(/^[A-Za-z0-9_-]{6,16}$/),
    ...JoinExtras,
  }),
  z.strictObject({
    keycode: z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z]{6}$/)),
    ...JoinExtras,
  }),
]);
/** T14: asked when you join a fork of a live Plan you are already in. Nothing has changed when you see it. */
export const LeaveFirstQuestion = z.object({
  /** The Plan you would leave. */
  firstPlanId: Uuid,
  firstPlanTitle: z.string().nullable(),
  /** "Leave Wanjiru's plan?" */
  firstOrganiserFirstName: z.string().nullable(),
  /**
   * True when the fork's organiser must let you in. Then "yes" is refused (409) and you stay in the
   * first Plan: you cannot ask to join while still in it.
   */
  approvalNeeded: z.boolean(),
});
export const JoinPlanResponse = z.object({
  planId: Uuid,
  joinApproved: z.boolean(),
  state: MemberState,
  /**
   * Set instead of joining: the person is in the first Plan of this fork and has not said whether to
   * leave it. Call again with `leaveFirst: true` or `false`. Then `joinApproved` is false and nothing changed.
   * If the fork needs approval, `true` is refused with 409 and nothing changes.
   */
  leaveFirstQuestion: LeaveFirstQuestion.nullable().optional(),
  /**
   * Set instead of joining: this browser holds a guest place on the plan, and the person has not said whether
   * it is theirs (browsers are shared). Call again with `guestPlace`. Nothing has changed. Read this first.
   * `addedByOrganiser`: it is a name the organiser added, so it stays on the plan whatever the answer.
   */
  guestPlaceQuestion: z.object({ firstName: z.string(), addedByOrganiser: z.literal(true).optional() }).optional(),
  /**
   * Set after "mine" for a name the organiser added: that name did not move. It stays on the plan, only the
   * organiser takes it off, and the person's answer is about themself. The organiser is told when they are on the plan.
   */
  addedName: z.object({ firstName: z.string() }).optional(),
  /**
   * Set when the person is not on the plan after this call: a No with nothing to say no to, a No that took back
   * their request to join, or "keep" with no guest place that is theirs.
   */
  notOnPlan: z.enum(["nothing_to_cancel", "request_withdrawn", "no_guest_place"]).optional(),
  /** T36: the plan had its most people going, so you joined and wait in line (1 is first). */
  waitingPosition: z.number().int().min(1).nullable().optional(),
  /**
   * Set when the join took over the joiner's own guest place (they had said "I'm in" from the link before they
   * signed in): their votes and answers are now theirs as a member and the guest is gone. `sentAt`: which token in
   * `x-guest-tokens` it was (0 first), so the site can forget that cookie. `foodNeedsMoved` false: the guest had
   * food needs or allergies, and the account has not said yes to keeping such things, so they must be added again.
   */
  guestPlace: z.object({ sentAt: z.number().int().min(0), foodNeedsMoved: z.boolean() }).optional(),
});

export const AddPlanMembersBody = z.strictObject({ userIds: z.array(Uuid).min(1).max(39) });
export const SetMyStateBody = z.strictObject({
  state: z.enum(["in", "maybe", "out"]),
  /** "I decide" plans: the `rev` the member was looking at. Older than the last change: 409 conflict. */
  rev: z.number().int().min(0).optional(),
});
export const MembershipResponse = z.object({
  member: PlanMember,
  /** T36: you said you're in, but the plan has its most people going: you wait in line (1 is first). */
  waitingPosition: z.number().int().min(1).nullable().optional(),
});

// Availability -------------------------------------------------------------------------------

export const AvailabilityAnswer = z.enum(["works", "other_time", "cant"]);
export const PutAvailabilityBody = z
  .strictObject({
    answer: AvailabilityAnswer,
    /** "I decide" plans: the `rev` the member was looking at. Older than the last change: 409 conflict. */
    rev: z.number().int().min(0).optional(),
    ranges: z.array(TimeRange).max(8).optional(),
    /**
     * Group loop, shapes B and C only: the time slots that work for you. These replace your earlier
     * taps (an empty list clears them). Any other shape refuses them (409). Not with `cant`, which
     * clears your taps.
     */
    slotIds: z.array(Uuid).max(3).optional(),
  })
  .refine((b) => b.answer !== "other_time" || (b.ranges?.length ?? 0) > 0, {
    message: "other_time needs at least one range",
  })
  .refine((b) => b.answer !== "cant" || b.slotIds === undefined, {
    message: "cant takes no slotIds",
  });
export const Availability = z.object({
  userId: Uuid,
  answer: AvailabilityAnswer,
  ranges: z.array(TimeRange),
  /** Only on your own answer, group-loop "when?" plans: the slots you tapped. Never shown for anyone else. */
  slotIds: z.array(Uuid).optional(),
});
export const TimeOption = z.object({
  range: TimeRange,
  available: z.array(Uuid),
  missing: z.array(Uuid),
});
export const AvailabilityList = z.object({
  answers: z.array(Availability),
  options: z.array(TimeOption),
  /** Group-loop "when?" plans: the slots you tapped (yours only). */
  mySlotIds: z.array(Uuid).optional(),
});
export const AvailabilityResponse = z.object({ availability: Availability });
export const ConfirmWindowBody = TimeRange;

// Private needs (owner only) ---------------------------------------------------------------------

export const PrivateNeeds = z.object({
  budgetCapMinor: z.number().int().nonnegative().nullable(),
  currency: CurrencyCode.nullable(),
  notTonight: z.array(z.string()),
  startAreaId: Uuid.nullable(),
  /** Rounded to about 500 m when stored. */
  startPoint: LatLng.nullable(),
  /** pt38: food needs and allergies for this plan, and areas they can't travel to. Hard limits; yours alone. */
  diet: z.array(z.string()),
  allergies: z.array(z.string()),
  cantTravelAreaIds: z.array(Uuid),
});
/** What the taste profile already holds, to pre-fill the three limits (pt38). Yours alone. */
export const NeedsPrefill = z.object({
  diet: z.array(z.string()),
  allergies: z.array(z.string()),
  maxSpendMinor: z.number().int().nonnegative().nullable(),
  currency: CurrencyCode.nullable(),
  cantTravelAreaIds: z.array(Uuid),
});
export const PutNeedsBody = z.strictObject({
  budgetCapMinor: z.number().int().nonnegative().max(100_000_000).nullable().optional(),
  currency: CurrencyCode.nullable().optional(),
  notTonight: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  startAreaId: Uuid.nullable().optional(),
  startPoint: LatLng.nullable().optional(),
  /** pt38. An empty list clears it for this plan. Saving diet or allergies needs the sensitive_profile consent. */
  diet: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  allergies: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  cantTravelAreaIds: z.array(Uuid).max(20).optional(),
});
export const NeedsResponse = z.object({ needs: PrivateNeeds.nullable(), prefill: NeedsPrefill.nullable().optional() });

// Pitches -------------------------------------------------------------------------------------

export const PitchSource = z.enum(["search", "feed", "saved", "right_now", "link_paste"]);

/**
 * What is known about a table at a suggested place. No source of live availability exists yet, so
 * there is no "live slot" value. A value this build does not know is read as no status.
 */
export const TableStatus = z.enum(["asked_venue", "typical_hours", "unknown"]);
export const TABLE_STATUS_TEXT: Record<z.infer<typeof TableStatus>, string> = {
  asked_venue: "Asked venue · not confirmed",
  typical_hours: "Typical hours only · table not checked",
  unknown: "Table unknown",
};

/** An open Plan whose every option has been removed or hidden: nothing takes a vote and nothing can lock. */
export const ALL_GONE_LINE = "These options are no longer listed.";

/**
 * What a member reads then, with the one thing they can do about it, if any. A gone option comes with
 * no target. Null while an option can still take a vote, on a Plan with none, and once it is decided.
 */
export function allGoneText(
  plan: { status: string; myState: string; myRole: string; loop?: unknown; pitchAllowance: { limit: number; left: number } },
  pitches: readonly { status: string; mine: boolean; target?: unknown }[],
): string | null {
  if (plan.status !== "gathering" && plan.status !== "voting") return null;
  const on = pitches.filter((p) => p.status === "active");
  if (on.length === 0 || on.some((p) => p.target)) return null;
  if (plan.myState === "out") return ALL_GONE_LINE;
  const host = plan.myRole === "organiser" || plan.myRole === "co_organiser";
  // On a group-loop Plan anyone else has one suggestion, and a gone one still counts until it is taken back.
  if (plan.loop && !host && plan.pitchAllowance.limit > 0 && on.some((p) => p.mine))
    return `${ALL_GONE_LINE} Take back your own pitch first, then pitch another spot.`;
  return plan.pitchAllowance.left > 0 ? `${ALL_GONE_LINE} Pitch another spot.` : ALL_GONE_LINE;
}
export const Pitch = z.object({
  id: Uuid,
  placeId: Uuid.nullable(),
  eventId: Uuid.nullable(),
  /** Set on a thing to do only. Its target is null once it is hidden or taken down. */
  activityId: Uuid.nullable().optional(),
  byTilly: z.boolean(),
  note: z.string().nullable(),
  source: z.enum(["search", "feed", "saved", "right_now", "link_paste", "tilly"]),
  reason: z.string().nullable(),
  /** Hard-limit flags in plain words. Never says whose limit it is. */
  flags: z.array(z.string()),
  status: z.enum(["active", "replaced", "withdrawn"]),
  /** Enough to draw the vote list and swipe cards without a second call. Null if no longer listed. */
  target: z
    .object({
      name: z.string(),
      category: z.string(),
      areaId: z.string().nullable(),
      priceBand: z.number().int().nullable(),
      pricePerHeadMinor: z.number().int().nullable(),
      currency: z.string().nullable(),
      startsAt: IsoTime.nullable(),
      label: z.enum(["verified", "found", "unconfirmed"]).nullable(),
      /** Sent for a thing to do only: its highest price, `pricePerHeadMinor` being its lowest. */
      priceMaxMinor: z.number().int().nullable().optional(),
      /** An event's own status now ("cancelled", "sold_out"…). Null for a place or a thing to do. */
      eventStatus: z.string().nullable().optional(),
      /** A place's own status now ("open", "closed_temporarily"…). Null for an event or a thing to do. */
      placeStatus: z.string().nullable().optional(),
      /** The age limit at the door, the stricter of an event's and its venue's. Say it with `ageLabel`. */
      ageLimit: z.number().int().nullable().optional(),
      /** When the place or event was last checked; null never. Missing for a thing to do. */
      checkedAt: IsoTime.nullable().optional(),
    })
    .nullable(),
  /** Shown only when the Plan shows who pitched. */
  pitchedBy: Uuid.nullable(),
  /** A guest's first name when a guest pitched it, under the same rule; hosts and members who are in. */
  guestName: z.string().nullable().optional(),
  mine: z.boolean(),
  createdAt: IsoTime,
  /** Listed places only. Absent for events, and for a place with a table already confirmed or held. */
  tableStatus: TableStatus.optional().catch(undefined),
});
export const CreatePitchBody = z
  .strictObject({
    placeId: Uuid.optional(),
    eventId: Uuid.optional(),
    activityId: Uuid.optional(),
    source: PitchSource.default("search"),
    note: z.string().trim().max(200).optional(),
  })
  .refine((b) => [b.placeId, b.eventId, b.activityId].filter(Boolean).length === 1, {
    message: "send exactly one of placeId, eventId or activityId",
  });
export const CreatePitchResponse = z.object({
  pitch: Pitch,
  /** For the pitcher only: "This place may not work for someone in the group: ...". */
  warning: z.string().nullable(),
  /** The pitcher's own older pitch this one replaced (pool full), if any. */
  replacedPitchId: Uuid.nullable(),
  allowance: PitchAllowance,
});
export const PitchList = z.object({ pitches: z.array(Pitch) });

// Votes ---------------------------------------------------------------------------------------

export const VoteValue = z.enum(["love", "in", "maybe", "pass"]);
export const CastVoteBody = z.strictObject({
  value: VoteValue,
  via: z.enum(["list", "swipe", "whatsapp"]).default("list"),
  /** "I decide" plans: the `rev` the member was looking at. Older than the last change: 409 conflict. */
  rev: z.number().int().min(0).optional(),
});
export const VoteKind = z.enum(["pick", "vote", "repick"]);
export const MyVote = z.object({
  pitchId: Uuid,
  value: VoteValue,
  /** `guest_page`: made on the plan link before they had an account, and moved to them when they joined. Read only: nobody sends it. */
  via: z.enum(["list", "swipe", "whatsapp", "guest_page"]),
  castAt: IsoTime,
  /** Group loop: a Simple-mode pick, an open vote, or a quick re-pick vote. */
  kind: VoteKind.optional(),
});
export const VoteResponse = z.object({
  vote: MyVote,
  /** A newer Love turns your older Love into In. */
  downgradedPitchId: Uuid.nullable(),
});
export const MyVoteList = z.object({ votes: z.array(MyVote) });
export const OpenVote = z.object({ userId: Uuid, pitchId: Uuid, value: VoteValue });
export const OpenVoteList = z.object({ votes: z.array(OpenVote) });

export const PitchTotals = z.object({
  pitchId: Uuid,
  love: z.number().int(),
  in: z.number().int(),
  maybe: z.number().int(),
  pass: z.number().int(),
  total: z.number().int(),
});
/**
 * Totals for the caller. Until the plan is decided (also when it was cancelled or expired with no
 * decision) a caller with no vote gets an empty `pitches` and `voters` 0 (GD-10). The Realtime event
 * "totals" on the Plan's topic reaches everyone, so until the decision it carries only `planId` (and
 * `hidden`): ask `planTotals` again. Once decided it carries this whole shape.
 */
export const PlanTotals = z.object({
  planId: Uuid,
  pitches: z.array(PitchTotals),
  voters: z.number().int(),
  /**
   * T39: votes are hidden until the vote closes. Then `pitches` is empty and `voters` is 0: show
   * "Votes are hidden until the vote closes". The organiser always gets the real counts.
   */
  hidden: z.boolean().optional(),
});
export const RealtimeChannel = z.object({
  topic: z.string(),
  private: z.literal(true),
  events: z.array(z.enum(["totals", "status"])),
});
export const TotalsResponse = z.object({ totals: PlanTotals, realtime: RealtimeChannel });

// Lock and result -------------------------------------------------------------------------------

/** Parts that come from the place itself, 0 to 1. Member-based parts are never shown to the group. */
export const ScoreParts = z.object({
  quality: z.number(),
  freshness: z.number(),
  bookability: z.number(),
});
export const PitchScore = z.object({
  pitchId: Uuid,
  /** 1 = the winner. Places that can win first, then vetoed ones, then ones that fail a hard limit. */
  rank: z.number().int(),
  eligible: z.boolean(),
  vetoed: z.boolean(),
  canWin: z.boolean(),
  parts: ScoreParts,
  /** In, Maybe and Pass as in totals; `none` = in members who did not vote on it. */
  votes: z.object({
    love: z.number().int(),
    in: z.number().int(),
    maybe: z.number().int(),
    pass: z.number().int(),
    none: z.number().int(),
  }),
  /** Why it cannot win, or what is not confirmed, in words that name nobody. */
  flags: z.array(z.string()),
});
export const PlanResult = z.object({
  planId: Uuid,
  status: z.enum(["decided", "no_members", "no_pitches", "no_eligible", "all_vetoed", "needs_organiser", "nothing_passes"]),
  winningPitchId: Uuid.nullable(),
  runnerUpIds: z.array(Uuid),
  reasons: z.array(z.string()),
  summary: z.string().nullable(),
  help: z.string().nullable(),
  lockedHow: z.enum(["all_voted", "deadline", "organiser", "extension", ...LockReason.options]),
  tieBreak: z.string().nullable(),
  /** "It was a tie, so we flipped a coin": shown with a "pick the other" button for the organiser. */
  tieMessage: z.string().nullable(),
  /** The organiser may swap the winner for the other tied pitch (coin flips only, once). */
  canPickOther: z.boolean(),
  needsOrganiserConfirm: z.boolean(),
  organiserConfirmed: z.boolean(),
  scores: z.array(PitchScore),
  engineVersion: z.string(),
  lockedAt: IsoTime,
  /** Group loop: the lock reason and "why this won" (one line for the card). */
  lockReason: LockReason.nullable().optional(),
  why: z.object({ code: z.string(), line: z.string() }).nullable().optional(),
  /** Group loop: counts per place, never names. */
  counts: z
    .array(z.object({ pitchId: Uuid, in: z.number().int(), maybe: z.number().int(), pass: z.number().int(), picks: z.number().int() }))
    .optional(),
});
export const ResultResponse = z.object({ result: PlanResult });
export const ReopenPlanBody = z.strictObject({ deadline: IsoTime.optional() });

/** Realtime event "status" on the Plan's topic. */
export const PlanStatusEvent = z.object({ planId: Uuid, status: PlanStatus, version: z.number().int() });

// Chat ----------------------------------------------------------------------------------------

export const PlanMessage = z.object({
  id: Uuid,
  authorId: Uuid.nullable(),
  authorKind: z.enum(["user", "tilly", "system"]),
  kind: z.string(),
  body: z.string().nullable(),
  createdAt: IsoTime,
});
export const PlanMessageList = z.object({ messages: z.array(PlanMessage) });
export const PostMessageBody = z.strictObject({
  body: z.string().trim().min(1).max(2000),
  /** The sender's own id for this message: sent again (a lost answer), it is the same message, not a second. */
  clientId: Uuid.optional(),
});
export const PlanMessageResponse = z.object({ message: PlanMessage });

// "Ask for another place" after the lock (G3, plg3s2b; plan/12 1.8) ---------------------------

/** The reason chip on an ask: too far, too pricey, was there recently, food doesn't work for me, other. */
export const RepickReason = z.enum(["too_far", "too_pricey", "was_there_recently", "food_doesnt_work", "other"]);
export type RepickReason = z.infer<typeof RepickReason>;
/** Open until someone answers or K17 passes. Swap, quick re-pick and "other" are set by the answer routes. */
export const RepickAskStatus = z.enum(["open", "kept", "swapped", "repicked", "other", "lapsed"]);
export type RepickAskStatus = z.infer<typeof RepickAskStatus>;

/** A reason chip and at most one preferred place (a place id). */
export const CreateRepickAskBody = z.strictObject({ reason: RepickReason, placeId: Uuid.optional() });
export const RepickAskParams = z.strictObject({ planId: Uuid, askId: Uuid });
export const RepickAsksParams = z.strictObject({ planId: Uuid });

/** One ask. `firstName` is set only for the organiser and co-organiser; the asker sees their own with null. */
export const RepickAsk = z.strictObject({
  id: Uuid,
  status: RepickAskStatus,
  reason: RepickReason,
  placeId: Uuid.nullable(),
  /** A late joiner's profile-limit ask: outside the two per plan. */
  free: z.boolean(),
  firstName: z.string().nullable(),
  createdAt: IsoTime,
  closedAt: IsoTime.nullable(),
});
export type RepickAsk = z.infer<typeof RepickAsk>;

/** Asks made within 15 minutes of each other show as one (plan/12 1.8). */
export const RepickAskGroup = z.strictObject({
  askIds: z.array(Uuid).min(1),
  count: z.number().int().min(1),
  /** Open while any ask in the group is open. */
  status: RepickAskStatus,
  reasons: z.array(RepickReason),
  placeIds: z.array(Uuid),
  firstAt: IsoTime,
});
export type RepickAskGroup = z.infer<typeof RepickAskGroup>;

/**
 * `asks` are the caller's own, or all of them for the organiser and co-organiser, who also get the
 * `groups`. `closeAt` is K16 (null before the lock); `asksOn` is the organiser's switch.
 */
export const RepickAskList = z.strictObject({
  asks: z.array(RepickAsk),
  groups: z.array(RepickAskGroup),
  closeAt: IsoTime.nullable(),
  asksOn: z.boolean(),
});
export const RepickAskResponse = z.strictObject({ ask: RepickAsk });

// The group flow's messages (ps34: T34, T35, T37) ------------------------------------------------

/** POST /plans/:planId/nudge: "Nudge N people". */
export const NudgeResponse = z.object({ nudged: z.number().int() });
/** PUT /plans/:planId/still-coming. */
export const StillComingBody = z.strictObject({ answer: z.enum(["yes", "no", "late"]) });
export const StillComingResponse = z.object({
  answer: z.enum(["yes", "no", "late"]),
  headCount: z.number().int(),
  /** Shown to the organiser as "Resize the booking?"; null when no table was asked for or nothing changed. */
  offerResize: z.object({ from: z.number().int(), to: z.number().int(), send: z.enum(["tell_on_arrival", "after_one_tap"]) }).nullable(),
});
/** PUT /plans/:planId/note: the organiser's pinned note; null clears it. */
export const PinNoteBody = z.strictObject({ text: z.string().trim().max(280).nullable() });
export const PinNoteResponse = z.object({ note: z.string().nullable(), alerted: z.number().int() });
