import { z } from "zod";
import { IsoTime, Uuid } from "./common";
import { EventCard, PlaceCard } from "./places";

/**
 * Trending now (pltrend): new and trending events and places by city. Built hourly from real counts
 * only (saves, Takes, RSVPs, pitches and picks in Plans, link-outs, outside mentions, new listing
 * sources); shown only after a person publishes it in the admin queue. A city with nothing published
 * gets an empty list. Pitch and pick counts are counts only, and never below 3.
 */
export const TrendingKind = z.enum(["place", "event"]);
export const TrendingSignal = z.enum(["save", "take", "rsvp", "link_out", "buzz_mention", "new_source", "pitch", "pick"]);
export const TrendingReason = z.object({ signal: TrendingSignal, count: z.number().int().nonnegative() });

/** The city by id or by slug ("nairobi"); with neither, the launch city. */
export const TrendingQuery = z.strictObject({
  cityId: Uuid.optional(),
  city: z.string().regex(/^[a-z0-9-]{2,60}$/).optional(),
  kind: TrendingKind,
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const TrendingItem = z.object({
  kind: TrendingKind,
  rank: z.number().int().positive(),
  /** Real counts behind the rank, largest first. */
  reasons: z.array(TrendingReason),
  /** An event discovery found in the last three days. */
  isNew: z.boolean(),
  /** Exactly one of the two, by kind. */
  place: PlaceCard.nullable(),
  event: EventCard.nullable(),
});

export const TrendingResponse = z.object({
  kind: TrendingKind,
  cityId: Uuid,
  /** The hour the listed items were counted; left out with nothing listed. */
  countedAt: IsoTime.nullable().optional(),
  items: z.array(TrendingItem),
});

export const TrendingEntryStatus = z.enum(["waiting", "published", "rejected", "ended", "withdrawn"]);
export const TrendingQueueQuery = z.strictObject({
  status: TrendingEntryStatus.default("waiting"),
  cityId: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
export const TrendingQueueEntry = z.object({
  id: Uuid,
  kind: TrendingKind,
  itemId: Uuid,
  cityId: Uuid,
  title: z.string().nullable(),
  rank: z.number().int(),
  score: z.number(),
  why: z.enum(["new_event", "entered", "rising"]),
  reasonText: z.string(),
  reasons: z.array(TrendingReason),
  status: TrendingEntryStatus,
  onList: z.boolean(),
  createdAt: IsoTime,
  decidedAt: IsoTime.nullable(),
  decidedHow: z.enum(["staff", "auto"]).nullable(),
  publishedAt: IsoTime.nullable(),
});
export const TrendingQueueResponse = z.object({ entries: z.array(TrendingQueueEntry) });

export const TrendingDecideParams = z.strictObject({ entryId: Uuid });
export const TrendingDecideBody = z
  .strictObject({
    decision: z.enum(["publish", "reject", "withdraw"]),
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .refine((b) => b.decision === "publish" || b.reason !== undefined, { message: "A reject or take-down needs a reason.", path: ["reason"] });
export const TrendingDecideResponse = z.object({ id: Uuid, status: TrendingEntryStatus });

export const TrendingRunResponse = z.object({
  hour: IsoTime,
  items: z.number().int().optional(),
  queued: z.number().int().optional(),
  published: z.number().int().optional(),
  ended: z.number().int().optional(),
  runs: z.number().int().optional(),
  skipped: z.string().optional(),
});
