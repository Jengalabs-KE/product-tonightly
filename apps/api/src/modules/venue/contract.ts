/**
 * The venue listing contract (plan/19 row 2.10): a verified venue's owner or manager reads, changes
 * and confirms the listing. Same shape as `packages/contracts/src/routes.ts`, so the file can move
 * there unchanged. It imports only zod and the shared pieces of the contract, never API code, so the
 * venue web page's drift test can read it too.
 *
 * Shapes match `apps/web/app/(venue)/_lib/types.ts` (`ListingResponse`, `UpdateListingBody`,
 * `ConfirmListingBody`).
 */
import { IsoTime, Uuid, type RouteDef } from "@tonightly/contracts";
import { z } from "zod";

export const DAY_KEYS = ["0", "1", "2", "3", "4", "5", "6"] as const;
export const BOOKING_METHODS = ["whatsapp", "call", "walk_in", "partner", "tickets"] as const;
export const OPEN_STATUSES = ["open", "closed_temporarily"] as const;

/** Every field a venue may set, in the order the page shows them. */
export const LISTING_FIELDS = [
  "hours", "specialDays", "status", "reopensOn", "phone", "whatsapp", "website", "instagram", "bookingMethod",
  "priceBand", "pricePerHeadMinor", "groupCapacity", "ageLimit", "description", "tags", "parkingNote", "securityNote",
] as const;
export type ListingFieldName = (typeof LISTING_FIELDS)[number];

/** Opening hours as stored: {"0": ["12:00-22:30"], ..., "6": []}, 0 = Monday. Answers carry all seven days. */
export const WeekHours = z.record(z.enum(DAY_KEYS), z.array(z.string()));
/** An edit may leave days out (they are stored as closed). */
const WeekHoursIn = z.partialRecord(z.enum(DAY_KEYS), z.array(z.string().max(20)).max(10));

export const SpecialDay = z.strictObject({ date: z.string().max(20), ranges: z.array(z.string().max(20)).max(10), note: z.string().max(400).nullable() });

export const ListingFields = z.object({
  hours: WeekHours.nullable(),
  specialDays: z.array(SpecialDay),
  status: z.enum(OPEN_STATUSES),
  reopensOn: z.string().nullable(),
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  website: z.string().nullable(),
  instagram: z.string().nullable(),
  bookingMethod: z.enum(BOOKING_METHODS).nullable(),
  priceBand: z.number().int().nullable(),
  pricePerHeadMinor: z.number().int().nullable(),
  groupCapacity: z.number().int().nullable(),
  ageLimit: z.number().int().nullable(),
  description: z.string().nullable(),
  tags: z.array(z.string()),
  parkingNote: z.string().nullable(),
  securityNote: z.string().nullable(),
});

/**
 * An edit: only the fields named in `ListingFields`, each with its plain type. A field not on the
 * list is refused here; the value rules (lengths, hours, https links, phone, tags) are in rules.ts.
 */
export const UpdateListingBody = z.strictObject({
  hours: WeekHoursIn.nullable(),
  specialDays: z.array(SpecialDay).max(60),
  status: z.string().max(40),
  reopensOn: z.string().max(10).nullable(),
  phone: z.string().max(40).nullable(),
  whatsapp: z.string().max(40).nullable(),
  website: z.string().max(400).nullable(),
  instagram: z.string().max(40).nullable(),
  bookingMethod: z.string().max(20).nullable(),
  priceBand: z.number().nullable(),
  pricePerHeadMinor: z.number().nullable(),
  groupCapacity: z.number().nullable(),
  ageLimit: z.number().nullable(),
  description: z.string().max(2000).nullable(),
  tags: z.array(z.string().max(40)).max(40),
  parkingNote: z.string().max(1000).nullable(),
  securityNote: z.string().max(1000).nullable(),
}).partial();
export type UpdateListingBody = z.infer<typeof UpdateListingBody>;

export const ConfirmListingBody = z.strictObject({
  fields: z.array(z.enum(LISTING_FIELDS)).min(1).max(LISTING_FIELDS.length),
  /** The web address the venue saw when it said "this is right". Another one stored since is refused. Older pages leave it out. */
  website: z.string().max(2000).nullish(),
});

export const FieldSourceKind = z.enum(["venue", "ours", "open", "partner", "public_page", "vendor"]);
export const FieldSource = z.object({ kind: FieldSourceKind, label: z.string(), at: IsoTime.nullable() });
export type FieldSource = z.infer<typeof FieldSource>;

export const Photo = z.object({
  id: Uuid, url: z.string(), origin: z.enum(["venue", "user", "partner", "link_only"]), credit: z.string().nullable(), createdAt: IsoTime,
});

export const Listing = z.object({
  placeId: Uuid,
  name: z.string(),
  category: z.string(),
  subcategory: z.string().nullable(),
  address: z.string().nullable(),
  areaName: z.string().nullable(),
  currency: z.string(),
  role: z.enum(["owner", "manager", "host"]),
  fields: ListingFields,
  sources: z.partialRecord(z.enum(LISTING_FIELDS), FieldSource),
  photos: z.array(Photo),
  tagOptions: z.array(z.object({ slug: z.string(), label: z.string(), group: z.string() })),
  lastVerified: IsoTime.nullable(),
  /** False while nobody has checked the website: the public page leaves it out until the venue confirms it. */
  websiteOnPage: z.boolean(),
  stale: z.array(z.enum(LISTING_FIELDS)),
  menu: z.object({ items: z.number().int(), confirmed: z.number().int(), updatedAt: IsoTime.nullable() }),
});
export type Listing = z.infer<typeof Listing>;
export const ListingResponse = z.object({ listing: Listing });
export type ListingResponse = z.infer<typeof ListingResponse>;

export const VenueParams = z.strictObject({ placeId: Uuid });

const r = <const T extends RouteDef>(def: T): T => def;

export const venueListingRoutes = {
  getVenueListing: r({
    method: "GET", path: "/venues/:placeId/listing", access: "member", limit: "read", params: VenueParams,
    response: ListingResponse, status: 200,
    summary: "The listing as the venue's owner or manager sees it: each value, where it came from, what is out of date.",
  }),
  updateVenueListing: r({
    method: "PATCH", path: "/venues/:placeId/listing", access: "member", limit: "write", params: VenueParams,
    body: UpdateListingBody, response: ListingResponse, status: 200,
    summary: "Change listing fields. Stored as the venue's own answer, which beats every other source; null clears it.",
  }),
  confirmVenueListing: r({
    method: "POST", path: "/venues/:placeId/listing/confirm", access: "member", limit: "write", params: VenueParams,
    body: ConfirmListingBody, response: ListingResponse, status: 200,
    summary: "\"Still right\": marks the named fields as checked by the venue now, without changing them.",
  }),
} as const;
export type VenueListingRoutes = typeof venueListingRoutes;
export type VenueListingRouteName = keyof VenueListingRoutes;
