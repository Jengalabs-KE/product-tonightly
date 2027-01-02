/**
 * Things to do (docs/product/20-explore-and-things-to-do.md): the facts and links we hold about one,
 * for its card and its page. Only listed ones are ever returned.
 */
import { z } from "zod";
import { AdvisoryNote } from "./advisory";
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
  /** Set when its area has a "warn" advisory today: the line to show with it. */
  advisory: AdvisoryNote.optional(),
  location: LatLng.nullable().optional(),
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
  /** pt4: set only during the friends' test, on a real venue: show it and offer no booking. */
  bookingNote: z.string().nullable().optional(),
});
export type Activity = z.infer<typeof Activity>;

/** The kinds of thing to do, as the pex20 migration seeds them (app_config `activities.kinds`). */
export const THING_KINDS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "outdoors", label: "Outdoors" },
  { key: "wildlife", label: "Wildlife" },
  { key: "sights_and_culture", label: "Sights and culture" },
  { key: "active_and_sport", label: "Active and sport" },
  { key: "games_and_fun", label: "Games and fun" },
  { key: "classes_and_making", label: "Classes and making" },
  { key: "wellness", label: "Wellness" },
  { key: "family_and_kids", label: "Family and kids" },
  { key: "shows_and_screens", label: "Shows and screens" },
  { key: "views_and_sundowners", label: "Views and sunsets" },
];

const QBool = z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");
const Kinds = z
  .string()
  .max(600)
  .transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.string().regex(/^[a-z0-9_-]{1,60}$/)).min(1).max(12));

/**
 * The list, and the search over it: words and the filters of docs/product/20, section 3. A filter on
 * a fact we do not hold (price, indoor or outdoor, good with kids) leaves the thing out; one with no
 * stated group size or age limit stays in.
 */
export const ActivityListQuery = z
  .strictObject({
    city: z.string().min(1).max(60).default("nairobi"),
    limit: z.coerce.number().int().min(1).max(48).default(12),
    /** Words: the title, the kind, the area and the venue's name. */
    q: z.string().trim().min(1).max(120).optional(),
    /** Kinds of thing to do, comma-separated; any of them. */
    categories: Kinds.optional(),
    /** With lng and radiusKm: only things within the radius of this point (a picked area's centre). */
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().min(0.1).max(100).optional(),
    free: QBool.optional(),
    /** The most a head, in the city's currency (minor units), against the lowest stated price. */
    maxPriceMinor: z.coerce.number().int().min(0).max(100_000_000).optional(),
    groupSize: z.coerce.number().int().min(1).max(100).optional(),
    kids: QBool.optional(),
    /** The youngest person going. */
    minAge: z.coerce.number().int().min(0).max(99).optional(),
    setting: z.enum(["indoor", "outdoor"]).optional(),
    bookable: QBool.optional(),
  })
  .refine((q) => (q.lat === undefined) === (q.lng === undefined) && (q.lat === undefined) === (q.radiusKm === undefined), {
    message: "send lat, lng and radiusKm together",
    path: ["lat"],
  });
export const ActivityCardList = z.object({
  activities: z.array(ActivityCard),
  /** The limit left something out. Rows in a hidden area go after the cut, so the number of rows does not say it. */
  hasMore: z.boolean().optional(),
});
export const ActivityResponse = z.object({ activity: Activity });
