/**
 * The tracking plan: every event Tonightly records, and the only properties each one may carry.
 *
 * Source: docs/product/18 ("Event tracking plan"), with the metrics in docs/product/13.
 * This file is the single source. The database migration `…_b32_warehouse.sql` holds the same
 * plan as SQL (printed by `pnpm --filter @tonightly/analytics plan:sql`); a test fails if the two
 * drift apart, and the database refuses any event or property that is not listed here.
 *
 * Privacy by shape: a property value can only be a yes/no, a whole number, an ID, or a word from
 * a fixed list, and the screen is one of a fixed list of route names. There is no free-text property, so a name, phone number, email address, message
 * or exact coordinate has nowhere to go. Location is the area ID on the event, never a point.
 */

/** Property kinds. A string array means "one of these words". */
export type PropKind = "bool" | "int" | "uuid" | readonly string[];

export interface EventSpec {
  /** The tracking-plan area in docs/product/18. */
  readonly area: string;
  /** Who sends it: the app and web (`client`), or the API, worker and pipelines (`server`). */
  readonly from: "client" | "server";
  /** Allowed properties. Every listed property is optional unless named in `required`. */
  readonly props: Readonly<Record<string, PropKind>>;
  readonly required?: readonly string[];
}

// Shared word lists ------------------------------------------------------------------------------

const CONSENT_TYPES = ["location", "contacts", "microphone", "notifications", "sensitive_profile", "personalisation",
  "marketing", "whatsapp_reminders"] as const;
const FEEDS = ["events_tonight", "new_this_week", "opening_soon", "this_weekend", "business_this_month", "right_now",
<<<<<<< HEAD
  "for_you", "seen", "collection", "search", "trending"] as const;
=======
  "for_you", "seen", "collection", "search", "explore"] as const;
>>>>>>> origin/main
const TARGETS = ["place", "event", "deal", "list", "take", "plan"] as const;
const FROM = ["feed", "search", "map", "ask", "plan", "link", "profile", "list", "notification", "whatsapp"] as const;
const ROUTES = ["whatsapp", "self_whatsapp", "call_self", "walk_in", "tickets", "human", "partner"] as const;
const PITCH_SOURCES = ["search", "feed", "saved", "right_now", "link_paste", "tilly"] as const;
const VOTE_VALUES = ["love", "in", "maybe", "pass"] as const;
const REACTIONS = ["yummy", "helpful", "found_it", "want_to_go", "happy_you_went", "love_your_writing"] as const;
const LEVELS = ["v0", "v1", "v2", "v3"] as const;
const LABELS = ["verified", "found", "unconfirmed"] as const;
const PAYMENT_PURPOSES = ["deposit", "bill_share", "chip_in", "venue_subscription"] as const;
/**
 * The tracked name of every alert. The first eleven are the original words; the last five (docs/product/22
 * part 5, row pbp96) are the new alert types, which use the same name in the catalogue and here. The map from
 * the notify catalogue's names to these is `ALERT_NAME_MAP` in alerts.ts.
 */
export const ALERT_TYPES = ["new_event_favourite", "new_opening_nearby", "opening_soon", "price_drop", "tickets_on_sale",
  "thursday_plan", "crew_birthday", "group_memory", "year_in_review", "review_nudge", "win_back",
  "deal_alert", "watch_match", "taste_match", "saved_trending", "take_counted"] as const;
export type AlertType = (typeof ALERT_TYPES)[number];
const ITEM_KINDS = ["place", "event", "venue_change", "deal"] as const;
const SIGNUP_METHODS = ["phone", "google", "apple", "guest_link"] as const;
const SHARE_WHAT = ["plan", "place", "event", "take", "list", "party"] as const;
const INVITE_CHANNELS = ["whatsapp", "link", "sms", "in_app", "keycode"] as const;
const BUZZ_KINDS = ["talked_about", "selling_fast", "saved_on_plansy"] as const;
const OUTBOUND = ["ticket", "venue_site", "menu", "directions", "ride", "phone_call"] as const;
/**
 * Why a plan locked. The first four are the original words (rows and tests use them); the rest are the group
 * loop's `plans.lock_reason` values (plan/12 section 1.5 and the pilot marks in section 10.2).
 */
const LOCK_HOWS = ["all_voted", "deadline", "organiser", "extension",
  "early_agree", "default_pick", "organiser_pick", "concierge_pick", "outside", "repick_swap", "repick_vote"] as const;
/** The plan's mode and shape (plan/12 section 1). */
const PLAN_MODES = ["simple", "open"] as const;
const PLAN_SHAPES = ["pick_place", "pick_time", "pick_both", "rsvp"] as const;
/** A guest joined without an account: `light` (a tap) or `named` (gave a name). */
const GUEST_KINDS = ["light", "named"] as const;

// Explore, trending, good-for, mute, watch and experiments (docs/product/22 part 5, row pbp96) ------------
/** What an Explore, Why or Not-for-me tap is about. A thing to do (`activity`) has no ID field on an event. */
const EXPLORE_TARGETS = ["place", "event", "activity"] as const;
/** The time switch on Explore (docs/product/20 part 2). `day` is a picked day. */
const EXPLORE_WINDOWS = ["now", "today", "tonight", "weekend", "day"] as const;
/** The three Trending lists (docs/product/21 part 1). Trending has no "today" and no picked day. */
const TRENDING_WINDOWS = ["now", "tonight", "weekend"] as const;
/** Which sheet "why" opened (docs/product/20 part 3 and docs/product/21 part 4). */
const WHY_SHEETS = ["why_this", "why_trending", "why_good_for"] as const;
/** The ten good-for tags (docs/product/21 part 5, `good_for_tags.key`) and the four levels that may show. */
const GOOD_FOR_TAGS = ["date_night", "big_groups", "birthdays", "work_drinks", "families", "cheap_eats", "live_music",
  "late_night", "quiet_talk", "outdoor"] as const;
const GOOD_FOR_LEVELS = ["strong", "fact", "checked", "likely"] as const;
/** How a person turned an alert type off (docs/product/22 part 5) and back on. */
const MUTE_HOWS = ["alert_action", "activity_row", "settings", "all_ideas", "whatsapp_stop", "auto_pause"] as const;
const UNMUTE_HOWS = ["undo", "settings", "turn_back_on"] as const;
const WATCH_KINDS = ["place", "event", "activity"] as const;
/** Why a watch ended: it matched and told the person, it ran out, or the person removed it. */
const WATCH_END_WHYS = ["matched", "expired", "removed"] as const;
/** The six experiments of docs/product/22 part 7 and their arms. The first arm is the default. */
const EXPERIMENTS = ["x1", "x2", "x3", "x4", "x5", "x6"] as const;
const EXPERIMENT_ARMS = ["a", "b", "c"] as const;
/** How a plan was shared (docs/product/22 part 5). */
const SHARE_VIAS = ["invite", "whatsapp", "link", "crew"] as const;

/** The occasions on the New plan screen (docs/product/04, step 3), as slugs. */
export const OCCASIONS = ["breakfast", "brunch", "lunch", "dinner", "munchies", "drinks", "coffee", "night_out", "event",
  "party", "date", "birthday", "team_outing"] as const;

/**
 * Every screen an event may name (docs/product/11), as route names. A screen is never a path with an ID
 * or a word typed by someone in it; a new screen needs a new migration (print the plan with `plan:sql`).
 */
export const SCREENS = [
  // Consumer app and web
  "first_open", "sign_in", "onboarding/persona", "onboarding/allergies", "onboarding/diet", "onboarding/taste",
  "permissions", "tonight", "ask", "explore", "search", "filters", "map", "feed", "right_now", "place", "place/menu",
  "place/reviews", "event", "chat", "plan/new", "plan/invite", "plan", "plan/availability", "plan/private_needs",
  "plan/suggest", "plan/vote", "plan/swipe", "plan/deciding", "plan/decided", "plan/booking", "plan/replan",
  "plan/night", "plan/bill_split", "home_safe", "take/new", "party/new", "party", "party/invite", "profile", "saves",
  "crews", "activity", "settings", "privacy", "submit", "report",
  // Web guest
  "guest/invite", "guest/code", "guest/plan", "guest/get_app",
  // Light venue page
  "venue/claim", "venue/verify", "venue/terms", "venue/listing", "venue/menu", "venue/bookings", "venue/reviews",
  "venue/takedown",
  // WhatsApp (the Tonightly number)
  "whatsapp",
] as const;

export type Screen = (typeof SCREENS)[number];

// The plan ---------------------------------------------------------------------------------------

export const TRACKING_PLAN = {
  // Sessions (added for retention and activity counts in docs/product/13)
  app_opened: { area: "session", from: "client", props: { cold_start: "bool" } },

  // Onboarding
  signup_started: { area: "onboarding", from: "client", props: { method: SIGNUP_METHODS } },
  signup_completed: { area: "onboarding", from: "server", props: { method: SIGNUP_METHODS, kind: ["member", "guest"] },
    required: ["kind"] },
  onboarding_completed: { area: "onboarding", from: "client", props: { steps_skipped: "int" } },
  consent_given: { area: "onboarding", from: "client", props: { type: CONSENT_TYPES }, required: ["type"] },
  consent_declined: { area: "onboarding", from: "client", props: { type: CONSENT_TYPES }, required: ["type"] },
  taste_picked: { area: "onboarding", from: "client", props: { count: "int" } },
  // Never which allergy: only that the person set one (sensitive data stays in the database).
  allergy_set: { area: "onboarding", from: "client", props: { has_any: "bool" } },

  // Discovery
  feed_viewed: { area: "discovery", from: "client", props: { feed: FEEDS }, required: ["feed"] },
  card_impression: { area: "discovery", from: "client", props: { feed: FEEDS, position: "int", target: TARGETS } },
  card_tapped: { area: "discovery", from: "client", props: { feed: FEEDS, position: "int", target: TARGETS } },
  place_viewed: { area: "discovery", from: "client", props: { from: FROM } },
  event_viewed: { area: "discovery", from: "client", props: { from: FROM } },
  filter_used: { area: "discovery", from: "client",
    props: { filter: ["category", "area", "price", "time", "diet", "open_now", "distance", "tag", "group_size"] } },
  map_opened: { area: "discovery", from: "client", props: {} },
  outbound_link_tapped: { area: "discovery", from: "client", props: { kind: OUTBOUND, affiliate: "bool" },
    required: ["kind"] },

  // Finder (the Ask bar). The request text is never an event property; it lives in ask_texts for 90 days.
  ask_submitted: { area: "finder", from: "client", props: { mode: ["text", "voice"], run_id: "uuid" } },
  ask_level_used: { area: "finder", from: "server", props: { run_id: "uuid", level: "int" }, required: ["level"] },
  ask_results_shown: { area: "finder", from: "client", props: { run_id: "uuid", count: "int", level: "int" } },
  ask_result_tapped: { area: "finder", from: "client", props: { run_id: "uuid", position: "int", label: LABELS } },
  ask_no_result: { area: "finder", from: "server", props: { run_id: "uuid" } },
  ask_clarified: { area: "finder", from: "client", props: { run_id: "uuid" } },
  ask_report_wrong: { area: "finder", from: "client", props: { run_id: "uuid" } },

  // Saves and social
  place_saved: { area: "social", from: "client", props: { target: ["place", "event"] } },
  list_created: { area: "social", from: "client", props: { is_public: "bool" } },
  follow: { area: "social", from: "client", props: { target: ["user", "creator"] } },
  reaction: { area: "social", from: "client", props: { kind: REACTIONS }, required: ["kind"] },
  comment: { area: "social", from: "client", props: {} },
  share_to_whatsapp: { area: "social", from: "client", props: { what: SHARE_WHAT } },

  // Group
  plan_created: { area: "group", from: "server",
    props: { kind: ["plan", "party"], occasion: OCCASIONS,
      from: ["crew", "blank", "place", "event", "tilly", "thursday", "explore", "ask", "alert", "seen", "watch"],
      // The Ask a plan was made from, so Ask to plan can be counted (docs/product/22, M7 and M8).
      run_id: "uuid" } },
  invite_sent: { area: "group", from: "client", props: { channel: INVITE_CHANNELS, count: "int" } },
  invite_opened: { area: "group", from: "client", props: { channel: INVITE_CHANNELS } },
  web_guest_joined: { area: "group", from: "server", props: {} },
  availability_answered: { area: "group", from: "client", props: { answer: ["works", "other_time", "cant"] },
    required: ["answer"] },
  cant_make_it: { area: "group", from: "client", props: {} },
  suggestion_added: { area: "group", from: "server", props: { source: PITCH_SOURCES }, required: ["source"] },
  concierge_pick_added: { area: "group", from: "server", props: { count: "int" } },
  vote_cast: { area: "group", from: "server", props: { value: VOTE_VALUES, via: ["list", "swipe", "whatsapp"] },
    required: ["value"] },
  swipe: { area: "group", from: "client", props: { value: VOTE_VALUES } },
  plan_locked: { area: "group", from: "server",
    props: { how: LOCK_HOWS, tilly_pick_won: "bool" }, required: ["how"] },
  replan_started: { area: "group", from: "client", props: { reason: ["declined", "no_reply", "cancelled", "other"] } },

  // Group loop pilot marks B1 to B8 (plan/12 section 10.2). Every one carries the plan in the event's `plan_id`
  // field, so a count per plan needs no property for it. The sender must keep a whole number under 1,000,000
  // (the limit for an int): `create_to_share_ms` is milliseconds, so cap it at 999999 (about 16 minutes).
  // `via` and `minutes_from_create` are added by pbp96 for the share rate (docs/product/22, M6 and M7). The
  // sender keeps `minutes_from_create` under 1,000,000, like the other whole numbers.
  plan_shared: { area: "group", from: "server",
    props: { mode: PLAN_MODES, shape: PLAN_SHAPES, create_to_share_ms: "int", create_to_share_taps: "int",
      via: SHARE_VIAS, minutes_from_create: "int" },
    required: ["mode", "shape"] },
  // The first reply from someone who is not the organiser. The time from `plan_shared` to this is mark B2.
  first_friend_reply: { area: "group", from: "server", props: {} },
  // A friend joined without an account. `web_guest_joined` above stays for the web page.
  guest_joined: { area: "group", from: "server", props: { kind: GUEST_KINDS }, required: ["kind"] },
  plan_happened: { area: "group", from: "server", props: {} },
  plan_expired: { area: "group", from: "server", props: {} },
  // One message to one person. `capped` is true when it counts toward the per-person cap (plan/12 section 1.7).
  message_sent: { area: "group", from: "server", props: { capped: "bool" }, required: ["capped"] },
  // Sent by the apps (G5 guest page, G6 app).
  link_opened: { area: "group", from: "client", props: {} },
  taps_to_in: { area: "group", from: "client", props: { taps: "int" }, required: ["taps"] },
  organiser_taps_total: { area: "group", from: "client", props: { taps: "int" }, required: ["taps"] },

  // Booking
  booking_requested: { area: "booking", from: "server", props: { route: ROUTES, attempt: "int" }, required: ["route"] },
  booking_confirmed: { area: "booking", from: "server", props: { route: ROUTES, minutes_to_reply: "int" } },
  booking_declined: { area: "booking", from: "server", props: { route: ROUTES } },
  booking_no_reply: { area: "booking", from: "server", props: { route: ROUTES } },
  waitlist_joined: { area: "booking", from: "client", props: {} },
  ticket_link_tapped: { area: "booking", from: "client", props: { affiliate: "bool" } },

  // The night
  reminder_sent: { area: "night", from: "server", props: { kind: ["day_before", "on_the_day", "leave_now"] } },
  leave_now_tapped: { area: "night", from: "client", props: {} },
  running_late: { area: "night", from: "client", props: { minutes: "int" } },
  ride_link_tapped: { area: "night", from: "client", props: {} },
  home_safe_confirmed: { area: "night", from: "client", props: {} },
  bill_split_started: { area: "night", from: "client", props: { mode: ["even", "custom", "by_item"] } },
  payment_requested: { area: "night", from: "server", props: { purpose: PAYMENT_PURPOSES } },
  payment_completed: { area: "night", from: "server",
    props: { purpose: PAYMENT_PURPOSES, outcome: ["succeeded", "marked_paid", "confirmed"] } },

  // Reviews (Takes)
  review_started: { area: "reviews", from: "client", props: { mode: ["text", "voice"] }, required: ["mode"] },
  voice_recorded: { area: "reviews", from: "client", props: { seconds: "int" } },
  review_posted: { area: "reviews", from: "server", props: { level: LEVELS, has_photo: "bool", mode: ["text", "voice"] },
    required: ["level"] },
  review_edited: { area: "reviews", from: "client", props: {} },
  review_reported: { area: "reviews", from: "client",
    props: { reason: ["spam", "fake", "offensive", "personal_info", "wrong_place", "safety", "other"] } },

  // Retention
  alert_sent: { area: "retention", from: "server", props: { type: ALERT_TYPES, channel: ["push", "whatsapp", "in_app"] },
    required: ["type"] },
  alert_opened: { area: "retention", from: "client", props: { type: ALERT_TYPES }, required: ["type"] },
  thursday_plan_shown: { area: "retention", from: "server", props: {} },
  thursday_plan_accepted: { area: "retention", from: "client", props: {} },
  memory_viewed: { area: "retention", from: "client", props: {} },
  // One tap to turn an alert type off, and back on (docs/product/22 part 5). For "Turn off all ideas" the sender
  // writes one event per idea type that was on, so mute rate per type can be counted; `type` is left out only
  // when no single type applies. `auto_pause` is the system's own pause and is read apart from people's choices.
  alert_muted: { area: "retention", from: "server", props: { type: ALERT_TYPES, how: MUTE_HOWS }, required: ["how"] },
  alert_unmuted: { area: "retention", from: "server", props: { type: ALERT_TYPES, how: UNMUTE_HOWS }, required: ["how"] },
  // A "tell me when" watch (docs/product/22 part 5, row pbp93). Only its kind: never the words it was made from.
  watch_made: { area: "retention", from: "server", props: { kind: WATCH_KINDS }, required: ["kind"] },
  watch_ended: { area: "retention", from: "server", props: { kind: WATCH_KINDS, why: WATCH_END_WHYS },
    required: ["kind", "why"] },
  // Once a day per person and experiment, when the arm is actually seen (docs/product/22 part 7).
  experiment_shown: { area: "retention", from: "server", props: { experiment: EXPERIMENTS, arm: EXPERIMENT_ARMS },
    required: ["experiment", "arm"] },

  // Explore, trending and good-for (docs/product/20, 21 and 22 part 5, row pbp96). The item is the event's own
  // `place_id` or `event_id`; a thing to do has no ID field yet, so it is named by `target` alone. No words typed
  // by the person and no position finer than the area go in any of these.
  explore_viewed: { area: "explore", from: "client",
    props: { window: EXPLORE_WINDOWS, tab: ["all", "trending"], personal: "bool" }, required: ["window"] },
  why_opened: { area: "explore", from: "client", props: { target: EXPLORE_TARGETS, sheet: WHY_SHEETS },
    required: ["target", "sheet"] },
  not_for_me: { area: "explore", from: "client", props: { target: EXPLORE_TARGETS }, required: ["target"] },
  trending_tapped: { area: "explore", from: "client",
    props: { window: TRENDING_WINDOWS, position: "int", target: EXPLORE_TARGETS }, required: ["window"] },
  good_for_tapped: { area: "explore", from: "client", props: { tag: GOOD_FOR_TAGS, level: GOOD_FOR_LEVELS },
    required: ["tag"] },
  // A booking hand-off written on the server (docs/product/21 part 8). The reasons are counted, never carried.
  handoff_made: { area: "explore", from: "server", props: { party_size: "int", reasons: "int" },
    required: ["party_size"] },

  // Venue side
  listing_claimed: { area: "venue", from: "server", props: { method: ["code", "site_link", "documents"] } },
  listing_edited: { area: "venue", from: "server", props: { field_count: "int" } },
  menu_uploaded: { area: "venue", from: "server", props: {} },
  booking_replied: { area: "venue", from: "server",
    props: { answer: ["yes", "yes_unsure", "no", "other_time", "needs_info", "deposit", "stop", "unclear"] } },
  takedown_requested: { area: "venue", from: "server", props: { scope: ["item", "source", "venue", "all_from_domain"] } },

  // Data operations (discovery and the curator)
  item_discovered: { area: "data_ops", from: "server", props: { kind: ITEM_KINDS, source_id: "uuid" } },
  item_auto_published: { area: "data_ops", from: "server", props: { kind: ITEM_KINDS, source_id: "uuid" } },
  item_queued: { area: "data_ops", from: "server", props: { kind: ITEM_KINDS, source_id: "uuid" } },
  item_approved: { area: "data_ops", from: "server", props: { kind: ITEM_KINDS, source_id: "uuid" } },
  item_rejected: { area: "data_ops", from: "server", props: { kind: ITEM_KINDS, source_id: "uuid" } },
  item_corrected: { area: "data_ops", from: "server", props: { kind: ITEM_KINDS, source_id: "uuid" } },
  item_cancel_detected: { area: "data_ops", from: "server", props: { kind: ITEM_KINDS, source_id: "uuid" } },

  // Buzz label (docs/product/19, B46): which label showed, never which source or person.
  buzz_label_shown: { area: "buzz", from: "client", props: { kind: BUZZ_KINDS }, required: ["kind"] },
  buzz_sheet_opened: { area: "buzz", from: "client", props: {} },
  buzz_source_tapped: { area: "buzz", from: "client", props: {} },
} as const satisfies Record<string, EventSpec>;

export type TrackingPlan = typeof TRACKING_PLAN;
export type EventName = keyof TrackingPlan;
export const EVENT_NAMES = Object.keys(TRACKING_PLAN).sort() as EventName[];

// Types from the plan ----------------------------------------------------------------------------

type ValueOf<K> = K extends "bool" ? boolean
  : K extends "int" ? number
  : K extends "uuid" ? string
  : K extends readonly (infer W)[] ? W
  : never;

type Spec<N extends EventName> = TrackingPlan[N];
type PropSpec<N extends EventName> = Spec<N>["props"];
type RequiredKeys<N extends EventName> = Spec<N> extends { required: readonly (infer R)[] } ? R & keyof PropSpec<N> : never;

/** The properties `track(name, props)` accepts for one event, with required ones required. */
export type PropsOf<N extends EventName> = [keyof PropSpec<N>] extends [never]
  ? Record<string, never>
  : { [K in RequiredKeys<N>]: ValueOf<PropSpec<N>[K]> }
    & { [K in Exclude<keyof PropSpec<N>, RequiredKeys<N>>]?: ValueOf<PropSpec<N>[K]> };

/** Events the app and web may send. Server events are sent by the API and worker. */
export type ClientEventName = { [N in EventName]: TrackingPlan[N]["from"] extends "client" ? N : never }[EventName];
