/**
 * Row shapes for the fixture world.
 *
 * Keys are snake_case and follow `plan/02-data-model.md` (schema v1), so the
 * same objects become JSON files and SQL inserts with no mapping. Common
 * columns (`created_at`, `updated_at`) are added by the SQL writer.
 *
 * Money is in minor units (`*_minor`), KES. Times are ISO strings in UTC.
 */

export type Uuid = string;
export type Iso = string;
export interface LatLng {
  lat: number;
  lng: number;
}

// 1. Reference -----------------------------------------------------------

export interface CityRow {
  id: Uuid;
  slug: string;
  name: string;
  country: string;
  time_zone: string;
  currency: string;
  centre: LatLng;
  bounding_box: { south: number; west: number; north: number; east: number };
}

export interface AreaRow {
  id: Uuid;
  city_id: Uuid;
  slug: string;
  name: string;
  launch: boolean;
  centre: LatLng;
  /** Closed ring of [lng, lat] pairs. */
  polygon: [number, number][];
}

export interface CategoryRow {
  id: Uuid;
  slug: string;
  name: string;
  parent_id: Uuid | null;
  position: number;
  launch_by_city: Record<string, "mvp" | "v1">;
}

export interface TagRow {
  id: Uuid;
  slug: string;
  group: string;
  status: "shared" | "pending";
  use_count: number;
}

export type LicenceClass = "open" | "ours" | "venue" | "vendor" | "partner" | "public_page";

export interface SourceRow {
  id: Uuid;
  type: "fixture" | "vendor" | "open_data" | "venue_claim" | "public_page" | "partner" | "form";
  name: string;
  url_or_handle: string;
  risk_tier: 1 | 2 | 3;
  reliability_score: number;
  licence_class: LicenceClass;
  schedule: string | null;
  opt_out: boolean;
  paused: boolean;
  market_switches: Record<string, boolean>;
}

// 2. Places --------------------------------------------------------------

export type PlaceStatus = "open" | "closed_temporarily" | "closed_permanently" | "opening_soon" | "unverified";
export type ListingStatus = "candidate" | "live" | "hidden" | "removed";
export type BookingMethod = "whatsapp" | "call" | "walk_in" | "partner" | "tickets";
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
/** Opening ranges per weekday as "HH:MM" pairs; an end before the start runs past midnight. */
export type Hours = Record<Weekday, [string, string][]> & { special: { date: string; ranges: [string, string][]; note: string }[] };

export interface PlaceRow {
  id: Uuid;
  /** Stable fixture key, for tests: "venue:<slug>". Not a database column; the SQL writer drops it. */
  fixture_key: string;
  name: string;
  slug: string;
  category_id: Uuid;
  category: string;
  subcategory: string;
  location: LatLng;
  address: string;
  area_id: Uuid;
  area: string;
  city_id: Uuid;
  phone: string | null;
  whatsapp_number: string | null;
  website: string | null;
  instagram_handle: string | null;
  hours: Hours;
  status: PlaceStatus;
  opens_on: string | null;
  price_band: 1 | 2 | 3 | 4;
  price_per_head_minor: number;
  currency: string;
  booking_method: BookingMethod;
  group_capacity: number;
  age_limit: number | null;
  description: string;
  listing_status: ListingStatus;
  confidence: number;
  claimed_by: Uuid | null;
  first_seen: Iso;
  last_seen: Iso;
  last_verified: Iso | null;
  /** Fixture-only helpers: tags and diet support the Huddle engine reads. Dropped from SQL. */
  tag_slugs: string[];
  serves_alcohol: boolean;
  diet_support: string[];
  /** Allergen data known for this place. "unknown" means no venue-confirmed menu. */
  allergen_data: "confirmed" | "unknown";
}

export interface PlaceExternalIdRow {
  id: Uuid;
  place_id: Uuid;
  system: string;
  external_id: string;
}

export interface PlaceSourceRow {
  id: Uuid;
  place_id: Uuid;
  source_id: Uuid;
  source_record_id: string;
  licence: LicenceClass;
  fetched_at: Iso;
  raw_facts: Record<string, unknown>;
}

export interface PlaceFieldValueRow {
  id: Uuid;
  place_id: Uuid;
  field_name: string;
  value: unknown;
  source_id: Uuid;
  licence_class: LicenceClass;
  fetched_at: Iso;
  confidence: number;
  is_current: boolean;
}

export interface PlaceRatingExternalRow {
  id: Uuid;
  place_id: Uuid;
  source: string;
  rating: number;
  count: number;
  spread: number[];
  as_of: string;
}

export interface PlaceReviewExcerptRow {
  id: Uuid;
  place_id: Uuid;
  source_id: Uuid;
  text: string;
  rating: number;
  review_date: string;
  market: string;
}

export interface MenuRow {
  id: Uuid;
  place_id: Uuid;
  source: "venue_upload" | "venue_site";
  fetched_at: Iso;
  page_hash: string;
  confirmed_by_venue_at: Iso | null;
}

export interface MenuItemRow {
  id: Uuid;
  menu_id: Uuid;
  name: string;
  section: string;
  price_minor: number;
  diet_labels: string[];
  allergens: string[];
  allergens_confirmed: boolean;
}

export interface PlaceTagRow {
  id: Uuid;
  place_id: Uuid;
  tag_id: Uuid;
  weight: number;
  origin: "takes" | "venue" | "extraction";
  count: number;
}

export interface PlaceStatsRow {
  place_id: Uuid;
  tonightly_rating: number | null;
  criteria_averages: Record<string, number>;
  take_counts: Record<string, number>;
  save_count: number;
  plan_wins: number;
  reply_time_median_min: number | null;
  confirm_rate: number | null;
  bookability: number;
}

export interface VenueClaimRow {
  id: Uuid;
  place_id: Uuid;
  user_id: Uuid;
  method: "code" | "site_link" | "documents";
  status: "pending" | "verified" | "rejected";
  verified_at: Iso | null;
  terms_version: string;
}

export interface VenueStaffRow {
  id: Uuid;
  place_id: Uuid;
  user_id: Uuid;
  role: "owner" | "manager" | "host";
}

export interface VenueMessagingOptinRow {
  id: Uuid;
  place_id: Uuid;
  channel: "whatsapp";
  whatsapp_number: string;
  opted_in_at: Iso;
  how_given: "claim_flow" | "inbound_message" | "recorded_call";
  evidence_ref: string;
  opted_out_at: Iso | null;
  paused: boolean;
}

export interface DealRow {
  id: Uuid;
  place_id: Uuid;
  terms: string;
  days: Weekday[];
  valid_from: string;
  valid_to: string;
  source_id: Uuid;
  labelled_as_offer: boolean;
}

export interface DepositRuleRow {
  id: Uuid;
  place_id: Uuid;
  per_head_minor: number | null;
  flat_minor: number | null;
  applies_from_party_size: number;
  refund_bands: { hours_before: number; refund_pct: number }[];
  hold_minutes: number;
}

// 3. Events --------------------------------------------------------------

export type EventStatus = "scheduled" | "sold_out" | "cancelled" | "postponed" | "moved" | "expected";

export interface EventSeriesRow {
  id: Uuid;
  title: string;
  organiser: string;
  usual_month: number | null;
  usual_place_id: Uuid | null;
  recurrence_rule: string | null;
  next_expected_window: { from: string; to: string } | null;
  city_id: Uuid;
}

export interface EventRow {
  id: Uuid;
  fixture_key: string;
  series_id: Uuid | null;
  title: string;
  category_id: Uuid;
  category: string;
  subcategories: string[];
  place_id: Uuid | null;
  venue_text: string | null;
  location: LatLng | null;
  area_id: Uuid | null;
  city_id: Uuid;
  starts_at: Iso;
  ends_at: Iso;
  time_zone: string;
  price_tiers: { name: string; amount_minor: number }[];
  price_from_minor: number;
  currency: string;
  ticket_url: string | null;
  affiliate_tag: string | null;
  organiser: string;
  performers: string[];
  age_limit: number | null;
  dress_code: string | null;
  status: EventStatus;
  listing_status: ListingStatus;
  label: "verified" | "found" | "unconfirmed";
  confidence: number;
  description: string;
  first_seen: Iso;
  last_checked: Iso;
}

export interface EventSourceRow {
  id: Uuid;
  event_id: Uuid;
  source_id: Uuid;
  url: string;
  first_seen: Iso;
  last_checked: Iso;
  evidence: Record<string, string>;
  confidence: number;
  poster_link: string | null;
}

export interface EventSubmissionRow {
  id: Uuid;
  submitter_user_id: Uuid | null;
  channel: "app" | "web" | "whatsapp" | "site";
  payload: Record<string, unknown>;
  poster_path: string | null;
  extracted_fields: Record<string, unknown>;
  linked_event_id: Uuid | null;
  reuse_consent: boolean;
  status: "received" | "queued" | "approved" | "rejected";
}

// 4. Users ---------------------------------------------------------------

export type Persona = "student" | "young_professional" | "founder_or_executive" | "family" | "visitor";

export interface UserRow {
  id: Uuid;
  fixture_key: string;
  auth_id: string;
  kind: "member" | "guest";
  first_name: string;
  photo_path: string | null;
  city_id: Uuid;
  phone: string;
  phone_hash: string;
  email: string | null;
  declared_18_plus: boolean;
  language: "en" | "sw";
  trust_score: number;
  status: "active" | "suspended" | "deleted";
}

export interface UserProfileRow {
  user_id: Uuid;
  bio: string;
  favourite_cuisine: string | null;
  home_area_id: Uuid;
  persona: Persona;
  privacy: { visits: "friends" | "crews" | "only_me"; takes: "public" | "friends"; plans: "crews" | "only_me"; hide_from_search: boolean };
}

export interface UserSensitiveRow {
  user_id: Uuid;
  allergies: string[];
  intolerances: string[];
  diet: string[];
  faith_rules: string[];
  date_of_birth: string;
  usual_start_area_ids: Uuid[];
  usual_spend_per_head_minor: number;
}

export interface TasteProfileRow {
  user_id: Uuid;
  taste: Record<string, number>;
  category_weights: Record<string, number>;
  top_tags: string[];
  source: "onboarding" | "learned";
  personalisation_on: boolean;
}

export interface ConsentRow {
  id: Uuid;
  user_id: Uuid;
  type: "location" | "contacts" | "microphone" | "notifications" | "sensitive_profile" | "personalisation" | "marketing" | "whatsapp_reminders";
  granted: boolean;
  wording_version: string;
  at: Iso;
  surface: "app" | "web" | "whatsapp";
}

export interface StaffRoleRow {
  id: Uuid;
  user_id: Uuid;
  role: "curator" | "moderator" | "ops" | "founder";
}

export interface FollowRow {
  id: Uuid;
  follower_id: Uuid;
  followed_id: Uuid;
}

// 5. Crews, Plans --------------------------------------------------------

export interface CrewRow {
  id: Uuid;
  fixture_key: string;
  name: string;
  created_by: Uuid;
  city_id: Uuid;
  repeat_rule: string | null;
}

export interface CrewMemberRow {
  id: Uuid;
  crew_id: Uuid;
  user_id: Uuid;
  role: "admin" | "member";
  joined: Iso;
  fairness_credit: number;
}

export type PlanStatus = "draft" | "gathering" | "voting" | "locked" | "booking" | "booked" | "happened" | "cancelled" | "expired";

export interface PlanRow {
  id: Uuid;
  fixture_key: string;
  crew_id: Uuid | null;
  organiser_id: Uuid;
  kind: "plan" | "party";
  occasion: string;
  title: string;
  city_id: Uuid;
  area_id: Uuid | null;
  date: string;
  proposed_window: { start: Iso; end: Iso };
  agreed_window: { start: Iso; end: Iso } | null;
  deadline: Iso;
  extended: boolean;
  status: PlanStatus;
  settings: {
    anonymous_pitches: boolean;
    anonymous_votes: boolean;
    tilly_picks: boolean;
    pitch_limit: number;
    anyone_with_link: boolean;
    approval_needed: boolean;
  };
  link_code: string;
  keycode: string;
  max_members: number;
}

export interface PlanMemberRow {
  id: Uuid;
  plan_id: Uuid;
  user_id: Uuid;
  role: "organiser" | "member";
  state: "invited" | "in" | "maybe" | "out";
  joined_via: "app" | "link" | "whatsapp" | "keycode";
  join_approved: boolean;
  answered_at: Iso | null;
}

export interface PlanAvailabilityRow {
  id: Uuid;
  plan_id: Uuid;
  user_id: Uuid;
  answer: "works" | "other_time" | "cant";
  ranges: { start: Iso; end: Iso }[];
}

export interface PlanPrivateNeedsRow {
  id: Uuid;
  plan_id: Uuid;
  user_id: Uuid;
  budget_cap_minor: number | null;
  not_tonight: string[];
  /** Rounded to about 500 m, never exact. */
  start_point: LatLng | null;
  start_area_id: Uuid | null;
}

export interface PitchRow {
  id: Uuid;
  plan_id: Uuid;
  target_type: "place" | "event";
  target_id: Uuid;
  pitched_by: Uuid | "tilly";
  source: "search" | "feed" | "saved" | "right_now" | "link_paste" | "tilly";
  reason: string | null;
  hard_limit_flags: Record<string, boolean>;
  status: "active" | "replaced" | "withdrawn";
}

export type VoteValue = "love" | "in" | "maybe" | "pass";

export interface VoteRow {
  id: Uuid;
  plan_id: Uuid;
  pitch_id: Uuid;
  user_id: Uuid;
  value: VoteValue;
  via: "list" | "swipe" | "whatsapp";
  cast_at: Iso;
}

export interface PlanResultRow {
  id: Uuid;
  plan_id: Uuid;
  winning_pitch_id: Uuid;
  runner_up_pitch_ids: Uuid[];
  score_parts: Record<string, Record<string, number>>;
  reasons_shown: string[];
  locked_how: "all_voted" | "deadline" | "organiser" | "extension";
  tie_break: string | null;
  engine_version: string;
  weights_version: string;
  locked_at: Iso;
}

export interface PlanMessageRow {
  id: Uuid;
  plan_id: Uuid;
  author: Uuid | "tilly" | "system";
  kind: "text" | "card" | "status";
  text: string;
  card_ref: string | null;
  at: Iso;
}

export interface PartyDetailsRow {
  plan_id: Uuid;
  host_id: Uuid;
  type: string;
  visibility: "invite_only" | "link" | "public";
  private_address: string | null;
  plus_ones_allowed: number;
  max_guests: number;
  rsvp_deadline: Iso;
  questions: string[];
  adults_only: boolean;
}

export interface PartyRsvpRow {
  id: Uuid;
  plan_id: Uuid;
  user_id: Uuid;
  answer: "going" | "maybe" | "cant";
  accepted: boolean;
  answers: Record<string, string>;
  plus_ones: number;
}

// 6. Bookings ------------------------------------------------------------

export type BookingState =
  | "draft" | "approved" | "sending" | "sent" | "delivered" | "read" | "waiting" | "followed_up"
  | "clarifying" | "needs_info" | "counter_offered" | "deposit_info" | "human_review" | "confirmed"
  | "declined" | "no_reply" | "expired" | "send_failed" | "withdrawn" | "cancelled_by_user"
  | "cancelled_by_venue" | "venue_opted_out" | "completed" | "no_show";

export interface BookingRow {
  id: Uuid;
  plan_id: Uuid;
  place_id: Uuid;
  requested_by: Uuid;
  attempt: 1 | 2 | 3;
  route: "whatsapp" | "self_whatsapp" | "call_self" | "walk_in" | "tickets" | "human" | "partner";
  state: BookingState;
  requested_slot: Iso;
  acceptable_window: { start: Iso; end: Iso };
  party_size: number;
  table_name: string;
  notes: string;
  code: string;
  confirmed_slot: Iso | null;
  confirmed_by: "venue" | "user_reported" | "human" | null;
  deposit_asked_minor: number | null;
  hard_stop_at: Iso;
  message_count: number;
  state_version: number;
}

export interface BookingEventRow {
  id: Uuid;
  booking_id: Uuid;
  from_state: BookingState | null;
  to_state: BookingState;
  cause: "user" | "venue" | "timer" | "agent" | "staff";
  detail: string;
  at: Iso;
}

export interface BookingMessageRow {
  id: Uuid;
  booking_id: Uuid;
  direction: "outbound" | "inbound";
  template: string;
  wa_message_id: string;
  status: "sent" | "delivered" | "read" | "failed";
  parsed_answer: string | null;
  parse_confidence: number | null;
  text: string | null;
  at: Iso;
}

export interface UserApprovalRow {
  id: Uuid;
  user_id: Uuid;
  action: "booking_send" | "booking_change" | "booking_cancel" | "counter_accept" | "payment_start" | "venue_message";
  target_id: Uuid;
  details_shown: Record<string, unknown>;
  details_hash: string;
  expires_at: Iso;
  used_at: Iso | null;
}

// 7. Payments ------------------------------------------------------------

export interface SquareUpRow {
  id: Uuid;
  plan_id: Uuid;
  created_by: Uuid;
  total_minor: number;
  tip_minor: number;
  mode: "even" | "custom" | "by_item";
  pay_to: "organiser" | "venue_till";
  status: "open" | "settled";
}

export interface SquareUpShareRow {
  id: Uuid;
  square_up_id: Uuid;
  user_id: Uuid;
  amount_minor: number;
  state: "owed" | "marked_paid" | "confirmed" | "waived";
  reminders_sent: number;
}

export interface PaymentIntentRow {
  id: Uuid;
  purpose: "deposit" | "bill_share" | "chip_in" | "venue_subscription";
  payer_id: Uuid;
  payee_type: "venue_till" | "organiser";
  payee_ref: string;
  amount_minor: number;
  currency: string;
  provider: "daraja_sandbox" | "fake";
  approval_id: Uuid | null;
  idempotency_key: string;
  state: "created" | "prompt_sent" | "succeeded" | "failed" | "cancelled" | "timed_out" | "unknown" | "refund_requested" | "refunded";
  merchant_request_id: string | null;
  checkout_request_id: string | null;
  result_code: number | null;
  receipt_hash: string | null;
  refund_rule_shown: Record<string, unknown>;
  target_id: Uuid;
}

// 8. Takes and social ----------------------------------------------------

export interface TakeRow {
  id: Uuid;
  author_id: Uuid;
  target_type: "place" | "event";
  target_id: Uuid;
  plan_id: Uuid | null;
  overall: number;
  criteria: Record<string, number>;
  text: string;
  language: "en" | "sw";
  tags: string[];
  verification_level: "v0" | "v1" | "v2" | "v3";
  verification_evidence: string | null;
  weight: number;
  status: "live" | "hidden_pending" | "removed";
  is_safety_report: boolean;
  posted_at: Iso;
}

export interface VisitRow {
  id: Uuid;
  user_id: Uuid;
  target_type: "place" | "event";
  target_id: Uuid;
  plan_id: Uuid | null;
  date: string;
  evidence: "booking" | "location_check" | "self";
  shared: boolean;
}

export interface SaveRow {
  id: Uuid;
  user_id: Uuid;
  target_type: "place" | "event";
  target_id: Uuid;
  collection: string | null;
}

// Not tables: test material ------------------------------------------------

export type ReplyClass =
  | "confirm"
  | "decline"
  | "counter"
  | "needs_info"
  | "deposit"
  | "opt_out"
  | "unclear"
  | "off_topic";

export interface VenueReply {
  id: string;
  text: string;
  language: "en" | "sw" | "sheng" | "mixed";
  expected: {
    class: ReplyClass;
    /** Local time offered or confirmed, "HH:MM". */
    time?: string;
    party_size?: number;
    deposit_minor?: number;
    question?: string;
    /** True when a human should read it (low confidence by design). */
    human_review?: boolean;
  };
  note?: string;
}

export type FakeVenueBehaviour =
  | "quick_confirm"
  | "slow_confirm"
  | "counter_offer"
  | "decline_full"
  | "deposit_first"
  | "asks_question"
  | "silent"
  | "swahili_confirm"
  | "unclear_then_confirm"
  | "opts_out";

export interface FakeVenueScript {
  place_id: Uuid;
  fixture_key: string;
  name: string;
  whatsapp_number: string;
  behaviour: FakeVenueBehaviour;
  /** Minutes after the request each reply is sent. */
  steps: { after_min: number; reply_id: string }[];
}

export interface PosterFixture {
  id: string;
  file: string;
  /** What a good extraction must read. */
  expected: {
    title: string;
    date: string;
    start_time: string | null;
    venue_text: string;
    price_from_minor: number | null;
    age_limit: number | null;
    organiser: string;
    flags: string[];
  };
  note: string;
}

export interface PageFixture {
  id: string;
  file: string;
  kind: "venue_site" | "event_page" | "menu_page" | "opt_out";
  place_key: string | null;
  expected: Record<string, unknown>;
  note: string;
}
