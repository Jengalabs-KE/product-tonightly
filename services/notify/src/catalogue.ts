/**
 * Every notification type Plansy sends, and the rules each one follows. The policy reads only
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
  /**
   * In-app only: the row stays in Activity (and on the plan card) and never pushes, nor goes to
   * WhatsApp. It uses no cap slot and no daily slot. (plan/G3-PARTS.md type table: "in-app").
   */
  inApp?: boolean;
  /**
   * For a party's guests, who are not plan members. Who it still fits when it is sent: "answered" (going or
   * maybe, let in or waiting), "let_in" (going or maybe, and let in) or "refused". Anybody else, and anybody
   * across a block with the host, does not get it. One exception: a call-off also fits a refused guest who never got
   * the no (payload.noNotSent).
   */
  partyGuest?: "answered" | "let_in" | "refused";
  /**
   * Turned off, it is still a line in Activity (never on the lock screen), because somebody could travel for nothing:
   * "always", or "was_let_in" when the guest had been let in before (payload.wasLetIn). What no longer fits, or is
   * across a block, is not kept.
   */
  keepsLine?: "always" | "was_let_in";
  /** Pushed at once: quiet hours do not hold it (T25, table lost). */
  ignoresQuiet?: boolean;
}

/** Whose cap a capped message counts toward: the organiser's, or a friend's (the co-organiser too). */
export type CapRole = "friend" | "organiser";

const OPEN = ["draft", "gathering", "voting"] as const;
const DECIDED = ["locked", "booking", "booked"] as const;
/** Parties do not vote or lock: they stay "gathering" until they happen. */
const PARTY_ON = ["gathering", "voting", ...DECIDED] as const;

const T = (d: Omit<TypeDef, "canBeTonight" | "switchable" | "marketing"> & Partial<TypeDef>): TypeDef => ({
  canBeTonight: d.base === "plan",
  switchable: true,
  marketing: false,
  ...d,
});

export const CATALOGUE: readonly TypeDef[] = [
  // Plans (queued by B09 in apps/api) ------------------------------------------------------------
  T({ type: "plan_invite", label: "Invites to a plan", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 24 * 60, canBeTonight: false, planCap: "outside" }),
  T({ type: "plan_join_request", label: "Someone asks to join your plan", group: "plans", base: "plan", planBound: true, liveStates: OPEN, whatsapp: "never", staleAfterMin: 12 * 60, canBeTonight: false }),
  // Someone who joined with a name the organiser added is now on the plan as themself; the name still counts. In-app only.
  T({ type: "plan_added_name_joined", label: "A name you added joins", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, inApp: true }),
  // T36: a seat came free and is held for you for a while (two hours at most).
  T({ type: "plan_seat_offer", label: "A seat comes free on a full plan", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 120, planCap: "outside", reachesOut: true }),
  T({ type: "plan_join_approved", label: "You're let in to a plan", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, canBeTonight: false }),
  T({ type: "plan_nudge", label: "Nudges to answer, pitch or vote", group: "plans", base: "plan", planBound: true, liveStates: ["gathering", "voting"], whatsapp: "guest", staleAfterMin: 3 * 60 }),
  T({ type: "plan_extended", label: "More time to vote", group: "plans", base: "plan", planBound: true, liveStates: ["voting"], whatsapp: "never", staleAfterMin: 30 }),
  T({ type: "plan_locked", label: "It's on", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "guest", staleAfterMin: 12 * 60, planCap: { counts: ["friend"] } }),
  // In-app only (the table of plan/G3-PARTS.md): it shows in Activity and on the plan card, and never pushes.
  T({ type: "plan_reopened", label: "A plan opens again", group: "plans", base: "plan", planBound: true, liveStates: ["voting"], whatsapp: "never", staleAfterMin: 6 * 60, inApp: true }),
  T({ type: "plan_cancelled", label: "A plan is called off", group: "plans", base: "plan", planBound: true, liveStates: ["cancelled"], whatsapp: "never", staleAfterMin: 12 * 60, reachesOut: true }),
  // A called-off plan was brought back. Everyone told it was off hears this, out members too.
  T({ type: "plan_restored", label: "A called-off plan is back on", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, reachesOut: true, planCap: "outside" }),
  // pxneworg (DECISIONS #59): the organiser deleted their account and someone else runs the plan now. Everyone in it needs to know.
  T({ type: "plan_new_organiser", label: "A plan has a new organiser", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, reachesOut: true, planCap: "outside" }),

  // Parties (queued by apps/api's parties module; docs/product/09). The words say that something happened and
  // open the party's page: never the address, a door code, the host's message or what a guest answered. The
  // same limits, quiet hours and switches as a plan's. The first two go to the host and co-hosts.
  T({ type: "party_join_request", label: "Someone wants to come to your party", group: "plans", base: "plan", planBound: true, liveStates: PARTY_ON, whatsapp: "never", staleAfterMin: 12 * 60, canBeTonight: false, planCap: "outside" }),
  T({ type: "party_rsvp", label: "A guest answers your party", group: "plans", base: "plan", planBound: true, liveStates: PARTY_ON, whatsapp: "never", staleAfterMin: 12 * 60, canBeTonight: false, planCap: "outside" }),
  T({ type: "party_accepted", label: "You're let in to a party", group: "plans", base: "plan", planBound: true, liveStates: PARTY_ON, whatsapp: "never", staleAfterMin: 12 * 60, canBeTonight: false, planCap: "outside", partyGuest: "let_in" }),
  T({ type: "party_declined", label: "A host can't fit you in", group: "plans", base: "plan", planBound: true, liveStates: PARTY_ON, whatsapp: "never", staleAfterMin: 12 * 60, canBeTonight: false, planCap: "outside", partyGuest: "refused", keepsLine: "was_let_in" }),
  T({ type: "party_updated", label: "A party changes", group: "plans", base: "plan", planBound: true, liveStates: PARTY_ON, whatsapp: "never", staleAfterMin: 12 * 60, planCap: "outside", partyGuest: "answered" }),
  T({ type: "party_message", label: "A host writes to the guests", group: "plans", base: "plan", planBound: true, liveStates: PARTY_ON, whatsapp: "never", staleAfterMin: 12 * 60, planCap: "outside", partyGuest: "let_in" }),
  T({ type: "party_cancelled", label: "A party is called off", group: "plans", base: "plan", planBound: true, liveStates: ["cancelled"], whatsapp: "never", staleAfterMin: 12 * 60, planCap: "outside", partyGuest: "answered", keepsLine: "always" }),

  // Reminders (made here, docs/product/03 E2 and 09) --------------------------------------------
  // The one reminder counts for a friend and for the organiser (plan/G3-PARTS.md table).
  T({ type: "plan_reminder", label: "Plan reminders", group: "reminders", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "day_of", staleAfterMin: 3 * 60, planCap: { counts: ["friend", "organiser"] } }),
  // Outside the group-loop cap.
  T({ type: "party_reminder", label: "Party reminders", group: "reminders", base: "plan", planBound: true, liveStates: PARTY_ON, whatsapp: "never", staleAfterMin: 3 * 60, planCap: "outside" }),

  // The group loop (plan/12 1.7). The ids, cap flags, in-app flags and live states follow the fixed
  // type table of plan/G3-PARTS.md (plg3n1); the shared list is PLAN_NOTIFICATION_TYPES in
  // packages/contracts/src/notify.ts. WhatsApp is "never" for all of them: the API's WhatsApp worker
  // has a template only for plan_locked, plan_reminder and plan_nudge (noticeFor).
  // Counted for the organiser: the lock prompt (K1), the first friend's reply, the K4 prompt, a change.
  T({ type: "plan_lock_prompt", label: "Confirm the pick", group: "plans", base: "plan", planBound: true, liveStates: OPEN, whatsapp: "never", staleAfterMin: 90, planCap: { counts: ["organiser"] } }),
  // A changed place or time reaches friends (their one extra message) and the organiser (a change). It fits an open plan too (a move).
  T({ type: "plan_place_changed", label: "The place changed", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, planCap: { counts: ["friend", "organiser"], change: true } }),
  // The first friend to reply, told to the organiser once. Counted for the organiser.
  T({ type: "plan_first_reply", label: "A friend replied", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 6 * 60, planCap: { counts: ["organiser"] }, later: true }),
  // New places for the plan, one grouped notice. In-app only.
  T({ type: "plan_new_places", label: "New places for your plan", group: "plans", base: "plan", planBound: true, liveStates: OPEN, whatsapp: "never", staleAfterMin: 12 * 60, inApp: true, later: true }),
  // K4, RSVP by (shape D). Written by the timers part (plg3t).
  T({ type: "plan_rsvp_prompt", label: "Give the venue the final number", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 3 * 60, planCap: { counts: ["organiser"] } }),
  // K13, no table yet: walk-in places. In-app only, so it takes no cap slot. Written by plg3t.
  T({ type: "plan_walkin_offer", label: "Walk-in places", group: "plans", base: "plan", planBound: true, liveStates: ["locked", "booking"], whatsapp: "never", staleAfterMin: 3 * 60, inApp: true }),
  // Keep or cancel? In-app only.
  T({ type: "plan_keep_or_cancel", label: "Keep or cancel?", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, inApp: true, later: true }),
  // The private limit ask. In-app only.
  T({ type: "plan_limit_check", label: "A private question about your limit", group: "plans", base: "plan", planBound: true, liveStates: OPEN, whatsapp: "never", staleAfterMin: 12 * 60, inApp: true, later: true }),
  // K9, a reachable friend is asked to help book. They need it, so it is outside the cap.
  T({ type: "plan_helper_request", label: "Help book the table", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, "locked"], whatsapp: "never", staleAfterMin: 60, planCap: "outside", later: true }),
  // Someone asks for another place: the organiser and co-organiser see it in the app. In-app only.
  T({ type: "plan_repick_ask", label: "Someone wants another place", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 12 * 60, inApp: true }),
  // The answer to your own re-pick ask (1.8). You asked for it, so it is outside the cap.
  T({ type: "plan_repick_answer", label: "Your ask for another place", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 12 * 60, planCap: "outside" }),
  // A quick re-pick starts: one push to friends, and it opens their third slot.
  T({ type: "plan_quick_repick", label: "A quick re-pick", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 20, planCap: { counts: ["friend"], change: true }, later: true }),
  // T25: the table is lost. Organiser and co-organiser are pushed at once, outside the cap and quiet hours.
  T({ type: "plan_table_lost", label: "The table fell through", group: "bookings", base: "plan", planBound: true, liveStates: ["locked"], whatsapp: "never", staleAfterMin: 3 * 60, switchable: false, planCap: "outside", ignoresQuiet: true, later: true }),
  // K23, the weekly prompt to repeat last week's plan. Not a plan message: the daily rules apply, no cap, no live plan.
  T({ type: "crew_weekly_prompt", label: "Same again this week?", group: "plans", base: "plan", planBound: false, whatsapp: "never", staleAfterMin: 20 * 60, perType: { max: 1, windowDays: 6 }, canBeTonight: false, later: true }),
  // K20, "We're here" at the table time. The night itself, so outside the cap.
  T({ type: "plan_checkin", label: "We're here", group: "reminders", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 90, planCap: "outside", later: true }),
  // The group flow's messages (ps34, plan/19 3b.3). The note and booking changes count as a change.
  T({ type: "plan_changed", label: "Notes and changes", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, planCap: { counts: ["friend", "organiser"], change: true } }),
  // A later note on the same plan: shown in the app, never pushed.
  T({ type: "plan_note_updated", label: "Note changed", group: "plans", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, inApp: true }),
  // T35 (DECISIONS #49): "Still coming? Yes / No / Late" has no message of its own. It rides on the
  // one plan reminder the friend gets (plan_reminder above), so it takes no extra slot.
  // The resize offer goes to the organiser and the co-organiser (a friend's slot for them); "running
  // late" to the organiser. Both are counted in the per-plan cap like any other group-loop message.
  T({ type: "plan_resize_offer", label: "Resize the booking?", group: "bookings", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 3 * 60, planCap: { counts: ["friend", "organiser"] } }),
  T({ type: "plan_running_late", label: "A friend is running late", group: "plans", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 90, planCap: { counts: ["organiser"] } }),
  // Simple mode's "Not this one": the organiser sees it in the app, never who. In-app only.
  T({ type: "plan_option_turned_down", label: "The next best is up", group: "plans", base: "plan", planBound: true, liveStates: OPEN, whatsapp: "never", staleAfterMin: 12 * 60, inApp: true }),
  // K12: the organiser's self booking has no answer yet. It uses one of their slots (plan/12 1.7).
  T({ type: "plan_self_check", label: "Did they say yes?", group: "bookings", base: "plan", planBound: true, liveStates: ["booking"], whatsapp: "never", staleAfterMin: 3 * 60, planCap: { counts: ["organiser"] } }),
  // pf25: someone else has the booking now (a person on the desk, or you as the new organiser), or the
  // desk has an answer. The organiser needs it, so it is outside the cap.
  T({ type: "plan_booking_handoff", label: "Who's handling your booking", group: "bookings", base: "plan", planBound: true, liveStates: [...OPEN, ...DECIDED], whatsapp: "never", staleAfterMin: 12 * 60, planCap: "outside" }),

  // Bookings and money (queued by B29 and B23/B16 through send()) --------------------------------
  T({ type: "booking_confirmed", label: "Booking confirmed", group: "bookings", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 12 * 60, switchable: false, later: true, planCap: { counts: ["organiser"] } }),
  T({ type: "booking_declined", label: "Booking not confirmed", group: "bookings", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 6 * 60, switchable: false, later: true, planCap: { counts: ["organiser"] } }),
  T({ type: "booking_counter_offer", label: "The venue offers another time", group: "bookings", base: "plan", planBound: true, liveStates: DECIDED, whatsapp: "never", staleAfterMin: 15, switchable: false, later: true, planCap: "outside" }),
  T({ type: "squareup_request", label: "Square up", group: "money", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "never", staleAfterMin: 24 * 60, later: true, canBeTonight: false }),
  T({ type: "squareup_reminder", label: "Square up reminders", group: "money", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "never", staleAfterMin: 24 * 60, perType: { max: 2, windowDays: 30, samePlan: true }, later: true, canBeTonight: false }),

  // Safety (B28's plan manager) -----------------------------------------------------------------
  T({ type: "home_safe", label: "Home safe check", group: "safety", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "never", staleAfterMin: 90, switchable: false, later: true }),
  // News to the rest of the Plan that one of them got home (queued by apps/api's night route on the
  // first "I'm home safe" tap). Not `home_safe` above, which reminds the person who went home.
  // Short-lived: it is no use the next morning.
  T({ type: "night_home_safe", label: "A friend got home safe", group: "safety", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "never", staleAfterMin: 120 }),
  // T42: a friend in the Plan asks "Home safe?" (queued by apps/api's night route, at most one ask per
  // Plan per 30 minutes; only to members still in who haven't said they're home). Outside the per-plan
  // cap: a friend asked for it and it is about the person's safety. Quiet hours are kept: around tonight's
  // Plan they do not hold it anyway (policy step 5), and outside that it goes stale before morning rather
  // than arrive as a 9am "home safe?". Push only. Switchable, like the news that a friend got home.
  T({ type: "night_home_safe_ask", label: "A friend asks if you got home", group: "safety", base: "plan", planBound: true, liveStates: [...DECIDED, "happened"], whatsapp: "never", staleAfterMin: 30, planCap: "outside" }),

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
  // pt28 (DECISIONS #50): "tell me if a table or ticket frees up". The person asked for it, but it is
  // an alert: the 1-a-day and 5-a-week limits and the consent-wording gate apply. Queued by the database
  // (supabase/migrations/20261213150000_pt28_01_freed_alerts.sql) when a Plansy booking at the place is
  // cancelled or an event comes back on sale; payload.expiresAt is the table time or the event start.
  // Push only. Dropped if the alert was switched off or the place or event was taken down meanwhile.
  T({ type: "freed_up", label: "A table or ticket you asked about frees up", group: "bookings", base: "alert", planBound: false, whatsapp: "never", staleAfterMin: 6 * 60 }),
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
