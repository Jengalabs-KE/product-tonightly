/**
 * Shapes the venue page sends and reads. Three kinds, marked on each route in routes.ts:
 *
 * - B22 (on main, apps/api/src/modules/whatsapp/contract.ts): claims and the WhatsApp booking opt-in.
 *   Mirrored here as types because apps/web has no zod; `_tests/contract-drift.test.ts` parses these
 *   shapes with B22's own schemas, so a change there fails here.
 * - B30 (on main, apps/api/src/modules/takes/contract.ts): Takes at the venue and the one reply.
 *   Mirrored the same way (only the fields this page reads).
 * - B44v (packages/contracts/src/venues.ts): the listing editor, photos, menu and allergens,
 *   bookings, remove-or-correct requests, uploads and the change log. Mirrored the same way;
 *   `_tests/contract-drift.test.ts` parses these shapes with B44v's schemas. (The sections below
 *   still say PROPOSED: that is where they were first written, for the mock.)
 */

export type IsoTime = string;
export type Uuid = string;

// B22: claims -------------------------------------------------------------------------------------

export type ClaimMethod = "code" | "site_link" | "documents";
export type ClaimRole = "owner" | "manager";
export type ClaimStatus = "pending" | "verified" | "rejected" | "ended";

export type StartClaimBody = {
  placeId: Uuid;
  method: ClaimMethod;
  role: ClaimRole;
  termsVersion: string;
  whatsappBookings?: boolean;
  siteLink?: string;
  documentPaths?: string[];
};

export type WhatsappCode = { code: string; link: string; numberEndsWith: string; expiresAt: IsoTime };

export type VenueClaim = {
  id: Uuid;
  placeId: Uuid;
  placeName: string;
  method: ClaimMethod;
  role: string | null;
  status: ClaimStatus;
  whatsappBookings: boolean;
  createdAt: IsoTime;
  verifiedAt: IsoTime | null;
};
export type ClaimResponse = { claim: VenueClaim; whatsappCode: WhatsappCode | null };
export type ClaimList = { claims: VenueClaim[] };

// B22: the venue's WhatsApp booking requests --------------------------------------------------------

export type OptInState = "off" | "pending" | "on" | "paused" | "stopped";
export type VenueWhatsapp = {
  state: OptInState;
  numberEndsWith: string | null;
  optedInAt: IsoTime | null;
  how: "claim_flow" | "inbound_message" | "recorded_call" | "recorded_email" | null;
  confirm: WhatsappCode | null;
};
export type VenueWhatsappResponse = { whatsapp: VenueWhatsapp };
export type PutVenueWhatsappBody = { whatsappNumber: string; termsVersion: string; agree: true };

// B30: Takes and the venue's reply (fields this page reads) ----------------------------------------

export type VenueReply = {
  id: Uuid;
  takeId: Uuid;
  placeId: Uuid;
  body: string;
  createdAt: IsoTime;
  updatedAt: IsoTime;
  editableUntil: IsoTime | null;
};
export type Take = {
  id: Uuid;
  target: { kind: "place"; placeId: Uuid } | { kind: "event"; eventId: Uuid };
  author: { id: Uuid; handle: string | null; firstName: string | null; photoPath: string | null } | null;
  formerUser: boolean;
  mine: boolean;
  overall: number;
  criteria: Record<string, number>;
  text: string | null;
  tags: string[];
  verification: { level: "v0" | "v1" | "v2" | "v3"; badge: string | null };
  isSafetyReport: boolean;
  status: "live" | "hidden_pending" | "removed";
  reply: VenueReply | null;
  createdAt: IsoTime;
  editedAt: IsoTime | null;
};
export type TakeList = { takes: Take[]; nextBefore: Uuid | null };
export type ReplyResponse = { reply: VenueReply };
/** The reasons a venue may give (a subset of B30's ReportReason). */
export type ReportReason = "fake" | "incentivised" | "personal_data" | "hate" | "threat" | "off_topic" | "venue_dispute" | "other";
export type CreateReportBody = { targetType: "take"; targetId: Uuid; reason: ReportReason; note?: string };
export type ReportResponse = { report: { id: Uuid; status: "open" | "reviewing" | "actioned" | "dismissed"; createdAt: IsoTime } };

// PROPOSED: your venues ------------------------------------------------------------------------------

export type StaffRole = "owner" | "manager" | "host";
export type MyVenue = {
  placeId: Uuid;
  name: string;
  areaName: string | null;
  category: string;
  role: StaffRole;
};
export type MyVenueList = { venues: MyVenue[] };

// PROPOSED: the listing editor (V4) ---------------------------------------------------------------------

/** Opening hours as the API stores them: {"0": ["12:00-22:30"], ..., "6": []}, 0 = Monday. */
export type WeekHours = Record<"0" | "1" | "2" | "3" | "4" | "5" | "6", string[]>;
/** A holiday or one-off day. `ranges` empty means closed that day. */
export type SpecialDay = { date: string; ranges: string[]; note: string | null };
export type BookingMethod = "whatsapp" | "call" | "walk_in" | "partner" | "tickets";
export type OpenStatus = "open" | "closed_temporarily";
/** What a listing can show; only OpenStatus values can be set by the venue. */
export type ListingStatus = OpenStatus | "opening_soon" | "closed_permanently" | "unverified";

export type ListingFields = {
  hours: WeekHours | null;
  specialDays: SpecialDay[];
  status: ListingStatus;
  /** With closed_temporarily: the day it opens again, if known. */
  reopensOn: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  instagram: string | null;
  bookingMethod: BookingMethod | null;
  priceBand: number | null;
  pricePerHeadMinor: number | null;
  groupCapacity: number | null;
  ageLimit: number | null;
  description: string | null;
  tags: string[];
  parkingNote: string | null;
  securityNote: string | null;
};
export type ListingFieldName = keyof ListingFields;

/** Where the value shown now came from. "venue" once the venue has set or confirmed it. */
export type FieldSource = { kind: "venue" | "ours" | "open" | "partner" | "public_page" | "vendor"; label: string; at: IsoTime | null };

export type Photo = { id: Uuid; url: string; origin: "venue" | "user" | "partner" | "link_only"; credit: string | null; createdAt: IsoTime };

export type Listing = {
  placeId: Uuid;
  name: string;
  category: string;
  subcategory: string | null;
  address: string | null;
  areaName: string | null;
  currency: string;
  /** Your role here: hosts can see everything but change nothing. */
  role: StaffRole;
  fields: ListingFields;
  sources: Partial<Record<ListingFieldName, FieldSource>>;
  photos: Photo[];
  /** The tags a venue may set (the shared list, grouped). */
  tagOptions: Array<{ slug: string; label: string; group: string }>;
  /** Reset by every edit and every "still right" (the freshness date on the public page). */
  lastVerified: IsoTime | null;
  /** Fields that have gone past their check interval (hours 30 days, status 60, menu 90). */
  stale: ListingFieldName[];
  menu: { items: number; confirmed: number; updatedAt: IsoTime | null };
};
export type ListingResponse = { listing: Listing };

export type UpdateListingBody = Partial<ListingFields>;
export type ConfirmListingBody = { fields: ListingFieldName[] };

// PROPOSED: uploads (photos, menus, claim documents) ----------------------------------------------------

export type UploadPurpose = "photo" | "menu" | "claim_document";
export type StartUploadBody = { purpose: UploadPurpose; contentType: string; bytes: number };
export type Upload = { uploadUrl: string; method: "PUT"; headers: Record<string, string>; path: string; expiresAt: IsoTime };

export type AddPhotosBody = { paths: string[] };
export type PhotoList = { photos: Photo[] };

// PROPOSED: menu and allergens (V5) ------------------------------------------------------------------

export type Allergen = "peanut" | "tree_nut" | "gluten" | "dairy" | "egg" | "fish" | "shellfish" | "soy" | "sesame";
export type DietLabel = "vegetarian" | "vegan" | "halal" | "jain";

export type MenuItem = {
  id: Uuid;
  name: string;
  section: string | null;
  priceMinor: number | null;
  dietLabels: DietLabel[];
  /** Venue-confirmed only. */
  allergens: Allergen[];
  /** Risks: from the menu text (locked) or added by the venue. Never removed by a reading. */
  mayContain: Allergen[];
  /** The part of mayContain that came from the menu text and cannot be removed here. */
  mayContainFromMenu: Allergen[];
  allergensConfirmed: boolean;
};
export type Menu = { id: Uuid; source: "venue_upload" | "venue_site"; updatedAt: IsoTime; confirmedAt: IsoTime | null; items: MenuItem[] };

export type DraftItem = {
  key: string;
  name: string;
  section: string | null;
  priceMinor: number | null;
  /** 0 to 1: how sure the reading is. Under 0.8 the row is outlined for a closer look. */
  confidence: number;
  /** Suggested labels; the venue confirms. */
  dietLabels: DietLabel[];
  /** Risks read from the menu ("contains nuts", "may contain traces of sesame"). */
  mayContain: Allergen[];
  /** Words the reading was unsure about, shown under the row. */
  note: string | null;
};
export type MenuDraft = {
  id: Uuid;
  status: "reading" | "ready" | "failed";
  readFrom: { kind: "upload"; files: number } | { kind: "link"; url: string };
  items: DraftItem[];
  failure: string | null;
  createdAt: IsoTime;
};
export type MenuResponse = { menu: Menu | null; draft: MenuDraft | null };
export type StartExtractionBody = { paths?: string[]; link?: string };
export type DraftResponse = { draft: MenuDraft };

export type PublishItem = {
  id?: Uuid;
  name: string;
  section: string | null;
  priceMinor: number | null;
  dietLabels: DietLabel[];
  allergens: Allergen[];
  mayContain: Allergen[];
  allergensConfirmed: boolean;
};
export type PublishMenuBody = { items: PublishItem[]; fromDraftId?: Uuid };

// PROPOSED: bookings from Tonightly (V6, read-only) -------------------------------------------------

/** bookings.state (B08) without draft and approved, which the venue_bookings view leaves out. */
export type BookingState =
  | "sending" | "sent" | "delivered" | "read" | "waiting" | "followed_up" | "clarifying" | "needs_info"
  | "counter_offered" | "deposit_info" | "human_review" | "confirmed" | "declined" | "no_reply" | "expired"
  | "send_failed" | "withdrawn" | "cancelled_by_user" | "cancelled_by_venue" | "venue_opted_out" | "completed" | "no_show";
export type VenueBooking = {
  id: Uuid;
  code: string;
  state: BookingState;
  /** Confirmed time when there is one, else the time asked for. */
  slot: IsoTime;
  partySize: number;
  /** First name only (plan/01: venue staff see party size, time and first name). */
  tableName: string | null;
  route: "whatsapp" | "self_whatsapp" | "call_self" | "walk_in" | "tickets" | "human" | "partner";
  requestedAt: IsoTime;
};
export type BookingWhen = "upcoming" | "past";
export type BookingList = { bookings: VenueBooking[]; nextBefore: Uuid | null };

// PROPOSED: remove or correct (V8) -------------------------------------------------------------------

export type RequestKind =
  | "correct_details"
  | "correct_menu"
  | "end_claim"
  | "remove_event"
  | "remove_photo"
  | "not_this_venue"
  | "stop_reading"
  | "closed_for_good"
  | "remove_listing";
export type CreateRequestBody = { kind: RequestKind; detail: string; link?: string };
export type VenueRequest = {
  id: Uuid;
  kind: RequestKind;
  detail: string;
  state: "received" | "hidden" | "removed" | "corrected" | "rejected" | "escalated";
  receivedAt: IsoTime;
  /** Always receivedAt + 24 hours (the takedown promise). */
  dueAt: IsoTime;
  decisionReason: string | null;
};
export type RequestResponse = { request: VenueRequest };
export type RequestList = { requests: VenueRequest[] };

// B44v: the change log ------------------------------------------------------------------------------

export type VenueChange = {
  at: IsoTime;
  /** First name of the team member, or null if the account is gone. */
  by: string | null;
  action: "listing" | "still_right" | "photos_added" | "photo_removed" | "menu";
  fields: string[];
};
export type VenueChangeList = { changes: VenueChange[] };

export type Ok = { ok: true };
