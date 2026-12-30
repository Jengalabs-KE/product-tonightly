import { z } from "zod";
import { AdvisoryNote, AreaAdvisory } from "./advisory";
import { BuzzField } from "./buzz";
import { IsoTime, LatLng, Uuid } from "./common";
import { PointFrom } from "./discovery";

export const PlaceCard = z.object({
  id: Uuid,
  name: z.string(),
  category: z.string(),
  subcategory: z.string().nullable(),
  location: LatLng,
  areaId: Uuid.nullable(),
  priceBand: z.number().int().nullable(),
  pricePerHeadMinor: z.number().int().nullable(),
  currency: z.string().nullable(),
  status: z.string(),
  isClaimed: z.boolean(),
  /** Metres from the `near` point, when one was sent. */
  distanceM: z.number().nullable(),
  /** When the place was last checked, so an old price can say so (U47). Null never; missing from an older API. */
  lastVerified: IsoTime.nullable().optional(),
});

/**
 * A free photo of the place (ps204): from the claimed venue, from the venue's website with its
 * written yes, or from a public Take whose author agreed. `url` is a short-lived signed link.
 * `credit` names the venue or says "From a Take"; it never names a person.
 */
export const PlacePhoto = z.object({
  id: Uuid,
  kind: z.enum(["venue", "venue_site", "take"]),
  url: z.string(),
  credit: z.string(),
  /** The venue page a website photo came from; null for the others. */
  pageUrl: z.string().nullable(),
});
export type PlacePhoto = z.infer<typeof PlacePhoto>;

export const Place = PlaceCard.extend({
  address: z.string().nullable(),
  cityId: Uuid.nullable(),
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  website: z.string().nullable(),
  instagram: z.string().nullable(),
  hours: z.record(z.string(), z.unknown()).nullable(),
  bookingMethod: z.string().nullable(),
  groupCapacity: z.number().int().nullable(),
  ageLimit: z.number().int().nullable(),
  description: z.string().nullable(),
  opensOn: z.string().nullable(),
  lastVerified: IsoTime.nullable(),
  lastSeen: IsoTime.nullable(),
  /** Sources we must credit (licence attribution). */
  credits: z.array(z.object({ source: z.string(), licence: z.string(), attribution: z.string().nullable() })),
  /** The social buzz label (pui41); `null` or missing when the place has none. */
  buzz: BuzzField.nullable().optional(),
  /** Vibe tag slugs (VIBE_TAGS) the place's live Takes carry, most used first (pt26). */
  vibes: z.array(z.string()).optional(),
  /**
   * Free photos, best first: venue, venue website, Takes. At most six. Empty (or missing, from an
   * older API) means "No photo yet": the apps show the art, never a stock picture.
   */
  photos: z.array(PlacePhoto).optional(),
  /** pt4: set only during the friends' test, on a real venue: show it and offer no booking. */
  bookingNote: z.string().nullable().optional(),
});
export const PlaceResponse = z.object({ place: Place });

// Venue photos (ps204): staff of a verified claim add and remove their place's photos -------------

export const VenuePhotoType = z.enum(["image/jpeg", "image/png", "image/webp"]);
export const PlacePhotoParams = z.strictObject({ placeId: Uuid });
export const PlacePhotoItemParams = z.strictObject({ placeId: Uuid, photoId: Uuid });

export const VenuePhotoUploadBody = z.strictObject({
  contentType: VenuePhotoType,
  bytes: z.number().int().positive(),
});
export const VenuePhotoUpload = z.object({
  bucket: z.literal("place-photos"),
  /** "<place id>/<random id>.<ext>": send it to addVenuePhoto once the upload is done. */
  path: z.string(),
  /** One-time signed link: PUT the file to it. */
  uploadUrl: z.string(),
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  expiresAt: IsoTime,
  maxBytes: z.number().int(),
});
export const AddVenuePhotoBody = z.strictObject({
  path: z.string().min(3).max(300),
  contentType: VenuePhotoType,
  /**
   * "This is our photo, we may share it, and anyone who can be recognised in it agreed."
   * Required: the photo is not added without the tick.
   */
  consent: z.literal(true),
});
export const VenuePhotoResponse = z.object({
  photo: z.object({ id: Uuid, placeId: Uuid, credit: z.string(), createdAt: IsoTime }),
});

const Near = z
  .string()
  .regex(/^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/, "near is lat,lng")
  .transform((s) => {
    const [lat, lng] = s.split(",").map(Number);
    return { lat: lat!, lng: lng! };
  })
  .pipe(LatLng);

export const PlaceSearchQuery = z.strictObject({
  q: z.string().trim().min(2).max(80).optional(),
  category: z.string().regex(/^[a-z_]+$/).optional(),
  /**
   * Left out, the search is for going-out places: everyday places (shops, offices, clinics) come back
   * only with `category=other`. `all` searches every place (a venue owner finding their own).
   */
  scope: z.enum(["all"]).optional(),
  near: Near.optional(),
  /**
   * Where `near` came from, as the feeds have it. `device` (the phone's own reading) needs the location consent: without
   * it the server leaves the point out. Unlike the feeds, missing means "not said" and changes nothing: older builds.
   */
  pointFrom: PointFrom.optional(),
  radiusM: z.coerce.number().int().min(100).max(50_000).default(3000),
  cityId: Uuid.optional(),
  /** One area of the city (ps25). Missing: every area. */
  areaId: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const PlaceList = z.object({ places: z.array(PlaceCard) });

/** The areas of a city (ps25), for the area switcher: by city slug (default Nairobi) or ID. */
export const AreaListQuery = z.strictObject({
  city: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, "a lower-case word").default("nairobi"),
  cityId: Uuid.optional(),
});
export const Area = z.object({ id: Uuid, name: z.string(), slug: z.string() });
export const AreaList = z.object({ areas: z.array(Area) });

export const EventCard = z.object({
  id: Uuid,
  title: z.string(),
  category: z.string(),
  startsAt: IsoTime,
  endsAt: IsoTime.nullable(),
  placeId: Uuid.nullable(),
  venueText: z.string().nullable(),
  priceFromMinor: z.number().int().nullable(),
  currency: z.string().nullable(),
  status: z.string(),
  label: z.enum(["verified", "found", "unconfirmed"]),
  lastChecked: IsoTime.nullable(),
  /** Who runs it, as recorded; null when we hold none. Missing from an older server. */
  organiserName: z.string().nullable().optional(),
  /** Set when the event's area has a "warn" advisory on its day: the line to show with it. */
  advisory: AdvisoryNote.optional(),
  /**
   * Where we found it, shown as "via NAME": only a source whose credit we hold, one per event. `url` opens the event
   * there (https), or is null when we hold no such link. Missing when there is no credit, and from an older server.
   */
  source: z.object({ name: z.string(), url: z.string().nullable() }).optional(),
});
export const Event = EventCard.extend({
  description: z.string().nullable(),
  ticketUrl: z.string().nullable(),
  organiserName: z.string().nullable(),
  performers: z.array(z.string()),
  ageLimit: z.number().int().nullable(),
  dressCode: z.string().nullable(),
  cityId: Uuid.nullable(),
  timeZone: z.string(),
  /** The social buzz label (pui41); `null` or missing when the event has none. */
  buzz: BuzzField.nullable().optional(),
  /** pt4: set only during the friends' test, on a real venue: show it and offer no booking. */
  bookingNote: z.string().nullable().optional(),
});
export const EventResponse = z.object({ event: Event });
export const EventListQuery = z.strictObject({
  /** Missing: events that start from now on (an event leaves the list when it starts, ps25). */
  from: IsoTime.optional(),
  to: IsoTime.optional(),
  cityId: Uuid.optional(),
  placeId: Uuid.optional(),
  /** One area of the city, through the event's place (ps25). Missing: every area. */
  areaId: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export const EventList = z.object({
  events: z.array(EventCard),
  /** Area advisories on during the listed range; events in a hidden area on their day are left out. */
  advisories: z.array(AreaAdvisory).optional(),
});
