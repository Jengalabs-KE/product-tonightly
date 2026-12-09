import { z } from "zod";
import { BuzzField } from "./buzz";
import { IsoTime, LatLng, Uuid } from "./common";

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
});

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
});
export const PlaceResponse = z.object({ place: Place });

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
<<<<<<< HEAD
  /** Leave everyday places (category "other") out. Ignored when `category` is set. */
  goingOut: z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1").optional(),
=======
  /**
   * Left out, the search is for going-out places: everyday places (shops, offices, clinics) come back
   * only with `category=other`. `all` searches every place (a venue owner finding their own).
   */
  scope: z.enum(["all"]).optional(),
>>>>>>> origin/main
  near: Near.optional(),
  radiusM: z.coerce.number().int().min(100).max(50_000).default(3000),
  cityId: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const PlaceList = z.object({ places: z.array(PlaceCard) });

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
});
export const EventResponse = z.object({ event: Event });
export const EventListQuery = z.strictObject({
  from: IsoTime.optional(),
  to: IsoTime.optional(),
  cityId: Uuid.optional(),
  placeId: Uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export const EventList = z.object({ events: z.array(EventCard) });
