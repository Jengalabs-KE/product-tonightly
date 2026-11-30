import { z } from "zod";
import { CurrencyCode, IsoDate, IsoTime, LatLng, TimeRange, Uuid } from "./common";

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
});
export const PlanSettingsInput = PlanSettings.partial().strict();

export const MemberRole = z.enum(["organiser", "cohost", "member"]);
export const MemberState = z.enum(["invited", "in", "maybe", "out"]);

export const PlanMember = z.object({
  userId: Uuid,
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
  kind: z.enum(["member", "guest"]),
  role: MemberRole,
  state: MemberState,
  joinedVia: z.enum(["app", "link", "whatsapp", "keycode"]),
  joinApproved: z.boolean(),
  answered: z.boolean(),
  joinedAt: IsoTime,
});

export const PitchAllowance = z.object({
  limit: z.number().int(),
  used: z.number().int(),
  left: z.number().int(),
});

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
  pitchAllowance: PitchAllowance,
  version: z.number().int(),
  createdAt: IsoTime,
});
export type Plan = z.infer<typeof Plan>;
export const PlanResponse = z.object({ plan: Plan });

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
});
export const PlanList = z.object({ plans: z.array(PlanSummary) });
export const PlanListQuery = z.strictObject({ status: PlanStatus.optional() });

export const CreatePlanBody = z.strictObject({
  title: z.string().trim().min(1).max(80).optional(),
  occasion: Occasion,
  crewId: Uuid.optional(),
  cityId: Uuid.optional(),
  areaId: Uuid.optional(),
  planDate: IsoDate,
  proposedWindow: TimeRange,
  deadline: IsoTime.optional(),
  settings: PlanSettingsInput.optional(),
  /** People to invite now (they must share a Crew with you). */
  memberIds: z.array(Uuid).max(39).optional(),
});

export const UpdatePlanBody = z
  .strictObject({
    title: z.string().trim().min(1).max(80).nullable(),
    occasion: Occasion,
    areaId: Uuid.nullable(),
    proposedWindow: TimeRange,
    deadline: IsoTime,
    settings: PlanSettingsInput,
  })
  .partial();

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

/** Join by the share link's code, or by the 6-letter keycode said out loud (docs/product/04 step 2). */
export const JoinPlanBody = z.union([
  z.strictObject({ linkCode: z.string().regex(/^[A-Za-z0-9_-]{6,16}$/) }),
  z.strictObject({ keycode: z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z]{6}$/)) }),
]);
export const JoinPlanResponse = z.object({
  planId: Uuid,
  joinApproved: z.boolean(),
  state: MemberState,
});

export const AddPlanMembersBody = z.strictObject({ userIds: z.array(Uuid).min(1).max(39) });
export const SetMyStateBody = z.strictObject({ state: z.enum(["in", "maybe", "out"]) });
export const MembershipResponse = z.object({ member: PlanMember });

// Availability -------------------------------------------------------------------------------

export const AvailabilityAnswer = z.enum(["works", "other_time", "cant"]);
export const PutAvailabilityBody = z
  .strictObject({
    answer: AvailabilityAnswer,
    ranges: z.array(TimeRange).max(8).optional(),
  })
  .refine((b) => b.answer !== "other_time" || (b.ranges?.length ?? 0) > 0, {
    message: "other_time needs at least one range",
  });
export const Availability = z.object({
  userId: Uuid,
  answer: AvailabilityAnswer,
  ranges: z.array(TimeRange),
});
export const TimeOption = z.object({
  range: TimeRange,
  available: z.array(Uuid),
  missing: z.array(Uuid),
});
export const AvailabilityList = z.object({
  answers: z.array(Availability),
  options: z.array(TimeOption),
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
});
export const PutNeedsBody = z.strictObject({
  budgetCapMinor: z.number().int().nonnegative().max(100_000_000).nullable().optional(),
  currency: CurrencyCode.nullable().optional(),
  notTonight: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  startAreaId: Uuid.nullable().optional(),
  startPoint: LatLng.nullable().optional(),
});
export const NeedsResponse = z.object({ needs: PrivateNeeds.nullable() });

// Pitches -------------------------------------------------------------------------------------

export const PitchSource = z.enum(["search", "feed", "saved", "right_now", "link_paste"]);
export const Pitch = z.object({
  id: Uuid,
  placeId: Uuid.nullable(),
  eventId: Uuid.nullable(),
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
    })
    .nullable(),
  /** Shown only when the Plan shows who pitched. */
  pitchedBy: Uuid.nullable(),
  mine: z.boolean(),
  createdAt: IsoTime,
});
export const CreatePitchBody = z
  .strictObject({
    placeId: Uuid.optional(),
    eventId: Uuid.optional(),
    source: PitchSource.default("search"),
    note: z.string().trim().max(200).optional(),
  })
  .refine((b) => [b.placeId, b.eventId].filter(Boolean).length === 1, {
    message: "send exactly one of placeId or eventId",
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
});
export const MyVote = z.object({
  pitchId: Uuid,
  value: VoteValue,
  via: z.enum(["list", "swipe", "whatsapp"]),
  castAt: IsoTime,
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
/** The same shape is broadcast on Realtime as event "totals" on the Plan's topic. */
export const PlanTotals = z.object({
  planId: Uuid,
  pitches: z.array(PitchTotals),
  voters: z.number().int(),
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
  status: z.enum(["decided", "no_members", "no_pitches", "no_eligible", "all_vetoed"]),
  winningPitchId: Uuid.nullable(),
  runnerUpIds: z.array(Uuid),
  reasons: z.array(z.string()),
  summary: z.string().nullable(),
  help: z.string().nullable(),
  lockedHow: z.enum(["all_voted", "deadline", "organiser", "extension"]),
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
export const PostMessageBody = z.strictObject({ body: z.string().trim().min(1).max(2000) });
export const PlanMessageResponse = z.object({ message: PlanMessage });
