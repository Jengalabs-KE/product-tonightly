/**
 * Every notification type Tonightly sends, and the rules each one follows. The policy reads only
 * this table, so a new type is one row here plus one template.
 *
 * Sources: docs/product/03 (D15 nudges, E2 reminders, E9 review nudge, Q8 Thursday plan, Q10
 * limits, O19 opening soon), 04 (nudges), 09 (party reminders), 18 (retention actions and the
 * global limit), plan/04 B24 and the consent wording C-NOT, C-MKT and C-WAR (docs/legal/07).
 */

export type NotifyClass = "tonight" | "plan" | "alert" | "account";
export type Channel = "push" | "whatsapp" | "sms" | "in_app";
export type SuppressionReason = "limit" | "quiet_hours" | "no_consent" | "type_off" | "no_channel" | "stale" | "account_inactive";

/** Where a type sits on the settings screen (B17). */
export type SettingsGroup = "plans" | "reminders" | "bookings" | "money" | "ideas" | "safety";

export interface TypeDef {
  type: string;
  /** Plain-English name on the settings screen. */
  label: string;
  group: SettingsGroup;
  /**
   * plan: about a Plan the person is in; becomes `tonight` when that Plan is tonight.
   * alert: something we start ourselves; counted against the 1-a-day and 5-a-week limit.
   * account: sign-in and safety; no limits.
   */
  base: "plan" | "alert" | "account";
  /** The payload names a Plan; the message goes stale when the Plan is no longer in `liveStates`. */
  planBound: boolean;
  /** Plan statuses in which the message still makes sense (planBound types only). */
  liveStates?: readonly string[];
  /**
   * About a Plan the person is in, so it counts as "tonight" on the day of the Plan (no daily cap,
   * quiet hours only around the Plan). False for invites and join requests (the Plan is not theirs
   * yet) and for what comes after the night (review nudge, Square up).
   */
  canBeTonight: boolean;
  /** The person can turn this type off on its own. Non-switchable types still obey the master switch. */
  switchable: boolean;
  /** Needs the separate marketing consent (C-MKT). */
  marketing: boolean;
  /**
   * WhatsApp is a second channel, used only when push cannot reach the person:
   * never; day_of (the Plan is today or tonight); guest (as day_of, and any day for a web guest,
   * who has no app); ideas_opt_in (Thursday ideas, founder decision #14, 30 Nov 2026): on WhatsApp
   * instead of push for a person who said yes to marketing (C-MKT) and to WhatsApp, while the
   * `notify.thursday_whatsapp` switch in app_config is on (off until Meta approves the marketing
   * template `weekend_ideas`). Everyone else keeps push.
   */
  whatsapp: "never" | "day_of" | "guest" | "ideas_opt_in";
  /** Dropped as stale if not delivered this many minutes after it was queued (payload.expiresAt wins). */
  staleAfterMin: number;
  /** Extra limit for this type alone: at most `max` in `windowDays` days (per Plan when `samePlan`). */
  perType?: { max: number; windowDays: number; samePlan?: boolean };
  /** Out members still get it (only "called off"). */
  reachesOut?: boolean;
  /** Not produced yet: the catalogue knows it so settings and B28/B29 can use it later. */
  later?: boolean;
  /** SMS is allowed only here (plan/04 B24: SMS only for sign-in codes). */
  sms?: boolean;
  /**
   * The per-plan message cap (plan/12 1.7). Absent: the older limits are all that apply.
   * "outside": the person needs it or asked for it; never counted and never held by the cap.
   * Otherwise it is one of the capped messages: `counts` names who it counts for (a co-organiser
   * is a friend), and `change` marks a changed place or time, which opens a friend's third slot.
   */
  planCap?: "outside" | { counts: readonly CapRole[]; change?: boolean };
  /** Pushed at once: quiet hours do not hold it (T25, table lost). */
  ignoresQuiet?: boolean;
}

/** Whose cap a capped message counts toward: the organiser's, or a friend's (the co-organiser too). */
export type CapRole = "friend" | "organiser";

const OPEN = ["draft", "gathering", "voting"] as const;
const DECIDED = ["locked", "booking", "booked"] as const;

const T = (d: Omit<TypeDef, "canBeTonight" | "switchable" | "marketing"> & Partial<TypeDef>): TypeDef => ({
  canBeTonight: d.base === "plan",
  switchable: true,
  marketing: false,
  ...d,
});

export const CATALOGUE: readonly TypeDef[] = [
  // Plans (queued by B09 in apps/api) ------------------------------------------------------------
  T({ type: "plan_invite", label: "Invites to a plan", group: "plans", base: "plan", planBound: true, liveStates: OPEN, whatsapp: "never", staleAfterMin: 24 * 60, canBeTonight: false, planCap: "outside" }),
  T({ type: "plan_join_request", label: "Someone asks to join your plan", group: "plans", base: "plan", planBound: true, liveStates: OPEN, whatsapp: "never", staleAfterMin: 12 * 60, canBeTonight: false }),
  T({ type: "plan_join_approved", label: "You're let in to a plan", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "guest", staleAfterMin: 12 * 60, canBeTonight: false }),
  T({ type: "plan_nudge", label: "Nudges to answer, pitch or vote", group: "plans", base: "plan", planBound: true, liveStates: ["gathering", "voting"], whatsapp: "guest", staleAfterMin: 3 * 60 }),
  T({ type: "plan_extended", label: "More time to vote", group: "plans", base: "plan", planBound: true, liveStates: ["voting"], whatsapp: "guest", staleAfterMin: 30 }),
  T({ type: "plan_locked", label: "It's on", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "guest", staleAfterMin: 12 * 60, planCap: { counts: ["friend"] } }),
  T({ type: "plan_reopened", label: "A plan opens again", group: "plans", base: "plan", planBound: true, liveStates: ["voting"], whatsapp: "guest", staleAfterMin: 6 * 60 }),
  T({ type: "plan_cancelled", label: "A plan is called off", group: "plans", base: "plan", planBound: true, liveStates: ["cancelled"], whatsapp: "guest", staleAfterMin: 12 * 60, reachesOut: true }),

  // Reminders (made here, docs/product/03 E2 and 09) --------------------------------------------
  T({ type: "plan_reminder", label: "Plan reminders", group: "reminders", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "day_of", staleAfterMin: 3 * 60, planCap: { counts: ["friend"] } }),
  // Parties do not vote or lock: they stay "gathering" until they happen. Outside the group-loop cap.
  T({ type: "party_reminder", label: "Party reminders", group: "reminders", base: "plan", planBound: true, liveStates: ["gathering", "voting", ...DECIDED], whatsapp: "day_of", staleAfterMin: 3 * 60, planCap: "outside" }),

  // The group loop (plan/12 1.7): who hears what, and which messages the per-plan cap counts. -----
  // Counted for the organiser: the lock prompt (K1), the K4 prompt, the walk-in offer, a change.
  T({ type: "plan_lock_prompt", label: "Confirm the pick", group: "plans", base: "plan", planBound: true, liveStates: OPEN, whatsapp: "day_of", staleAfterMin: 90, planCap: { counts: ["organiser"] } }),
  // A changed place or time reaches friends (their one extra message) and the organiser (a change).
  T({ type: "plan_place_changed", label: "The place changed", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "guest", staleAfterMin: 12 * 60, planCap: { counts: ["friend", "organiser"], change: true } }),
  // K4, RSVP by (shape D). Written by the timers part (plg3t); the plan is already `locked`.
  T({ type: "plan_rsvp_prompt", label: "Give the venue the final number", group: "plans", base: "plan", planBound: true, liveStates: ["locked"], whatsapp: "day_of", staleAfterMin: 3 * 60, planCap: { counts: ["organiser"] } }),
  // K13, no table yet: walk-in places. Written by plg3t. Not on the outside list of 1.7, so it is counted.
  T({ type: "plan_walk_in", label: "Walk-in places", group: "plans", base: "plan", planBound: true, liveStates: ["locked", "booking"], whatsapp: "day_of", staleAfterMin: 3 * 60, planCap: { counts: ["organiser"] } }),
  // K9, a reachable friend is asked to help book. They need it, so it is outside the cap.
  T({ type: "plan_helper_request", label: "Help book the table", group: "plans", base: "plan", planBound: true, liveStates: ["locked", "booking"], whatsapp: "day_of", staleAfterMin: 60, planCap: "outside", later: true }),
  // The answer to your own re-pick ask (1.8). You asked for it, so it is outside the cap.
  T({ type: "plan_repick_answer", label: "Your ask for another place", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, planCap: "outside", later: true }),
  // A quick re-pick starts: one push to friends, and it opens their third slot.
  T({ type: "plan_quick_repick", label: "A quick re-pick", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "day_of", staleAfterMin: 20, planCap: { counts: ["friend"], change: true }, later: true }),
  // T25: the table is lost. Organiser and co-organiser are pushed at once, outside the cap and quiet hours.
  T({ type: "plan_table_lost", label: "The table fell through", group: "bookings", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "day_of", staleAfterMin: 3 * 60, switchable: false, planCap: "outside", ignoresQuiet: true, later: true }),
  // K23, the weekly prompt to repeat last week's plan. No live plan to count against.
  T({ type: "plan_weekly_prompt", label: "Same again this week?", group: "plans", base: "plan", planBound: false, whatsapp: "never", staleAfterMin: 20 * 60, perType: { max: 1, windowDays: 6 }, canBeTonight: false, planCap: "outside", later: true }),
  // K20, "We're here" at the table time. The night itself, so outside the cap.
  T({ type: "plan_were_here", label: "We're here", group: "reminders", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "day_of", staleAfterMin: 90, planCap: "outside", later: true }),

  // Bookings and money (queued by B29 and B23/B16 through send()) --------------------------------
  T({ type: "booking_confirmed", label: "Booking confirmed", group: "bookings", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "day_of", staleAfterMin: 12 * 60, switchable: false, later: true, planCap: { counts: ["organiser"] } }),
  T({ type: "booking_declined", label: "Booking not confirmed", group: "bookings", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "day_of", staleAfterMin: 6 * 60, switchable: false, later: true, planCap: { counts: ["organiser"] } }),
  T({ type: "booking_counter_offer", label: "The venue offers another time", group: "bookings", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "day_of", staleAfterMin: 15, switchable: false, later: true, planCap: "outside" }),
  T({ type: "squareup_request", label: "Square up", group: "money", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "day_of", staleAfterMin: 24 * 60, later: true, canBeTonight: false }),
  T({ type: "squareup_reminder", label: "Square up reminders", group: "money", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "day_of", staleAfterMin: 24 * 60, perType: { max: 2, windowDays: 30, samePlan: true }, later: true, canBeTonight: false }),

  // Safety (B28's plan manager) -----------------------------------------------------------------
  T({ type: "home_safe", label: "Home safe check", group: "safety", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "day_of", staleAfterMin: 90, switchable: false, later: true }),

  // Alerts and ideas (made here, docs/product/18) ------------------------------------------------
  // The morning after belongs to the Plan the person was in (plan/03: the plan manager's review
  // nudge), so it is a plan message: the 3-a-day cap, but not the alert budget. Push only.
  T({ type: "review_nudge", label: "How was it?", group: "reminders", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "never", staleAfterMin: 12 * 60, canBeTonight: false, planCap: "outside" }),
  T({ type: "thursday_plan", label: "Thursday weekend ideas", group: "ideas", base: "alert", planBound: false, whatsapp: "ideas_opt_in", staleAfterMin: 20 * 60, perType: { max: 1, windowDays: 6 } }),
  T({ type: "favourite_place_event", label: "New events at places you like", group: "ideas", base: "alert", planBound: false, whatsapp: "never", staleAfterMin: 24 * 60, perType: { max: 1, windowDays: 1 } }),
  T({ type: "new_near_you", label: "New places near you", group: "ideas", base: "alert", planBound: false, whatsapp: "never", staleAfterMin: 48 * 60, perType: { max: 2, windowDays: 7 } }),
  T({ type: "opening_soon", label: "A place you saved opens tomorrow", group: "ideas", base: "alert", planBound: false, whatsapp: "never", staleAfterMin: 18 * 60 }),
  T({ type: "deal_alert", label: "Deals at places you saved", group: "ideas", base: "alert", planBound: false, whatsapp: "never", staleAfterMin: 24 * 60, perType: { max: 2, windowDays: 7 }, marketing: true, later: true }),
  T({ type: "group_memory", label: "Back to a great night", group: "ideas", base: "alert", planBound: false, whatsapp: "never", staleAfterMin: 24 * 60, perType: { max: 1, windowDays: 30 }, later: true }),
  T({ type: "win_back", label: "One idea when you've been away", group: "ideas", base: "alert", planBound: false, whatsapp: "never", staleAfterMin: 24 * 60, perType: { max: 1, windowDays: 21 }, later: true }),

  // Account ---------------------------------------------------------------------------------------
  T({ type: "sign_in_code", label: "Sign-in codes", group: "safety", base: "account", planBound: false, whatsapp: "never", staleAfterMin: 5, switchable: false, sms: true }),
];

const BY_TYPE = new Map(CATALOGUE.map((d) => [d.type, d]));

export function typeDef(type: string): TypeDef | undefined {
  return BY_TYPE.get(type);
}

export function isKnownType(type: string): boolean {
  return BY_TYPE.has(type);
}

/** The capped types that count toward one role's cap, and which of them are changes. */
export function capTypes(role: CapRole): { counted: string[]; change: string[] } {
  const counted = CATALOGUE.filter((d) => typeof d.planCap === "object" && d.planCap.counts.includes(role));
  return {
    counted: counted.map((d) => d.type),
    change: counted.filter((d) => typeof d.planCap === "object" && d.planCap.change).map((d) => d.type),
  };
}

/** The row in notification_prefs that holds the master switches and the person's own quiet hours. */
export const ALL_TYPES = "all";

/** What the settings screen lists: switchable types that are produced today, by group. */
export function settingsTypes(): TypeDef[] {
  return CATALOGUE.filter((d) => d.switchable && !d.later);
}
