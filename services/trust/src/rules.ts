/**
 * The numbers behind Takes (docs/product/06 and plan/03 section 10.3). The API reads the live
 * values from `app_config` where a key exists, and falls back to these.
 */
export const TAKE_RULES = {
  /** "Max 5 reviews a day per user": a rolling 24 hours, deleted Takes included. */
  perDay: 5,
  /** "Max 1 review per venue per 30 days (updates allowed)". */
  perTargetDays: 30,
  maxTextChars: 2000,
  maxTags: 15,
  maxCustomTags: 5,
  maxPhotos: 6,
  maxCommentChars: 1000,
  maxReplyChars: 1000,
  /** A venue may edit its reply for 48 hours. */
  replyEditHours: 48,
  /** A location check counts for a Take for 7 days. */
  locationCheckDays: 7,
  /** How close the phone must be to the venue's point, before adding the reported accuracy. */
  locationRadiusM: 150,
  /** Checks with a worse accuracy than this do not pass. */
  locationMaxAccuracyM: 100,
  /** A booking counts for a Take for 30 days after its slot. */
  bookingEvidenceDays: 30,
  /** Owners and staff cannot review close competitors within this distance. */
  competitorRadiusM: 1000,
  /** A new custom tag joins the shared list after this many different people use it, and a moderator's yes. */
  customTagUsers: 10,
  /** "Ratings with fewer than 5 Tonightly reviews show New on Tonightly". */
  minTakesForNumber: 5,
  /** The notice of removals for breaking the rules shows for 90 days. */
  removedNoticeDays: 90,
  /** An author has this long to appeal a decision. */
  appealDays: 30,
} as const;

export type VerificationLevel = "v0" | "v1" | "v2" | "v3";

export const VERIFICATION_BADGE: Record<VerificationLevel, string | null> = {
  v0: null,
  v1: "Visited",
  v2: "Booked with Tonightly",
  v3: "Verified receipt",
};
