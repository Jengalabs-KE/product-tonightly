/**
 * Things to do (docs/product/20-explore-and-things-to-do.md): the facts and links we hold about one,
 * for its card and its page. Only listed ones are ever returned.
 */
import { z } from "zod";
import { IsoTime, LatLng, Uuid } from "./common";

export const ActivityCard = z.object({
  id: Uuid,
  title: z.string(),
  kind: z.string(),
  kindName: z.string(),
  areaName: z.string().nullable(),
  /** The venue's name, only while the venue is listed. */
  placeName: z.string().nullable(),
  /** Both 0 only when a source says it is free; both null when no source states a price. */
  priceMinMinor: z.number().int().nonnegative().nullable(),
  priceMaxMinor: z.number().int().nonnegative().nullable(),
  currency: z.string().length(3).nullable(),
  checkedAt: IsoTime.nullable(),
});
export type ActivityCard = z.infer<typeof ActivityCard>;

export const Activity = ActivityCard.extend({
  placeId: Uuid.nullable(),
  location: LatLng.nullable(),
  dayParts: z.array(z.enum(["morning", "afternoon", "sundowner", "evening", "late"])),
  durationMinMinutes: z.number().int().positive().nullable(),
  durationMaxMinutes: z.number().int().positive().nullable(),
  bestAt: z.enum(["sunrise", "sunset"]).nullable(),
  bookingMethod: z.enum(["walk_in", "link", "call", "partner"]).nullable(),
  bookingUrl: z.string().nullable(),
  setting: z.enum(["indoor", "outdoor", "both"]).nullable(),
  groupMin: z.number().int().positive().nullable(),
  groupMax: z.number().int().positive().nullable(),
  ageLimit: z.number().int().nonnegative().nullable(),
  goodWithKids: z.boolean().nullable(),
  sources: z.array(z.object({ name: z.string(), url: z.string().nullable(), checkedAt: IsoTime.nullable() })),
});
export type Activity = z.infer<typeof Activity>;

export const ActivityListQuery = z.strictObject({
  city: z.string().min(1).max(60).default("nairobi"),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});
export const ActivityCardList = z.object({ activities: z.array(ActivityCard) });
export const ActivityResponse = z.object({ activity: Activity });
