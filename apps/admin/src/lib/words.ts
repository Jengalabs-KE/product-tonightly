/**
 * Plain words for the codes the database keeps. A code with no entry is shown as it is, with spaces
 * for underscores, so a new one is never hidden.
 */
type Words = Readonly<Record<string, string>>;

export function inWords(words: Words, code: unknown): string {
  if (code === null || code === undefined || code === "") return "—";
  const key = String(code);
  return Object.hasOwn(words, key) ? words[key]! : key.replaceAll("_", " ");
}

// Takedown requests -------------------------------------------------------------------------------

export const TAKEDOWN_CHANNEL: Words = {
  listing_button: "the button on a listing",
  email: "email",
  site_form: "the website form",
  whatsapp: "WhatsApp",
  legal: "a legal letter",
  venue_page: "the venue's page",
};

/** What is asked: the request's type, or (when it has none) how much it covers. */
export const TAKEDOWN_ASK: Words = {
  remove_listing: "remove a listing",
  correct: "correct a fact",
  stop_reading: "stop reading their pages",
  remove_content: "remove content",
  remove_my_data: "remove my data",
  other: "something else",
  item: "one listing",
  source: "a whole source",
  venue: "a venue",
  all_from_domain: "everything from one website",
};

export const TAKEDOWN_STATE: Words = {
  received: "not decided yet",
  hidden: "hidden",
  removed: "removed",
  corrected: "corrected",
  rejected: "rejected",
  escalated: "with the founder",
};

export const TAKEDOWN_ASKER: Words = {
  venue: "the venue",
  organiser: "the organiser",
  creator: "the person who made it",
  person: "a person it is about",
  other: "someone else",
};

// Bookings ----------------------------------------------------------------------------------------

export const BOOKING_STATE: Words = {
  draft: "draft",
  approved: "approved, not sent yet",
  sending: "being sent",
  sent: "sent",
  delivered: "delivered",
  read: "read by the venue",
  waiting: "waiting for the venue",
  followed_up: "asked the venue again",
  clarifying: "waiting for the venue to confirm",
  needs_info: "question for the organiser",
  counter_offered: "another time offered",
  deposit_info: "deposit asked",
  human_review: "needs a person",
  confirmed: "confirmed",
  declined: "declined",
  no_reply: "no answer",
  expired: "expired",
  send_failed: "could not send",
  withdrawn: "withdrawn",
  cancelled_by_user: "cancelled by the organiser",
  cancelled_by_venue: "cancelled by the venue",
  venue_opted_out: "venue opted out",
  completed: "completed",
  no_show: "group did not come",
  handed_off: "the organiser books it themselves",
  held: "table held",
  released: "held table let go",
};

/** Who or what moved a booking on. */
export const BOOKING_CAUSE: Words = {
  user: "the organiser",
  venue: "the venue",
  timer: "time ran out",
  agent: "the booking agent",
  staff: "staff",
};

// Cost --------------------------------------------------------------------------------------------

export const BREAKER_STATE: Words = {
  ok: "ok",
  warn_70: "near the cap",
  tripped: "stopped",
};

export const SERVICE: Words = {
  tier_s: "small model",
  tier_l: "large model",
  model_small: "small model",
  model_large: "large model",
  stt: "speech to text",
  search: "web search",
  pages: "page reading",
  social: "social data",
  whatsapp: "WhatsApp",
  discovery_extraction: "reading facts from pages",
  discovery_runs: "discovery runs",
};

/** The service of the runs table on Cost: "agent:<name>", "discovery:<source>", or a metered service. */
export function spendService(code: unknown): string {
  const s = String(code ?? "");
  // The database takes only the agents listed below (the words test holds that); any other row shows as stored.
  if (s.startsWith("agent:")) return Object.hasOwn(AGENT, s.slice(6)) ? AGENT[s.slice(6)]! : s;
  if (s.startsWith("discovery:")) return `discovery runs: ${s.slice(10).replaceAll("_", " ")}`;
  return inWords(SERVICE, s);
}

// Agents and their runs ----------------------------------------------------------------------------

export const AGENT: Words = {
  finder: "Ask",
  suggest: "plan ideas",
  booking: "booking",
  booking_agent: "booking agent",
  plan_manager: "plan manager",
  take_helper: "Take helper",
  extraction: "fact reading",
  moderation: "moderation",
};

export const ACTION_RESULT: Words = { done: "done", refused: "refused", failed: "failed" };

/** How an Ask ended. */
export const RUN_KIND: Words = {
  options: "gave options",
  no_results: "found nothing that fits",
  clarify: "asked a question back",
  off_topic: "not something Tilly does",
  refused: "refused",
  rate_limited: "turned away: too many asks",
};

/** Who read the words of an Ask. */
export const RUN_READ_BY: Words = {
  model: "read by the model",
  rules: "read by the fixed rules",
  cache: "read as the same words were before",
  none: "not read",
};

/** Why a Take helper wrote no draft. */
export const DRAFT_WHY: Words = {
  model: "the model gave no draft",
  month: "the person's limit for the month was reached",
  breaker: "the service's spending cap for the day stopped it",
};

/** A run's recorded outcome: "picked:2", "drafted:rules:breaker", "refused:cached:rules", "failed". */
export function runOutcomeWords(code: unknown): string {
  const s = String(code ?? "");
  if (!s) return "—";
  const picked = /^picked:(\d+)$/.exec(s);
  if (picked) return `suggested ${picked[1]} place${picked[1] === "1" ? "" : "s"}`;
  if (s === "drafted") return "wrote a draft";
  const rules = /^drafted:rules:(\w+)$/.exec(s);
  if (rules) return `no draft, the person's own words were kept: ${inWords(DRAFT_WHY, rules[1])}`;
  const parts = s.split(":");
  const [kind, readBy] = [parts[0]!, parts[parts.length - 1]!];
  if ((parts.length === 2 || (parts.length === 3 && parts[1] === "cached")) && Object.hasOwn(RUN_KIND, kind) && Object.hasOwn(RUN_READ_BY, readBy))
    return `${RUN_KIND[kind]}, ${RUN_READ_BY[readBy]}${parts.length === 3 ? ", answer saved from before" : ""}`;
  return s.replaceAll("_", " ");
}

// Listings -----------------------------------------------------------------------------------------

export const LISTING_STATUS: Words = { candidate: "not published yet", live: "live", hidden: "hidden", removed: "removed" };

export const PLACE_STATUS: Words = {
  open: "open",
  closed_temporarily: "closed for now",
  closed_permanently: "closed for good",
  opening_soon: "opening soon",
  unverified: "not verified",
};

export const EVENT_STATUS: Words = {
  scheduled: "scheduled",
  sold_out: "sold out",
  cancelled: "cancelled",
  postponed: "postponed",
  moved: "moved",
  expected: "expected",
};

export const BOOKING_METHOD: Words = { whatsapp: "WhatsApp", call: "by phone", walk_in: "walk in", partner: "through a partner", tickets: "tickets" };

/** The names of a listing's facts, on the event, place and queue pages. */
export const FIELD_NAME: Words = {
  title: "title", name: "name", category: "category", subcategory: "kind of place", starts_at: "starts", ends_at: "ends", venue_text: "venue",
  place_id: "venue's place ID", organiser_name: "organiser", price_from_minor: "price from", currency: "currency", ticket_url: "ticket link",
  age_limit: "age limit", dress_code: "dress code", performers: "performers", description: "description", status: "status",
  series_id: "series", last_checked: "last checked", address: "address", lat: "latitude", lng: "longitude", location: "point on the map",
  phone: "phone", whatsapp: "WhatsApp", website: "website", instagram: "Instagram", hours: "opening hours", special_days: "special days", opens_on: "opens on",
  price_band: "price band", price_per_head_minor: "price per person", booking_method: "how to book", type: "kind of change",
  effective_date: "takes effect", terms: "terms", days: "days", valid_from: "from", valid_to: "until", email: "email",
  price_tiers: "ticket prices", listing_status: "listing", label: "label", price_currency: "currency",
};

/** The eleven categories a place may have. */
export const CATEGORY: Words = {
  food: "Food", drinks: "Drinks", nightlife: "Nightlife", events: "Events", hospitality: "Stays", business: "Business", family: "Family",
  culture: "Culture", wellness: "Wellness", getaways: "Getaways", other: "Everyday",
};

/** What a venue change says happened. */
export const VENUE_CHANGE: Words = {
  closure_permanent: "Closed for good", closure_temporary: "Closed for now", opening_soon: "Opening soon", opening: "Opened",
  moved: "Moved", pop_up: "Pop-up", new_menu: "New menu", chef_move: "Chef moved", renovation: "Renovation",
};

/** The parts a queue item's confidence score is made of. */
export const SCORE_PART: Words = {
  source_reliability: "the source's reliability",
  field_completeness: "facts filled in",
  cross_source_agreement: "agreement between sources",
  link_check: "link check",
  venue_known: "venue known",
  name: "name match",
  near: "nearness",
  category: "category match",
  phone: "phone match",
  website: "website match",
  distance_m: "metres apart",
};

// Sources ------------------------------------------------------------------------------------------

export const SOURCE_TYPE: Words = {
  dataset: "dataset",
  site: "website",
  social_account: "social account",
  feed: "feed",
  vendor: "bought data",
  form: "form",
  partner: "partner",
  venue: "venues",
  user: "users",
  staff: "staff",
  own: "founder's own data",
};

export const LICENCE_CLASS: Words = {
  open: "open licence",
  ours: "our own",
  venue: "given by the venue",
  vendor: "bought from a supplier",
  partner: "from a partner",
  public_page: "public page",
  own_collected: "collected by the founder",
};

export const PLATFORM: Words = { google_maps: "Google Maps", instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", web: "the web", other: "other" };

export const OWN_KIND: Words = { places: "places", reviews: "reviews", events: "events", trends: "trends" };

/** How much a block on the founder's own data covers. */
export const BLOCK_SCOPE: Words = { item: "one item", platform: "a whole platform" };

export const OPTOUT_SCOPE: Words = { domain: "domain", handle: "handle", venue: "venue", url: "one link" };

// Claims, moderation and the queue ----------------------------------------------------------------

/** The claim's status words are the codes themselves. */
export const CLAIM_STATUS: Words = { pending: "pending", verified: "verified", rejected: "rejected", ended: "ended" };

export const CLAIM_DECISION: Words = { "claim.verify": "approved", "claim.reject": "rejected" };

/** A Take or comment. */
export const POST_STATUS: Words = { live: "live", hidden_pending: "hidden", removed: "removed", deleted: "deleted" };

export const ACCOUNT_STATUS: Words = { active: "active", suspended: "suspended", deletion_pending: "being deleted" };

export const REPORT_DECISION: Words = {
  dismiss: "dismissed",
  warn: "warned",
  hide: "hidden",
  remove: "removed",
  restore: "restored",
  suspend: "suspended",
  appeal_upheld: "upheld on appeal",
  appeal_overturned: "overturned on appeal",
};

/** A report's reason, for the two the automatic checks file; the rest read as they are. */
export const REPORT_REASON: Words = { auto_phone_number: "automatic check: phone number", auto_abusive_text: "automatic check: listed words" };

/** Why the automatic checks hid something. */
export const AUTO_HOLD: Words = {
  auto_phone_number: "Hidden automatically: it seems to include a phone number.",
  auto_abusive_text: "Hidden automatically: it holds listed abusive or sexual words.",
};

export const QUEUE_DECISION: Words = { publish: "published", edit_publish: "published with changes", reject: "rejected", merge: "merged", hold: "held" };

export const QUEUE_KIND: Words = { place: "place", event: "event", venue_change: "venue change" };

export const SOURCE_ACTION: Words = {
  on: "switched on",
  off: "switched off",
  market: "market switch changed",
  review_text: "review text switch changed",
  reopen_purged: "deleted data allowed back",
};

export const TRENDING_STATE: Words = { waiting: "waiting", published: "published", rejected: "rejected", ended: "ended", withdrawn: "withdrawn" };

export const TESTER_STATE: Words = { "not used yet": "not used yet", "in use": "in use", ended: "ended", cancelled: "cancelled" };

// The activity log --------------------------------------------------------------------------------

/** Names of the detail a row keeps. */
export const DETAIL_KEY: Words = { listings_changed: "listings changed", staff_role: "staff role", first_day: "first day", last_day: "last day", target_table: "about" };

/** Who wrote a row that names no person. */
export const LOG_ACTOR: Words = { service_role: "the app", authenticated: "a signed-in person", postgres: "the database", tonightly_discovery: "discovery runs" };

/** A state, decision or outcome kept in a row's detail, in the words of the thing the row is about. */
export function detailWords(action: string, value: string): string {
  const own: Words[] = action.startsWith("admin.booking.")
    ? [BOOKING_STATE]
    : action.startsWith("admin.takedown.")
      ? [TAKEDOWN_STATE, TAKEDOWN_ASK]
      : [LISTING_STATUS, REPORT_DECISION, QUEUE_DECISION];
  const found = own.find((w) => Object.hasOwn(w, value));
  return found ? found[value]! : value.replaceAll("_", " ");
}
