/**
 * B44v: the venue page's routes (claim your listing, then keep it right). The page is B20's
 * (apps/web/app/(venue)/); its shapes and rules are in that folder's README, "Proposed routes".
 * Claims, verification and the WhatsApp booking opt-in are B22's routes (apps/api/src/modules/
 * whatsapp/contract.ts); Takes and the one reply are B30's.
 *
 * Every route here is for a signed-in member, and the API checks the venue rule on each:
 * the caller must be on the venue's team (`venue_staff`) at a place with a verified claim; reads
 * are open to owner, manager and host; writes to owner and manager only. Anyone else gets 403.
 *
 * Not yet in `routes` (index.ts): the API mounts this table with its own binder (mountVenues).
 * The integrator can spread `venueRoutes` into `routes` and export this file from index.ts.
 */
import { z } from "zod";
import { IsoDate, IsoTime, Ok, Uuid } from "./common";
import type { RouteDef } from "./routes";

const r = <const T extends RouteDef>(def: T): T => def;

// Limits shared by the API and the page ------------------------------------------------------------

export const VENUE_LIMITS = {
  description: 600,
  note: 200,
  tags: 15,
  groupCapacityMax: 2000,
  pricePerHeadMinorMax: 100_000_00,
  photosPerVenue: 30,
  photosPerCall: 10,
  menuPages: 6,
  dishes: 400,
  requestDetailMin: 10,
  requestDetailMax: 1000,
  openRequestsPerDay: 5,
  uploadMinutes: 10,
} as const;

export const UPLOAD_RULES = {
  photo: { bucket: "place-photos", types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 8 * 1024 * 1024 },
  menu: { bucket: "venue-menus", types: ["image/jpeg", "image/png", "image/webp", "application/pdf"], maxBytes: 15 * 1024 * 1024 },
  claim_document: { bucket: "venue-claims", types: ["image/jpeg", "image/png", "application/pdf"], maxBytes: 10 * 1024 * 1024 },
} as const;

// Your venues ----------------------------------------------------------------------------------------

export const VenueStaffRole = z.enum(["owner", "manager", "host"]);
export const MyVenue = z.object({
  placeId: Uuid,
  name: z.string(),
  areaName: z.string().nullable(),
  category: z.string(),
  role: VenueStaffRole,
});
export const MyVenueList = z.object({ venues: z.array(MyVenue) });

// The listing editor -------------------------------------------------------------------------------------

const TIME_RANGE = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;
export const HoursRange = z.string().regex(TIME_RANGE, "Use times like 12:00-22:30.").refine((s) => s.slice(0, 5) !== s.slice(6), "Opening and closing can't be the same time.");
const DayRanges = z.array(HoursRange).max(3);
/** {"0": ["12:00-22:30"], ..., "6": []}, 0 = Monday. */
export const WeekHours = z.strictObject({
  "0": DayRanges, "1": DayRanges, "2": DayRanges, "3": DayRanges, "4": DayRanges, "5": DayRanges, "6": DayRanges,
});
/** In an edit, a day left out is closed. */
export const WeekHoursInput = WeekHours.partial();
export const SpecialDay = z.strictObject({
  date: IsoDate,
  ranges: DayRanges,
  note: z.string().trim().max(80).nullable(),
});
export const BookingMethod = z.enum(["whatsapp", "call", "walk_in", "partner", "tickets"]);
export const OpenStatus = z.enum(["open", "closed_temporarily"]);
/** What the listing shows. Only open and closed_temporarily can be set by the venue; the rest are read-only. */
export const ListingStatus = z.enum(["open", "closed_temporarily", "opening_soon", "closed_permanently", "unverified"]);

const Phone = z.string().trim().regex(/^\+?[0-9 ()-]{9,20}$/, "Check the number, like 0712 345 678 or +254 712 345 678.");
const HttpsUrl = z.url({ protocol: /^https$/, hostname: /\./ }).max(500);
const Handle = z.string().trim().regex(/^@?[A-Za-z0-9._]{1,30}$/, "Just the handle, like @saffronyard.");
const Note = z.string().trim().max(VENUE_LIMITS.note);

export const ListingFields = z.object({
  hours: WeekHours.nullable(),
  specialDays: z.array(SpecialDay).max(30),
  status: ListingStatus,
  reopensOn: IsoDate.nullable(),
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  website: z.string().nullable(),
  instagram: z.string().nullable(),
  bookingMethod: BookingMethod.nullable(),
  priceBand: z.number().int().nullable(),
  pricePerHeadMinor: z.number().int().nullable(),
  groupCapacity: z.number().int().nullable(),
  ageLimit: z.number().int().nullable(),
  description: z.string().nullable(),
  tags: z.array(z.string()),
  parkingNote: z.string().nullable(),
  securityNote: z.string().nullable(),
});
export const LISTING_FIELD_NAMES = Object.keys(ListingFields.shape) as (keyof typeof ListingFields.shape)[];
export const ListingFieldName = z.enum(LISTING_FIELD_NAMES as [keyof typeof ListingFields.shape, ...(keyof typeof ListingFields.shape)[]]);

/** An edit: only the fields sent change. Blank text is sent as null (cleared). */
export const UpdateListingBody = z
  .strictObject({
    hours: WeekHoursInput.nullable(),
    specialDays: z.array(SpecialDay).max(30),
    status: OpenStatus,
    reopensOn: IsoDate.nullable(),
    phone: Phone.nullable(),
    whatsapp: Phone.nullable(),
    website: HttpsUrl.nullable(),
    instagram: Handle.nullable(),
    bookingMethod: BookingMethod.nullable(),
    priceBand: z.number().int().min(1).max(4).nullable(),
    pricePerHeadMinor: z.number().int().positive().max(VENUE_LIMITS.pricePerHeadMinorMax).nullable(),
    groupCapacity: z.number().int().min(2).max(VENUE_LIMITS.groupCapacityMax).nullable(),
    ageLimit: z.number().int().min(0).max(25).nullable(),
    description: z.string().trim().max(VENUE_LIMITS.description)
      .refine((s) => !/(\+?\d[\d\s-]{8,}\d)/.test(s), "Put numbers in the contact fields, not the description.").nullable(),
    tags: z.array(z.string().regex(/^[a-z0-9-]{1,40}$/)).max(VENUE_LIMITS.tags),
    parkingNote: Note.nullable(),
    securityNote: Note.nullable(),
  })
  .partial()
  .refine((b) => Object.keys(b).length > 0, { message: "Nothing to change." });

export const ConfirmListingBody = z.strictObject({ fields: z.array(ListingFieldName).min(1).max(LISTING_FIELD_NAMES.length) });

export const FieldSource = z.object({
  kind: z.enum(["venue", "ours", "open", "partner", "public_page", "vendor"]),
  label: z.string(),
  at: IsoTime.nullable(),
});

export const Photo = z.object({
  id: Uuid,
  url: z.string(),
  origin: z.enum(["venue", "user", "partner", "link_only"]),
  credit: z.string().nullable(),
  createdAt: IsoTime,
});

export const Listing = z.object({
  placeId: Uuid,
  name: z.string(),
  category: z.string(),
  subcategory: z.string().nullable(),
  address: z.string().nullable(),
  areaName: z.string().nullable(),
  currency: z.string(),
  role: VenueStaffRole,
  fields: ListingFields,
  sources: z.partialRecord(ListingFieldName, FieldSource),
  photos: z.array(Photo),
  tagOptions: z.array(z.object({ slug: z.string(), label: z.string(), group: z.string() })),
  lastVerified: IsoTime.nullable(),
  stale: z.array(ListingFieldName),
  menu: z.object({ items: z.number().int(), confirmed: z.number().int(), updatedAt: IsoTime.nullable() }),
});
export const ListingResponse = z.object({ listing: Listing });

// Uploads ----------------------------------------------------------------------------------------------------

export const UploadPurpose = z.enum(["photo", "menu", "claim_document"]);
export const StartUploadBody = z.strictObject({
  purpose: UploadPurpose,
  contentType: z.string().max(60),
  bytes: z.number().int().positive(),
});
export const Upload = z.object({
  uploadUrl: z.string(),
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  path: z.string(),
  expiresAt: IsoTime,
});
const UploadPath = z.string().regex(/^[A-Za-z0-9/_.-]{3,200}$/).refine((s) => !s.includes(".."));
export const AddPhotosBody = z.strictObject({ paths: z.array(UploadPath).min(1).max(VENUE_LIMITS.photosPerCall) });
export const PhotoList = z.object({ photos: z.array(Photo) });

// Menu and allergens --------------------------------------------------------------------------------------------

export const Allergen = z.enum(["peanut", "tree_nut", "gluten", "dairy", "egg", "fish", "shellfish", "soy", "sesame"]);
export const DietLabel = z.enum(["vegetarian", "vegan", "halal", "jain"]);

export const MenuItem = z.object({
  id: Uuid,
  name: z.string(),
  section: z.string().nullable(),
  priceMinor: z.number().int().nullable(),
  dietLabels: z.array(DietLabel),
  allergens: z.array(Allergen),
  mayContain: z.array(Allergen),
  mayContainFromMenu: z.array(Allergen),
  allergensConfirmed: z.boolean(),
});
export const Menu = z.object({
  id: Uuid,
  source: z.enum(["venue_upload", "venue_site"]),
  updatedAt: IsoTime,
  confirmedAt: IsoTime.nullable(),
  items: z.array(MenuItem),
});
export const DraftItem = z.object({
  key: z.string(),
  name: z.string(),
  section: z.string().nullable(),
  priceMinor: z.number().int().nullable(),
  confidence: z.number().min(0).max(1),
  dietLabels: z.array(DietLabel),
  mayContain: z.array(Allergen),
  note: z.string().nullable(),
});
export const MenuDraft = z.object({
  id: Uuid,
  status: z.enum(["reading", "ready", "failed"]),
  readFrom: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("upload"), files: z.number().int() }),
    z.object({ kind: z.literal("link"), url: z.string() }),
  ]),
  items: z.array(DraftItem),
  failure: z.string().nullable(),
  createdAt: IsoTime,
});
export const MenuResponse = z.object({ menu: Menu.nullable(), draft: MenuDraft.nullable() });
export const StartExtractionBody = z
  .strictObject({
    paths: z.array(UploadPath).min(1).max(VENUE_LIMITS.menuPages).optional(),
    link: HttpsUrl.optional(),
  })
  .refine((b) => !!b.paths !== !!b.link, { message: "Upload the menu or paste one link." });
export const DraftResponse = z.object({ draft: MenuDraft });

export const PublishItem = z.strictObject({
  id: Uuid.optional(),
  name: z.string().trim().min(1).max(120),
  section: z.string().trim().max(60).nullable(),
  priceMinor: z.number().int().min(0).max(999_999_00).nullable(),
  dietLabels: z.array(DietLabel).max(4),
  allergens: z.array(Allergen).max(9),
  mayContain: z.array(Allergen).max(9),
  allergensConfirmed: z.boolean(),
});
export const PublishMenuBody = z.strictObject({
  items: z.array(PublishItem).max(VENUE_LIMITS.dishes),
  fromDraftId: Uuid.optional(),
});

// Bookings from Plansy (read-only) -----------------------------------------------------------------------------

export const VenueBookingState = z.enum([
  "sending", "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "needs_info",
  "counter_offered", "deposit_info", "human_review", "confirmed", "declined", "no_reply", "expired",
  "send_failed", "withdrawn", "cancelled_by_user", "cancelled_by_venue", "venue_opted_out", "completed", "no_show",
]);
export const VenueBooking = z.object({
  id: Uuid,
  code: z.string(),
  state: VenueBookingState,
  slot: IsoTime,
  partySize: z.number().int(),
  tableName: z.string().nullable(),
  route: z.enum(["whatsapp", "self_whatsapp", "call_self", "walk_in", "tickets", "human", "partner"]),
  requestedAt: IsoTime,
});
export const BookingWhen = z.enum(["upcoming", "past"]);
export const VenueBookingsQuery = z.strictObject({ when: BookingWhen.default("upcoming"), before: Uuid.optional() });
export const BookingList = z.object({ bookings: z.array(VenueBooking), nextBefore: Uuid.nullable() });

// Remove or correct ---------------------------------------------------------------------------------------------

export const RequestKind = z.enum([
  "correct_details", "correct_menu", "end_claim", "remove_event", "remove_photo",
  "not_this_venue", "stop_reading", "closed_for_good", "remove_listing",
]);
export const CreateRequestBody = z.strictObject({
  kind: RequestKind,
  detail: z.string().trim().min(VENUE_LIMITS.requestDetailMin, "Tell us a little more, so we can act on it.").max(VENUE_LIMITS.requestDetailMax),
  link: HttpsUrl.optional(),
});
export const VenueRequest = z.object({
  id: Uuid,
  kind: RequestKind,
  detail: z.string(),
  state: z.enum(["received", "hidden", "removed", "corrected", "rejected", "escalated"]),
  receivedAt: IsoTime,
  dueAt: IsoTime,
  decisionReason: z.string().nullable(),
});
export const RequestResponse = z.object({ request: VenueRequest });
export const RequestList = z.object({ requests: z.array(VenueRequest) });

// The edit log ---------------------------------------------------------------------------------------------------

export const VenueChange = z.object({
  at: IsoTime,
  /** First name of the team member who made the change (or null if the account is gone). */
  by: z.string().nullable(),
  action: z.enum(["listing", "still_right", "photos_added", "photo_removed", "menu"]),
  fields: z.array(z.string()),
});
export const VenueChangeList = z.object({ changes: z.array(VenueChange) });

// Route table ------------------------------------------------------------------------------------------------------

const PlaceParams = z.strictObject({ placeId: Uuid });
const PhotoParams = z.strictObject({ placeId: Uuid, photoId: Uuid });
const DraftParams = z.strictObject({ placeId: Uuid, draftId: Uuid });

export const venueRoutes = {
  listMyVenues: r({ method: "GET", path: "/me/venues", access: "member", limit: "read", response: MyVenueList, status: 200,
    summary: "Venues where you are on the team (verified claims only), with your role." }),
  startClaimUpload: r({ method: "POST", path: "/venue-claims/uploads", access: "member", limit: "write", body: StartUploadBody,
    response: Upload, status: 201, summary: "A one-time upload link for a claim document (B22's POST /venue-claims takes the path)." }),
  getVenueListing: r({ method: "GET", path: "/venues/:placeId/listing", access: "member", limit: "read", params: PlaceParams,
    response: ListingResponse, status: 200, summary: "The listing as the venue's team edits it: values, sources, photos, freshness." }),
  updateVenueListing: r({ method: "PATCH", path: "/venues/:placeId/listing", access: "member", limit: "write", params: PlaceParams,
    body: UpdateListingBody, response: ListingResponse, status: 200,
    summary: "Change listing facts. Publishes at once, resets the freshness date, logged. Owner or manager." }),
  confirmVenueListing: r({ method: "POST", path: "/venues/:placeId/listing/confirm", access: "member", limit: "write",
    params: PlaceParams, body: ConfirmListingBody, response: ListingResponse, status: 200,
    summary: "\"Still right\": the named facts are checked by the venue today. Owner or manager." }),
  startVenueUpload: r({ method: "POST", path: "/venues/:placeId/uploads", access: "member", limit: "write", params: PlaceParams,
    body: StartUploadBody, response: Upload, status: 201, summary: "A one-time upload link for a photo or a menu page. Owner or manager." }),
  addVenuePhotos: r({ method: "POST", path: "/venues/:placeId/photos", access: "member", limit: "write", params: PlaceParams,
    body: AddPhotosBody, response: PhotoList, status: 201, summary: "Attach your finished photo uploads (30 at most). Owner or manager." }),
  deleteVenuePhoto: r({ method: "DELETE", path: "/venues/:placeId/photos/:photoId", access: "member", limit: "write",
    params: PhotoParams, response: PhotoList, status: 200, summary: "Remove one of the venue's own photos. Owner or manager." }),
  getVenueMenu: r({ method: "GET", path: "/venues/:placeId/menu", access: "member", limit: "read", params: PlaceParams,
    response: MenuResponse, status: 200, summary: "The current menu and the latest reading, if any." }),
  startMenuExtraction: r({ method: "POST", path: "/venues/:placeId/menu/extractions", access: "member", limit: "write",
    params: PlaceParams, body: StartExtractionBody, response: DraftResponse, status: 201,
    summary: "Read a menu from uploaded pages or one link. Never allergens. One reading at a time. Owner or manager." }),
  getMenuExtraction: r({ method: "GET", path: "/venues/:placeId/menu/extractions/:draftId", access: "member", limit: "read",
    params: DraftParams, response: DraftResponse, status: 200, summary: "One menu reading." }),
  discardMenuExtraction: r({ method: "DELETE", path: "/venues/:placeId/menu/extractions/:draftId", access: "member",
    limit: "write", params: DraftParams, response: Ok, status: 200, summary: "Throw a reading away. Owner or manager." }),
  publishVenueMenu: r({ method: "PUT", path: "/venues/:placeId/menu", access: "member", limit: "write", params: PlaceParams,
    body: PublishMenuBody, response: MenuResponse, status: 200,
    summary: "Replace the menu. Allergens only on checked dishes; risks read from the menu stay (G4). Owner or manager." }),
  listVenueBookings: r({ method: "GET", path: "/venues/:placeId/bookings", access: "member", limit: "read", params: PlaceParams,
    query: VenueBookingsQuery, response: BookingList, status: 200,
    summary: "Booking requests Plansy sent: time, first name, party size, status. Past goes back 90 days." }),
  createVenueRequest: r({ method: "POST", path: "/venues/:placeId/requests", access: "member", limit: "write",
    params: PlaceParams, body: CreateRequestBody, response: RequestResponse, status: 201,
    summary: "Ask us to remove or correct something. Answered within 24 hours. Owner or manager." }),
  listVenueRequests: r({ method: "GET", path: "/venues/:placeId/requests", access: "member", limit: "read",
    params: PlaceParams, response: RequestList, status: 200, summary: "Your venue's requests and their 24-hour clock." }),
  listVenueChanges: r({ method: "GET", path: "/venues/:placeId/changes", access: "member", limit: "read",
    params: PlaceParams, response: VenueChangeList, status: 200, summary: "Who on the team changed what, newest first (the last 100)." }),
} as const;

export type VenueRoutes = typeof venueRoutes;
export type VenueRouteName = keyof VenueRoutes;
export type VenueStaffRole = z.infer<typeof VenueStaffRole>;
export type ListingFieldName = z.infer<typeof ListingFieldName>;
export type UpdateListingBody = z.infer<typeof UpdateListingBody>;
export type PublishItem = z.infer<typeof PublishItem>;
export type DraftItem = z.infer<typeof DraftItem>;
export type MenuItem = z.infer<typeof MenuItem>;
export type Allergen = z.infer<typeof Allergen>;
export type RequestKind = z.infer<typeof RequestKind>;
