import { ALL_TYPES, type Channel, type NotifyClass, type SuppressionReason, type TypeDef } from "./catalogue";
import type { NotifyConfig } from "./config";
import { localParts, quietEnd, type QuietSpan } from "./time";

/**
 * Who gets what, on which channel, and when. Pure: everything it needs is in `Facts`, so every
 * limit and quiet-hour case is a plain unit test, and the dry run plays the same code.
 *
 * The order of the checks:
 *   1. the account can be messaged (not suspended or being deleted);
 *   2. the message still makes sense (not expired; the Plan is still at a stage it fits; the person
 *      is still in it);
 *   3. consent and the person's switches (alerts need a notification consent whose wording covers
 *      them; offers also the marketing consent; the master switch, the type switch, muted Crews);
 *   4. a channel: push first; WhatsApp only on the day of a Plan (or for a web guest) with the
 *      WhatsApp consent; Thursday ideas on WhatsApp instead of push for a person with the marketing
 *      and WhatsApp consents, while `notify.thursday_whatsapp` is on (decision #14); SMS only for
 *      sign-in codes;
 *   5. quiet hours, 23:00-09:00 and the person's own, except from 3 hours before tonight's Plan
 *      until it is over: wait until they end, or drop the message if it would be stale by then;
 *   6. limits: alerts only if nothing was sent today and fewer than 5 in 7 days, and within their
 *      own per-type limit; any other message at most 3 a day unless it is about the person's own
 *      Plan that is today (C-NOT: "No more than 3 a day unless your plan is tonight"). A venue's
 *      reply that needs the person's answer (declined, another time) follows the same rules
 *      (founder decision #13, 30 Nov 2026): it waits for quiet hours to end or is dropped as stale,
 *      and either way it stays in Activity; the booking agent's own timeout handles the lapse.
 *      A group-loop message also obeys the per-plan cap of plan/12 1.7 (`planCapHold`): a friend gets
 *      2 capped messages a plan, or 3 with a change; the organiser 5 before the table time. A lost
 *      table (T25) is outside that cap and outside quiet hours.
 */

export interface Pref {
  push: boolean;
  whatsapp: boolean;
  quiet: QuietSpan | null;
  mutedCrews: readonly string[];
}

export interface PlanFacts {
  status: string;
  /** When the Plan starts: the confirmed booking, else the agreed window, else the proposed one. */
  start: Date | null;
  /** The Plan's own date (plans.plan_date), YYYY-MM-DD in the city. */
  date: string | null;
  /** The recipient's place in the Plan; null if they are not (or no longer) a member. */
  member: { state: string; approved: boolean } | null;
  /**
   * The recipient's own answer to a party: where they stand with the host, and whether they said going or maybe.
   * Null or absent: they have not answered, their answer is gone, or they share a block with the host.
   */
  partyGuest?: { standing: "waiting" | "let_in" | "refused"; coming: boolean } | null;
  /** A call-off for a guest who was let in, then told no, and never got that no (payload.noNotSent): they still believe they are in. */
  noNotSent?: boolean;
  /** The recipient is the organiser (join requests go to them). */
  isOrganiser: boolean;
  /** The message was made for another start time (the Plan moved since). */
  startMoved: boolean;
  /**
   * pb2b: the recipient's place in the reminder order (1 is the organiser, then by when added), and
   * the reminder limit of the organiser's tier. Absent or null: not counted (a party RSVP, a caller
   * that does not count), and the message is not held back by it.
   */
  remind?: { rank: number | null; limit: number } | null;
  /** The winning event was cancelled or postponed. */
  eventOff?: boolean;
}

export interface Counts {
  /** Messages (push or WhatsApp) sent or in flight today, local day, any class. */
  today: number;
  /** As `today`, but only plan and alert messages (not tonight's Plan, not account). */
  todayCapped: number;
  /** Messages in the last 7 days, any class. */
  week: number;
  /** Of this same type in its own window (TypeDef.perType). */
  sameType: number;
  /**
   * For a Plan message: what this person has had for this Plan from the capped set of their role
   * (plan/12 1.7), sent or in flight. `changes` is how many of those were a changed place or time or
   * a quick re-pick. Absent means none (a message with no Plan, or a caller that does not count).
   */
  planCap?: { counted: number; changes: number };
}

export interface Facts {
  now: Date;
  tz: string;
  def: TypeDef;
  /** When the message was queued. */
  createdAt: Date;
  /** payload.expiresAt, if the producer set one. */
  expiresAt: Date | null;
  /** payload.crewId, for muted Crews. */
  crewId: string | null;
  /** payload.whatsappRefused: WhatsApp already refused this message, so it goes by push (Thursday ideas). */
  whatsappRefused?: boolean;
  user: { status: string; deleted: boolean; kind: "member" | "guest" };
  /** The latest answer for each consent; null means never asked. */
  consent: {
    notifications: boolean | null;
    whatsapp: boolean | null;
    marketing: boolean | null;
    notificationsWording?: string | null;
    whatsappWording?: string | null;
  };
  prefs: { all: Pref | null; type: Pref | null };
  devices: number;
  whatsapp: { linked: boolean; optedOut: boolean };
  plan: PlanFacts | null;
  /** A saved-place alert whose place or event has since been hidden or removed. */
  targetGone?: boolean;
  counts: Counts;
}

export type Decision =
  | { action: "send"; channel: Exclude<Channel, "in_app">; class: NotifyClass; fallback: "whatsapp" | null; why: string }
  | { action: "defer"; until: Date; class: NotifyClass; why: string }
  | { action: "suppress"; reason: SuppressionReason; class: NotifyClass; why: string };

const H = 3_600_000;
const M = 60_000;

/** pb2b: the messages the plan reminder limit covers: Tilly's reminders and nudges (brief section 2). */
export const REMINDER_TYPES: ReadonlySet<string> = new Set(["plan_reminder", "plan_nudge"]);

/** A Plan is "tonight" from a few hours before it starts until it is well over. */
export function isTonight(start: Date | null, now: Date, cfg: NotifyConfig): boolean {
  if (!start) return false;
  const t = now.getTime();
  return t >= start.getTime() - cfg.tonight.beforeH * H && t <= start.getTime() + cfg.tonight.afterH * H;
}

/** The Plan is today in the city (by its start, or by its date while it has no time yet). */
export function isDayOf(plan: PlanFacts, now: Date, tz: string, cfg: NotifyConfig): boolean {
  if (isTonight(plan.start, now, cfg)) return true;
  const today = localParts(now, tz).date;
  if (plan.start) return localParts(plan.start, tz).date === today;
  return plan.date === today;
}

/**
 * "Tonight" has two widths. For the limits, a Plan is tonight all day long on the day it happens
 * (and through the night after). For quiet hours, only from 3 hours before it starts: a 03:00
 * nudge for a 20:00 dinner still waits until 09:00.
 */
export function classOf(f: Facts, cfg: NotifyConfig): NotifyClass {
  if (f.def.base === "account") return "account";
  if (f.def.base === "alert") return "alert";
  return f.def.canBeTonight && f.plan && isDayOf(f.plan, f.now, f.tz, cfg) ? "tonight" : "plan";
}

/**
 * Plan messages the person needs or asked for, which the 3-a-day plan limit never holds (plan/12
 * 1.7: table lost, the helper request, the answer to their own re-pick ask, "We're here"). A lost
 * table is "push at once"; a held row is suppressed, so it would never reach the person later.
 */
const NEVER_HELD_BY_DAY: ReadonlySet<string> = new Set(["plan_table_lost", "plan_helper_request", "plan_repick_answer", "plan_checkin"]);

/** Never sent, by push or WhatsApp, once the winning event is cancelled or postponed: each says the night is on, or asks how it was. */
const HELD_WHEN_EVENT_OFF: ReadonlySet<string> = new Set(["plan_locked", "plan_place_changed", "plan_reminder", "party_reminder", "review_nudge"]);

const pushOn = (p: Pref | null) => p?.push ?? true;
const whatsappOn = (p: Pref | null) => p?.whatsapp ?? true;

/**
 * The per-plan cap (plan/12 1.7). Returns why the message is held, or null. A friend (the
 * co-organiser too) gets 2 capped messages a plan, or 3 once the place or time changed or a quick
 * re-pick started (this message counts as a change if it is one). The organiser gets 5 before the
 * table time. A message outside the cap, or one that does not count for this reader, is never held.
 */
function planCapHold(f: Facts, cfg: NotifyConfig): string | null {
  const cap = f.def.planCap;
  if (typeof cap !== "object" || !f.plan) return null;
  const organiser = f.plan.isOrganiser;
  if (!cap.counts.includes(organiser ? "organiser" : "friend")) return null;
  const had = f.counts.planCap ?? { counted: 0, changes: 0 };
  if (organiser) {
    if (f.plan.start && f.now.getTime() >= f.plan.start.getTime()) return null;
    return had.counted >= cfg.planCap.organiser ? `already ${had.counted} messages about this plan for the organiser` : null;
  }
  // One extra message for a change, not one per change: a second change counts against the plain cap.
  const extra = had.changes > 0 ? !cap.change : true;
  const limit = (cap.change || had.changes > 0) && extra ? cfg.planCap.friendWithChange : cfg.planCap.friend;
  return had.counted >= limit ? `already ${had.counted} messages about this plan` : null;
}

/** Does this party notice still fit the guest it is for (TypeDef.partyGuest)? */
function fitsPartyGuest(def: TypeDef, { partyGuest: g, noNotSent }: PlanFacts): boolean {
  const want = def.partyGuest;
  if (!g) return false;
  if (def.type === "party_cancelled" && noNotSent && g.standing === "refused") return g.coming;
  if (want === "refused") return g.standing === "refused";
  return g.coming && (want === "let_in" ? g.standing === "let_in" : g.standing !== "refused");
}

export function decide(f: Facts, cfg: NotifyConfig): Decision {
  const def = f.def;
  const cls = classOf(f, cfg);
  const suppress = (reason: SuppressionReason, why: string): Decision => ({ action: "suppress", reason, class: cls, why });

  // 1. The account.
  if (f.user.deleted || f.user.status !== "active") return suppress("account_inactive", `account is ${f.user.deleted ? "deleted" : f.user.status}`);

  // 2. Still makes sense.
  const expires = f.expiresAt ?? new Date(f.createdAt.getTime() + def.staleAfterMin * M);
  if (f.now.getTime() > expires.getTime()) return suppress("stale", "the moment has passed");
  if (f.targetGone) return suppress("stale", "no longer listed");
  if (def.planBound) {
    if (!f.plan) return suppress("stale", "the plan is gone");
    if (def.liveStates && !def.liveStates.includes(f.plan.status)) return suppress("stale", `the plan is now ${f.plan.status}`);
    if (f.plan.startMoved) return suppress("stale", "the plan time changed");
    if (f.plan.eventOff && HELD_WHEN_EVENT_OFF.has(def.type)) return suppress("stale", "the event is off");
    const m = f.plan.member;
    const asOrganiser = def.type === "plan_join_request" && f.plan.isOrganiser;
    if (def.partyGuest) {
      if (!fitsPartyGuest(def, f.plan)) return suppress("stale", "no longer fits this guest");
    } else if (!asOrganiser) {
      if (!m || !m.approved) return suppress("stale", "no longer in the plan");
      if (m.state === "out" && !def.reachesOut) return suppress("stale", "said they can't make it");
    }
    // pb2b: on a free plan Tilly reminds only the first people in a plan. Everyone else still joins,
    // sees the plan and votes; the organiser shares the link with them.
    const r = f.plan.remind;
    if (cfg.remindLimitOn && REMINDER_TYPES.has(def.type) && r && r.rank !== null && r.rank > r.limit) {
      return suppress("limit", `outside the ${r.limit} people Tilly reminds in this plan`);
    }
  }

  // 3. Consent and switches.
  if (cls === "alert" && f.consent.notifications === true && !cfg.alertWordings.includes((f.consent.notificationsWording ?? "").toLowerCase())) {
    return suppress("no_consent", "the notification consent covers plan updates, not ideas");
  }
  if (def.marketing && f.consent.marketing !== true) return suppress("no_consent", "no marketing consent");
  const all = f.prefs.all;
  const own = def.switchable ? f.prefs.type : null;
  if (f.crewId && [...(all?.mutedCrews ?? []), ...(own?.mutedCrews ?? [])].includes(f.crewId)) {
    return suppress("type_off", "this crew is muted");
  }

  // 4. A channel. SMS only for sign-in codes.
  if (def.sms) return { action: "send", channel: "sms", class: cls, fallback: null, why: "sign-in code" };

  const pushAllowedByPrefs = pushOn(all) && pushOn(own);

  // In-app only: the row stays in Activity and on the plan card, and never pushes or goes to
  // WhatsApp. It is recorded as suppressed with channel in_app, so it uses no cap or daily slot
  // (only sent rows are counted). A person who turned the type off does not get it at all. The
  // reason column has no "in_app" value yet (a migration would add it), so it reads `no_channel`.
  if (def.inApp) {
    return pushAllowedByPrefs ? suppress("no_channel", "in-app only: shown in Activity, never pushed") : suppress("type_off", "notifications are off");
  }
  const canPush = pushAllowedByPrefs && f.consent.notifications === true && f.devices > 0;

  const planToday = f.plan ? isDayOf(f.plan, f.now, f.tz, cfg) : false;
  // Thursday ideas on WhatsApp (decision #14): a marketing template, so only with C-MKT and the switch on.
  const ideasOnWhatsApp = def.whatsapp === "ideas_opt_in" && cfg.thursdayWhatsApp && f.consent.marketing === true && !f.whatsappRefused;
  const waForType =
    def.whatsapp === "day_of" ? planToday :
    def.whatsapp === "guest" ? planToday || f.user.kind === "guest" :
    ideasOnWhatsApp;
  const canWhatsApp =
    waForType && whatsappOn(all) && whatsappOn(own) && f.consent.whatsapp === true &&
    cfg.whatsappWordings.includes((f.consent.whatsappWording ?? "").toLowerCase()) && f.whatsapp.linked && !f.whatsapp.optedOut;

  let channel: "push" | "whatsapp";
  // The person opted in to ideas on WhatsApp: it goes there instead of push (one message, not two).
  if (ideasOnWhatsApp && canWhatsApp && f.consent.notifications === true) channel = "whatsapp";
  else if (canPush) channel = "push";
  // Ideas never reach WhatsApp without the notification consent that covers them (step 3).
  else if (canWhatsApp && def.whatsapp !== "ideas_opt_in") channel = "whatsapp";
  else if (!pushAllowedByPrefs) return suppress("type_off", def.switchable && own && !own.push ? "this type is off" : "notifications are off");
  else if (f.consent.notifications !== true) return suppress("no_consent", "no notification consent");
  else return suppress("no_channel", "no device and no WhatsApp");

  // 5. Quiet hours (the city's and the person's own), except around tonight's Plan and account messages.
  const aroundTonight = cls === "tonight" && f.plan !== null && isTonight(f.plan.start, f.now, cfg);
  // A venue's reply that needs an answer gets no carve-out (founder decision #13, 30 Nov 2026).
  // A table lost (T25) is pushed at once, outside quiet hours.
  if (cls !== "account" && !aroundTonight && !def.ignoresQuiet) {
    const spans = [cfg.quiet, ...(all?.quiet ? [all.quiet] : []), ...(own?.quiet ? [own.quiet] : [])];
    const end = quietEnd(f.now, f.tz, spans);
    if (end === null) return suppress("quiet_hours", "quiet all day");
    if (end.getTime() > f.now.getTime()) {
      if (end.getTime() > expires.getTime()) return suppress("quiet_hours", "would be stale by the end of quiet hours");
      return { action: "defer", until: end, class: cls, why: "quiet hours" };
    }
  }

  // 6. Limits.
  if (cls === "alert") {
    if (f.counts.today >= cfg.alertPushPerDay) return suppress("limit", `already ${f.counts.today} today`);
    if (f.counts.week >= cfg.alertPushPerWeek) return suppress("limit", `already ${f.counts.week} this week`);
  }
  if (def.perType && f.counts.sameType >= def.perType.max) {
    return suppress("limit", `${def.type}: ${f.counts.sameType} in ${def.perType.windowDays} days`);
  }
  if (cls === "plan" && !NEVER_HELD_BY_DAY.has(def.type) && f.counts.todayCapped >= cfg.pushPerDay) {
    return suppress("limit", `already ${f.counts.todayCapped} plan messages today`);
  }

  const held = planCapHold(f, cfg);
  if (held) return suppress("limit", held);

  const fallback = channel === "push" && canWhatsApp && def.whatsapp !== "ideas_opt_in" ? "whatsapp" : null;
  return { action: "send", channel, class: cls, fallback, why: channel === "push" ? "push" : "WhatsApp: no push for this person" };
}

export { ALL_TYPES };
