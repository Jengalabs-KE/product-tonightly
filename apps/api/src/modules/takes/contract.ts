/**
 * The Takes, trust and moderation contract (B30). Same shape as `packages/contracts/src/routes.ts`
 * so B09 can move this file to `packages/contracts/src/takes.ts` unchanged and spread `takeRoutes`
 * into `routes` (see this folder's README, "Hand-over to B09"). It imports only zod and the shared
 * pieces of the contract, never API code.
 */
import { IsoTime, LatLng, Ok, Uuid, type Method, type RouteDef, type StaffRole } from "@tonightly/contracts";
import { z } from "zod";

// Shared pieces ---------------------------------------------------------------------------------------

/** 1 to 5 in half steps (the slider). */
export const HalfStep = z.number().min(1).max(5).refine((n) => Number.isInteger(n * 2), { message: "Use half steps: 1, 1.5 ... 5." });

/** Every criterion key. Which four apply depends on the place or event (`GET /criteria`). */
export const CriterionKey = z.enum(["food", "drinks", "service", "vibe", "value", "performance", "crowd", "venue", "experience", "authenticity"]);
export type CriterionKey = z.infer<typeof CriterionKey>;

export const VerificationLevel = z.enum(["v0", "v1", "v2", "v3"]);
export const TakeStatus = z.enum(["live", "hidden_pending", "removed"]);
export const ReactionKind = z.enum(["yummy", "helpful", "found_it", "want_to_go", "happy_you_went", "love_your_writing"]);
export type ReactionKind = z.infer<typeof ReactionKind>;
/** Reactions only people who follow each other can use. */
export const MUTUAL_REACTIONS: readonly ReactionKind[] = ["want_to_go", "happy_you_went", "love_your_writing"];

const TagSlug = z.string().min(2).max(40).regex(/^[a-z0-9-]+$/);
/** A photo the app has uploaded to the `takes` bucket, under the author's own folder. */
const PhotoInput = z.strictObject({
  path: z.string().min(3).max(300),
  dishTag: z.string().trim().min(1).max(60).optional(),
});
const Language = z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/);
/** T31: what the author had, up to 3 dishes or drinks ("Mbuzi choma"). Cleaned and checked by the API. */
const DishName = z.string().trim().min(1).max(60);
export const MAX_DISHES = 3;
const Dishes = z.array(DishName).max(MAX_DISHES);

export const Author = z.object({
  id: Uuid,
  handle: z.string().nullable(),
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
  /** A short-lived signed link to the profile photo (the bucket is private); null if none or not signable. */
  photoUrl: z.string().nullable().optional(),
});

export const TakeTarget = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("place"), placeId: Uuid }),
  z.object({ kind: z.literal("event"), eventId: Uuid }),
]);

export const ReactionSummary = z.object({
  counts: z.record(z.string(), z.number().int().nonnegative()),
  mine: z.array(ReactionKind),
});

export const VenueReply = z.object({
  id: Uuid,
  takeId: Uuid,
  placeId: Uuid,
  body: z.string(),
  createdAt: IsoTime,
  updatedAt: IsoTime,
  /** The venue may edit its reply until then (48 hours). */
  editableUntil: IsoTime.nullable(),
});

export const Take = z.object({
  id: Uuid,
  target: TakeTarget,
  /** Null for a Take kept as "former user" after its author deleted their account. */
  author: Author.nullable(),
  formerUser: z.boolean(),
  mine: z.boolean(),
  overall: z.number(),
  criteria: z.record(z.string(), z.number()),
  text: z.string().nullable(),
  language: z.string().nullable(),
  tags: z.array(z.string()),
  /** Typed tags not on the shared list yet. */
  customTags: z.array(z.string()),
  /** T31: the dishes or drinks the author tagged (up to 3). Optional for older clients. */
  dishes: z.array(z.string()).optional(),
  /**
   * `url` is a short-lived signed read link (the bucket is private); null when Storage is not set up.
   * `path`, the author only (they send it back to edit): where the file is stored. Missing for everyone else.
   */
  photos: z.array(z.object({ id: Uuid, path: z.string().optional(), url: z.string().nullable().optional(), dishTag: z.string().nullable() })),
  /** ps204, the author only: the photos may show on the place page. Missing for everyone else. */
  photoConsent: z.boolean().optional(),
  verification: z.object({ level: VerificationLevel, badge: z.string().nullable() }),
  isSafetyReport: z.boolean(),
  /** Others only ever see `live`. Authors see their own hidden or removed Takes. */
  status: TakeStatus,
  commentsOff: z.boolean(),
  commentCount: z.number().int().nonnegative(),
  reactions: ReactionSummary,
  reply: VenueReply.nullable(),
  createdAt: IsoTime,
  /** "The update is dated". */
  editedAt: IsoTime.nullable(),
});
export type Take = z.infer<typeof Take>;
export const TakeResponse = z.object({ take: Take });
/** T31: "Popular here": dishes the place's Takes name most. Names and counts only, never who. */
export const PopularDishes = z.object({
  placeId: Uuid,
  dishes: z.array(z.object({ name: z.string(), takes: z.number().int().positive() })),
});
export const TakeList = z.object({ takes: z.array(Take), nextBefore: Uuid.nullable() });

// Requests ----------------------------------------------------------------------------------------------

export const CreateTakeBody = z
  .strictObject({
    placeId: Uuid.optional(),
    eventId: Uuid.optional(),
    overall: HalfStep,
    criteria: z.partialRecord(CriterionKey, HalfStep).optional(),
    text: z.string().trim().max(2000).optional(),
    language: Language.optional(),
    tags: z.array(TagSlug).max(15).optional(),
    customTags: z.array(z.string().max(60)).max(5).optional(),
    dishes: Dishes.optional(),
    photos: z.array(PhotoInput).max(6).optional(),
    /**
     * ps204: "I may share these photos, and the people who can be recognised in them agreed."
     * Off by default. Only then can the photos show on the place page, credited "From a Take".
     */
    photoConsent: z.boolean().optional(),
    /** The Plan this visit was part of (needed for nothing, but links the Take to the night). */
    planId: Uuid.optional(),
    /** "This is a safety report": kept, marked and checked quickly by the team. */
    isSafetyReport: z.boolean().optional(),
    /** A voice or text draft this Take was made from; it and its audio are deleted on post. */
    draftId: Uuid.optional(),
  })
  .refine((b) => (b.placeId ? 1 : 0) + (b.eventId ? 1 : 0) === 1, { message: "Give a placeId or an eventId." });

export const UpdateTakeBody = z
  .strictObject({
    overall: HalfStep.optional(),
    criteria: z.partialRecord(CriterionKey, HalfStep).optional(),
    text: z.string().trim().max(2000).nullable().optional(),
    language: Language.optional(),
    tags: z.array(TagSlug).max(15).optional(),
    customTags: z.array(z.string().max(60)).max(5).optional(),
    dishes: Dishes.optional(),
    photos: z.array(PhotoInput).max(6).optional(),
    /**
     * ps204: give or withdraw consent for this Take's photos on the place page. Sent, it covers every
     * photo of the Take. Not sent, photos the Take already had keep their consent, and a photo added by
     * this edit starts with consent off.
     */
    photoConsent: z.boolean().optional(),
    commentsOff: z.boolean().optional(),
    isSafetyReport: z.boolean().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: "Change at least one thing." });

export const ListTakesQuery = z.strictObject({
  before: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /** `network`: only people you follow (sign in first). `all`: everyone. */
  view: z.enum(["all", "network"]).default("all"),
});
export const UserTakesQuery = z.strictObject({
  before: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const TargetQuery = z
  .strictObject({ placeId: Uuid.optional(), eventId: Uuid.optional() })
  .refine((b) => (b.placeId ? 1 : 0) + (b.eventId ? 1 : 0) === 1, { message: "Give a placeId or an eventId." });

export const CriteriaResponse = z.object({
  set: z.enum(["restaurant", "bar", "event", "general"]),
  criteria: z.array(z.object({ key: CriterionKey, label: z.string() })),
  optional: z.array(z.object({ key: CriterionKey, label: z.string() })),
});

export const TagGroups = z.object({
  groups: z.array(z.object({ group: z.string(), tags: z.array(z.object({ slug: z.string(), label: z.string() })) })),
});

/** A short outside review excerpt. The author is always the fixed line ("A Google Maps reviewer"), never a name. */
export const OutsideExcerpt = z.object({
  author: z.string(),
  text: z.string(),
  rating: z.number().min(1).max(5).nullable(),
  /** YYYY-MM-DD */
  date: z.string().nullable(),
});

export const OutsideRating = z.object({
  /** The source's key. */
  source: z.string(),
  /** The name shown on the row: "Google". */
  label: z.string(),
  /** "third-party data" for the vendor; null for a direct licence. */
  via: z.string().nullable(),
  rating: z.number().min(0).max(5),
  count: z.number().int().nonnegative().nullable(),
  /** YYYY-MM-DD the rating was read. */
  checkedOn: z.string().nullable(),
  /** https only. */
  moreUrl: z.string().nullable(),
  /** At most 5; empty while the review-text switch is off. */
  excerpts: z.array(OutsideExcerpt).max(5),
});

export const ReviewsLink = z.object({ text: z.string(), url: z.string(), source: z.string() });

export const PlaceRatings = z.object({
  placeId: Uuid,
  tonightly: z.object({
    /** `new`: fewer than 5 Takes, show "New on Plansy" and the Takes, no number. */
    state: z.enum(["new", "rated"]),
    label: z.string(),
    rating: z.number().nullable(),
    count: z.number().int().nonnegative(),
    /** Share of Takes backed by a visit, a booking or a receipt. */
    verifiedShare: z.number().min(0).max(1),
    byLevel: z.object({ v0: z.number().int(), v1: z.number().int(), v2: z.number().int(), v3: z.number().int() }),
    /** The count and spread behind the number, shown on tap. */
    spread: z.object({ "1": z.number().int(), "2": z.number().int(), "3": z.number().int(), "4": z.number().int(), "5": z.number().int() }),
    criteria: z.array(z.object({ key: z.string(), label: z.string(), average: z.number(), count: z.number().int() })),
  }),
  /** People you follow. Null when signed out or none of them has a Take here. */
  friends: z.object({ rating: z.number(), count: z.number().int().positive() }).nullable(),
  /** "We removed X reviews for breaking our rules" (90 days, no names). Null when none. */
  removedForRules: z.number().int().positive().nullable(),
  howRatingsWork: z.string(),
  /**
   * The one outside rating (plan/19 row 2.7), with every switch applied by the database. Null while vendor
   * sources are off (the default), the source is paused or opted out, or there is none. Optional: an older
   * API leaves it out. Never mixed into the Takes or Friends numbers.
   */
  outside: OutsideRating.nullable().optional(),
  /**
   * "Read reviews on Google Maps", from the place's stored Google place ID while the Google source is not
   * paused or opted out. Null otherwise. Clients show it when there is no outside row. Optional.
   */
  reviewsLink: ReviewsLink.nullable().optional(),
});

export const LocationCheckBody = z.strictObject({
  placeId: Uuid,
  location: LatLng,
  /** The phone's reported accuracy in metres. */
  accuracyM: z.number().min(0).max(100_000),
});
export const LocationCheckResponse = z.object({
  check: z.object({
    /** Only a passed check is kept; a failed one has no ID. */
    id: Uuid.nullable(),
    placeId: Uuid,
    passed: z.boolean(),
    why: z.enum(["too_far", "inaccurate", "closed"]).nullable(),
    checkedAt: IsoTime,
    /** A Take on this place before then is marked "Visited". */
    validUntil: IsoTime.nullable(),
  }),
});

// Comments, votes and venue replies --------------------------------------------------------------------

export const Comment = z.object({
  id: Uuid,
  takeId: Uuid,
  parentId: Uuid.nullable(),
  author: Author.nullable(),
  /** The Take's author: the only person who may reply to a comment. */
  byTakeAuthor: z.boolean(),
  body: z.string(),
  up: z.number().int().nonnegative(),
  down: z.number().int().nonnegative(),
  myVote: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  status: TakeStatus,
  createdAt: IsoTime,
});
export const CommentResponse = z.object({ comment: Comment });
export const CommentList = z.object({ comments: z.array(Comment), nextAfter: Uuid.nullable() });
export const CommentsQuery = z.strictObject({
  after: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const CreateCommentBody = z.strictObject({
  body: z.string().trim().min(1).max(1000),
  /** Reply to this comment. Only the Take's author may reply. */
  parentId: Uuid.optional(),
});
export const VoteCommentBody = z.strictObject({ value: z.union([z.literal(-1), z.literal(0), z.literal(1)]) });
export const PutReplyBody = z.strictObject({ body: z.string().trim().min(1).max(1000) });
export const ReplyResponse = z.object({ reply: VenueReply });

// Reports, notices and appeals ----------------------------------------------------------------------------

export const ReportReason = z.enum([
  "hate", "threat", "sexual", "illegal", "personal_data", "doxxing", "fake", "incentivised", "spam", "off_topic",
  "venue_dispute", "safety", "legal", "other",
]);
export const ReportTargetType = z.enum(["take", "comment", "reply", "user"]);
export const ModerationCategory = z.enum(["harm", "fraud", "spam", "dispute", "safety", "legal", "other"]);

export const CreateReportBody = z.strictObject({
  targetType: ReportTargetType,
  targetId: Uuid,
  reason: ReportReason,
  note: z.string().trim().max(500).optional(),
});
export const ReportResponse = z.object({
  report: z.object({ id: Uuid, status: z.enum(["open", "reviewing", "actioned", "dismissed"]), createdAt: IsoTime }),
});

// Blocks ---------------------------------------------------------------------------------------------------

export const BlockedPerson = z.object({
  id: Uuid,
  handle: z.string().nullable(),
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
  blockedAt: IsoTime,
});
export const BlockList = z.object({ blocked: z.array(BlockedPerson) });
export const BlockResponse = z.object({ blocked: z.boolean() });
/** Only the caller's own Plans and Crews: it says nothing about the other person's. */
export const BlockEffects = z.object({
  plans: z.array(z.object({
    planId: Uuid,
    title: z.string().nullable(),
    planDate: z.string().nullable(),
    /** A booking stands or was asked for: it still counts this person, and we do not change it. */
    booked: z.boolean(),
    /** They paid the bill and it is still open: it ends for everyone when they go, as when a payer leaves. */
    bill: z.boolean(),
  })),
  crews: z.array(z.object({ crewId: Uuid, name: z.string() })),
});

export const Notice = z.object({
  id: Uuid,
  targetType: ReportTargetType,
  targetId: Uuid,
  action: z.enum(["hide", "remove", "warn", "suspend"]),
  category: ModerationCategory,
  /** Hidden by the system (a phone number), waiting for a person. */
  auto: z.boolean(),
  message: z.string(),
  createdAt: IsoTime,
  appeal: z.object({
    state: z.enum(["none", "requested", "upheld", "overturned", "closed"]),
    canAppeal: z.boolean(),
    until: IsoTime,
    text: z.string().nullable(),
    decidedAt: IsoTime.nullable(),
  }),
});
export const NoticeList = z.object({ notices: z.array(Notice) });
export const NoticeResponse = z.object({ notice: Notice });
export const AppealBody = z.strictObject({ text: z.string().trim().min(3).max(1000) });

// Staff ------------------------------------------------------------------------------------------------

export const TargetSnapshot = z.object({
  status: z.string().nullable(),
  text: z.string().nullable(),
  overall: z.number().nullable(),
  authorId: Uuid.nullable(),
  placeId: Uuid.nullable(),
  eventId: Uuid.nullable(),
  takeId: Uuid.nullable(),
  isSafetyReport: z.boolean(),
  verificationLevel: VerificationLevel.nullable(),
  /** Pattern flags and phone-number finds on this item. */
  flags: z.array(z.string()),
});
/** When the report last changed, to the microsecond. Clients pass it on as it is. */
export const ReportVersion = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);
export const QueueItem = z.object({
  reportId: Uuid,
  /** What was read. Send it back with the decision: it is refused if the report changed since. */
  version: ReportVersion,
  targetType: ReportTargetType,
  targetId: Uuid,
  reason: z.string(),
  category: ModerationCategory,
  source: z.enum(["user", "auto", "pattern", "venue"]),
  note: z.string().nullable(),
  createdAt: IsoTime,
  firstLookBy: IsoTime.nullable(),
  dueBy: IsoTime,
  overdue: z.boolean(),
  /** Open reports on the same item, this one included. */
  openReports: z.number().int().positive(),
  /** Legal notices are the founder's. */
  canDecide: z.boolean(),
  /** Harm reports need a first look within the hour; this one is past it. */
  firstLookMissed: z.boolean(),
  target: TargetSnapshot.nullable(),
});
export const QueueQuery = z.strictObject({
  category: ModerationCategory.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export const Queue = z.object({ items: z.array(QueueItem) });
export const ModerationActionName = z.enum(["dismiss", "hide", "remove", "restore", "warn", "suspend"]);
export const DecideBody = z.strictObject({
  action: ModerationActionName,
  /** The queue item's `version`. */
  version: ReportVersion,
  /**
   * The other reports on the same item that were on screen, each with its `version`. Only these can be
   * settled along with this one, and only if they have not changed since. Leave it out to settle this one alone.
   */
  alsoRead: z.array(z.strictObject({ reportId: Uuid, version: ReportVersion })).max(200).default([]),
  /** Why, for the log. The author is told in plain words by category. */
  reason: z.string().trim().min(3).max(500),
  /** Overrides the report's category (for example, a "spam" report that turns out to be fraud). */
  category: ModerationCategory.optional(),
});
export const DecideResponse = z.object({ reportId: Uuid, action: ModerationActionName, closedReports: z.number().int().nonnegative() });
export const AppealItem = z.object({
  notice: Notice,
  decidedBy: Uuid.nullable(),
  target: TargetSnapshot.nullable(),
});
export const AppealQueue = z.object({ items: z.array(AppealItem) });
export const AppealDecisionBody = z.strictObject({
  outcome: z.enum(["upheld", "overturned"]),
  reason: z.string().trim().min(3).max(500),
});
export const PendingTags = z.object({
  tags: z.array(z.object({ id: Uuid, slug: z.string(), label: z.string(), users: z.number().int(), ready: z.boolean(), createdAt: IsoTime })),
});
export const TagDecisionBody = z.strictObject({
  decision: z.enum(["approve", "reject"]),
  group: z
    .enum(["time", "company", "taste", "portion", "vibe", "music", "style", "meal", "service", "diet", "safety", "price", "access", "setting", "city_food", "other"])
    .optional(),
});
export const TagDecisionResponse = z.object({ id: Uuid, status: z.enum(["shared", "rejected"]), takesUpdated: z.number().int() });

// "Did you go?" -------------------------------------------------------------------------------------

/** One Plan to ask about (didyougo.ts has the rules). */
export const DidYouGoAsk = z.object({
  planId: Uuid,
  title: z.string().nullable(),
  occasion: z.string().nullable(),
  /** When the night started (booking slot, else agreed time, else proposed time). */
  startedAt: IsoTime,
  /** What the Plan chose; null when it settled on nothing to review. */
  target: z.object({ kind: z.enum(["place", "event"]), id: Uuid, name: z.string() }).nullable(),
});
export const DidYouGoResponse = z.object({ ask: DidYouGoAsk.nullable() });

// Routes -----------------------------------------------------------------------------------------------

/** Rate-limit classes this module adds. B09 adds them to `LimitClass` and `CLASS_LIMITS` on merge. */
export type TakeLimitClass = "take_write" | "react" | "comment" | "report" | "location_check";

/**
 * `allowSuspended`: a suspended account may still call the route (to read and appeal its notices).
 * B09's binder has no such flag yet; it comes with the move into packages/contracts.
 */
export type TakeRouteDef = Omit<RouteDef, "limit"> & { limit: RouteDef["limit"] | TakeLimitClass; allowSuspended?: boolean };
const r = <const T extends TakeRouteDef>(def: T): T => def;

const TakeParams = z.strictObject({ takeId: Uuid });
const CommentParams = z.strictObject({ takeId: Uuid, commentId: Uuid });
const ReactionParams = z.strictObject({ takeId: Uuid, kind: ReactionKind });
const MOD: readonly StaffRole[] = ["moderator", "founder"];

export const takeRoutes = {
  // Takes ------------------------------------------------------------------------------------------------
  createTake: r({ method: "POST", path: "/takes", access: "member", limit: "take_write", body: CreateTakeBody,
    response: TakeResponse, status: 201,
    summary: "Post a Take: 5 a day, 1 per place or event per 30 days; verified by booking or location check where possible." }),
  updateTake: r({ method: "PATCH", path: "/takes/:takeId", access: "member", limit: "take_write", params: TakeParams,
    body: UpdateTakeBody, response: TakeResponse, status: 200, summary: "Edit your Take (the edit is dated)." }),
  deleteTake: r({ method: "DELETE", path: "/takes/:takeId", access: "member", limit: "take_write", params: TakeParams,
    response: Ok, status: 200, summary: "Delete your Take." }),
  getTake: r({ method: "GET", path: "/takes/:takeId", access: "public", limit: "read", params: TakeParams,
    response: TakeResponse, status: 200, summary: "One Take, with reactions and the venue's reply." }),
  listPlaceTakes: r({ method: "GET", path: "/places/:placeId/takes", access: "public", limit: "read",
    params: z.strictObject({ placeId: Uuid }), query: ListTakesQuery, response: TakeList, status: 200,
    summary: "Takes on a place, newest first; `view=network` for people you follow." }),
  getPopularDishes: r({ method: "GET", path: "/places/:placeId/dishes", access: "public", limit: "read",
    params: z.strictObject({ placeId: Uuid }), query: z.strictObject({ limit: z.coerce.number().int().min(1).max(20).optional() }),
    response: PopularDishes, status: 200,
    summary: "T31 \"Popular here\": dishes named in two or more people's live Takes, most first. Empty for a hidden place." }),
  listEventTakes: r({ method: "GET", path: "/events/:eventId/takes", access: "public", limit: "read",
    params: z.strictObject({ eventId: Uuid }), query: ListTakesQuery, response: TakeList, status: 200,
    summary: "Takes on an event, newest first." }),
  listUserTakes: r({ method: "GET", path: "/users/:userId/takes", access: "public", limit: "read",
    params: z.strictObject({ userId: Uuid }), query: UserTakesQuery, response: TakeList, status: 200,
    summary: "A person's Takes, as their privacy setting allows." }),
  listMyTakes: r({ method: "GET", path: "/me/takes", access: "member", limit: "read", query: UserTakesQuery,
    response: TakeList, status: 200, summary: "Your Takes, hidden and removed ones included." }),
  getPlaceRatings: r({ method: "GET", path: "/places/:placeId/ratings", access: "public", limit: "read",
    params: z.strictObject({ placeId: Uuid }), response: PlaceRatings, status: 200,
    summary: "The Friends and Plansy rating rows, with counts by verification level and the spread." }),
  getCriteria: r({ method: "GET", path: "/criteria", access: "public", limit: "read", query: TargetQuery,
    response: CriteriaResponse, status: 200, summary: "The four criteria for a place or event, plus the optional ones." }),
  listTags: r({ method: "GET", path: "/tags", access: "public", limit: "read", response: TagGroups, status: 200,
    summary: "The shared tag list, grouped." }),
  createLocationCheck: r({ method: "POST", path: "/location-checks", access: "member", limit: "location_check",
    body: LocationCheckBody, response: LocationCheckResponse, status: 201,
    summary: "Check you are at a venue while it is open (location consent). Only the result is kept, never the position." }),

  // "Did you go?" after a Plan, asked once ---------------------------------------------------------------
  getDidYouGo: r({ method: "GET", path: "/me/did-you-go", access: "member", limit: "read", response: DidYouGoResponse,
    status: 200, summary: "The one Plan to ask \"Did you go?\" about now, or null. Asked once per Plan." }),
  seenDidYouGo: r({ method: "POST", path: "/me/did-you-go/:planId/seen", access: "member", limit: "write",
    params: z.strictObject({ planId: Uuid }), response: Ok, status: 200,
    summary: "The app showed \"Did you go?\" for this Plan; it is not asked again." }),

  // Reactions, comments, replies --------------------------------------------------------------------------
  reactToTake: r({ method: "PUT", path: "/takes/:takeId/reactions/:kind", access: "member", limit: "react",
    params: ReactionParams, response: ReactionSummary, status: 200,
    summary: "React. Want to go, Happy you went and Love your writing need a mutual follow." }),
  unreactToTake: r({ method: "DELETE", path: "/takes/:takeId/reactions/:kind", access: "member", limit: "react",
    params: ReactionParams, response: ReactionSummary, status: 200, summary: "Take a reaction back." }),
  listTakeComments: r({ method: "GET", path: "/takes/:takeId/comments", access: "public", limit: "read",
    params: TakeParams, query: CommentsQuery, response: CommentList, status: 200, summary: "Comments, oldest first." }),
  createTakeComment: r({ method: "POST", path: "/takes/:takeId/comments", access: "member", limit: "comment",
    params: TakeParams, body: CreateCommentBody, response: CommentResponse, status: 201,
    summary: "Comment on a Take. Only the Take's author may reply to a comment." }),
  deleteTakeComment: r({ method: "DELETE", path: "/takes/:takeId/comments/:commentId", access: "member", limit: "comment",
    params: CommentParams, response: Ok, status: 200, summary: "Delete your comment." }),
  voteTakeComment: r({ method: "PUT", path: "/takes/:takeId/comments/:commentId/vote", access: "member", limit: "react",
    params: CommentParams, body: VoteCommentBody, response: CommentResponse, status: 200,
    summary: "Vote a comment up (1), down (-1) or clear your vote (0)." }),
  putVenueReply: r({ method: "PUT", path: "/takes/:takeId/reply", access: "member", limit: "comment", params: TakeParams,
    body: PutReplyBody, response: ReplyResponse, status: 200,
    summary: "The claimed venue's one public reply; editable for 48 hours." }),
  deleteVenueReply: r({ method: "DELETE", path: "/takes/:takeId/reply", access: "member", limit: "comment",
    params: TakeParams, response: Ok, status: 200, summary: "Take the venue's reply down." }),

  // Reports, notices, appeals --------------------------------------------------------------------------
  createReport: r({ method: "POST", path: "/reports", access: "user", limit: "report", body: CreateReportBody,
    response: ReportResponse, status: 201, summary: "Report a Take, comment, venue reply or person." }),
  listMyNotices: r({ method: "GET", path: "/me/moderation-notices", access: "user", limit: "read", allowSuspended: true,
    response: NoticeList, status: 200, summary: "What we hid or removed of yours, and why." }),
  appealNotice: r({ method: "POST", path: "/me/moderation-notices/:noticeId/appeal", access: "user", limit: "report", allowSuspended: true,
    params: z.strictObject({ noticeId: Uuid }), body: AppealBody, response: NoticeResponse, status: 200,
    summary: "Appeal a decision, once." }),

  // Blocks (modules/blocks) -----------------------------------------------------------------------------
  listBlocks: r({ method: "GET", path: "/me/blocks", access: "member", limit: "read", response: BlockList, status: 200,
    summary: "People you blocked, newest first. Nobody else can see this list." }),
  getBlockEffects: r({ method: "GET", path: "/users/:userId/block", access: "member", limit: "read", params: z.strictObject({ userId: Uuid }),
    response: BlockEffects, status: 200, summary: "Before you block: your own Plans and Crews this person would be taken out of." }),
  blockUser: r({ method: "PUT", path: "/users/:userId/block", access: "member", limit: "write", params: z.strictObject({ userId: Uuid }),
    response: BlockResponse, status: 200, summary: "Block a person. They are never told. Twice is fine." }),
  unblockUser: r({ method: "DELETE", path: "/users/:userId/block", access: "member", limit: "write", params: z.strictObject({ userId: Uuid }),
    response: BlockResponse, status: 200, summary: "Take your own block off. Nothing comes back by itself. Twice is fine." }),

  // Staff -----------------------------------------------------------------------------------------------
  staffModerationQueue: r({ method: "GET", path: "/staff/moderation/queue", access: "staff", staffRoles: MOD, limit: "staff",
    query: QueueQuery, response: Queue, status: 200, summary: "Open reports, most urgent first." }),
  staffDecideReport: r({ method: "POST", path: "/staff/moderation/reports/:reportId/decision", access: "staff",
    staffRoles: MOD, limit: "staff", params: z.strictObject({ reportId: Uuid }), body: DecideBody,
    response: DecideResponse, status: 200,
    summary: "Decide a report, and the other open reports on the item that were on screen (`alsoRead`); the author is told why and may appeal once." }),
  staffAppeals: r({ method: "GET", path: "/staff/moderation/appeals", access: "staff", staffRoles: MOD, limit: "staff",
    response: AppealQueue, status: 200, summary: "Appeals waiting, oldest first." }),
  staffDecideAppeal: r({ method: "POST", path: "/staff/moderation/notices/:noticeId/appeal-decision", access: "staff",
    staffRoles: MOD, limit: "staff", params: z.strictObject({ noticeId: Uuid }), body: AppealDecisionBody,
    response: NoticeResponse, status: 200, summary: "Decide an appeal (not by the person who made the decision)." }),
  staffPendingTags: r({ method: "GET", path: "/staff/tags/pending", access: "staff", staffRoles: MOD, limit: "staff",
    response: PendingTags, status: 200, summary: "Custom tags waiting; `ready` once 10 different people used one." }),
  staffDecideTag: r({ method: "POST", path: "/staff/tags/:tagId/decision", access: "staff", staffRoles: MOD, limit: "staff",
    params: z.strictObject({ tagId: Uuid }), body: TagDecisionBody, response: TagDecisionResponse, status: 200,
    summary: "Add a custom tag to the shared list, or turn it down." }),
} as const;

export type TakeRoutes = typeof takeRoutes;
export type TakeRouteName = keyof TakeRoutes;
export type { Method };
