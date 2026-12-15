import { parseHhmm, type QuietSpan } from "./time";

/**
 * The numbers behind the rules. Defaults match the B24 migration's app_config rows
 * (`notify.limits`, `notify.schedule`); `loadConfig` reads those rows so they change without a release.
 */
export interface NotifyConfig {
  /** Alerts: none if anything was sent today (docs/product/18: 1 push a day, all types). */
  alertPushPerDay: number;
  /** Alerts: none if this many were sent in the last 7 days (all types). */
  alertPushPerWeek: number;
  /** Any push that is not about tonight's Plan and is not essential: at most this many a day (C-NOT). */
  pushPerDay: number;
  /**
   * The per-plan cap on capped group-loop messages (plan/12 1.7), per person and plan: a friend gets
   * `friend`, or `friendWithChange` once the place or time changed or a quick re-pick started; the
   * organiser gets `organiser` before the table time. Fixed here; not read from app_config.
   */
  planCap: { friend: number; friendWithChange: number; organiser: number };
  /** 23:00-09:00 in the person's city time. */
  quiet: QuietSpan;
  /** A Plan is "tonight" from `beforeH` hours before it starts until `afterH` hours after. */
  tonight: { beforeH: number; afterH: number };
  /** Send tries before a message is marked failed. */
  maxAttempts: number;
  /**
   * Notification-consent wordings that cover alerts and ideas. C-NOT v1 promises plan updates only,
   * so alerts wait until B37's C-NOT v2 names them and the app records it (docs/legal/07).
   */
  alertWordings: readonly string[];
  /**
   * WhatsApp-consent wordings that cover all the person's Plans. C-WAR v1 (B19 records "c-war-1")
   * asks about "this plan" only, so WhatsApp waits for an account-wide wording (B37 request).
   */
  whatsappWordings: readonly string[];
  /**
   * Thursday ideas on WhatsApp for people who opted in (founder decision #14, 30 Nov 2026). app_config
   * `notify.thursday_whatsapp`; off until Meta approves the marketing template `weekend_ideas`.
   */
  thursdayWhatsApp: boolean;
  /**
   * pb2b: Tilly's plan reminders and nudges go only to the reminded set (the organiser, then the first
   * added, up to the organiser's tier limit in packages/contracts/src/tiers.ts). app_config
   * `notify.limits.remind_limit_on`; off until Nilay says yes (brief pb2b question 11), so production
   * keeps reminding everyone. Nobody is ever kept out of a plan by it.
   */
  remindLimitOn: boolean;
  schedule: {
    dayBeforeAt: string;
    beforeH: number;
    partyBeforeH: number;
    leaveNowMin: number;
    reviewNudgeAt: string;
    thursdayAt: string;
    alertsAt: string;
    newNearYouDays: number;
    tasteMin: number;
    activeCrewDays: number;
  };
}

export const DEFAULT_CONFIG: NotifyConfig = {
  alertPushPerDay: 1,
  alertPushPerWeek: 5,
  pushPerDay: 3,
  planCap: { friend: 2, friendWithChange: 3, organiser: 5 },
  quiet: { from: parseHhmm("23:00"), to: parseHhmm("09:00") },
  tonight: { beforeH: 3, afterH: 12 },
  maxAttempts: 4,
  alertWordings: ["c-not-2"],
  whatsappWordings: ["c-war-2"],
  thursdayWhatsApp: false,
  remindLimitOn: false,
  schedule: {
    dayBeforeAt: "18:00",
    beforeH: 2,
    partyBeforeH: 3,
    leaveNowMin: 45,
    reviewNudgeAt: "10:00",
    thursdayAt: "16:00",
    alertsAt: "11:00",
    newNearYouDays: 7,
    tasteMin: 0.5,
    activeCrewDays: 60,
  },
};

type Json = Record<string, unknown>;
/** Wording versions, compared without regard to case ("C-NOT-2" and "c-not-2" are one). */
const words = (v: unknown, d: readonly string[]): readonly string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length <= 40).map((x) => x.toLowerCase()) : d;
const num = (v: unknown, d: number, min = 0, max = 10_000): number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : d;
const hhmm = (v: unknown, d: string): string => {
  if (typeof v !== "string") return d;
  try {
    parseHhmm(v);
    return v;
  } catch {
    return d;
  }
};

/**
 * Builds the config from the app_config values. A value that is missing or not a sane number
 * keeps the default, so a typo in the admin console can never switch a limit off. The Thursday
 * WhatsApp switch is on only for the JSON value `true`.
 */
export function configFrom(limits: Json | null | undefined, schedule: Json | null | undefined, thursdayWhatsApp?: unknown): NotifyConfig {
  const l = limits ?? {};
  const s = schedule ?? {};
  const q = (l.quiet ?? {}) as Json;
  const t = (l.tonight ?? {}) as Json;
  const d = DEFAULT_CONFIG;
  return {
    alertPushPerDay: num(l.alert_push_per_day, d.alertPushPerDay, 0, 10),
    alertPushPerWeek: num(l.alert_push_per_week, d.alertPushPerWeek, 0, 50),
    pushPerDay: num(l.push_per_day, d.pushPerDay, 1, 50),
    planCap: d.planCap,
    quiet: { from: parseHhmm(hhmm(q.from, "23:00")), to: parseHhmm(hhmm(q.to, "09:00")) },
    tonight: { beforeH: num(t.before_h, d.tonight.beforeH, 0, 12), afterH: num(t.after_h, d.tonight.afterH, 0, 24) },
    maxAttempts: num(l.max_attempts, d.maxAttempts, 1, 20),
    alertWordings: words(l.alert_wordings, d.alertWordings),
    whatsappWordings: words(l.whatsapp_wordings, d.whatsappWordings),
    thursdayWhatsApp: thursdayWhatsApp === true,
    remindLimitOn: l.remind_limit_on === true,
    schedule: {
      dayBeforeAt: hhmm(s.day_before_at, d.schedule.dayBeforeAt),
      beforeH: num(s.before_h, d.schedule.beforeH, 0.5, 12),
      partyBeforeH: num(s.party_before_h, d.schedule.partyBeforeH, 0.5, 12),
      leaveNowMin: num(s.leave_now_min, d.schedule.leaveNowMin, 5, 180),
      reviewNudgeAt: hhmm(s.review_nudge_at, d.schedule.reviewNudgeAt),
      thursdayAt: hhmm(s.thursday_at, d.schedule.thursdayAt),
      alertsAt: hhmm(s.alerts_at, d.schedule.alertsAt),
      newNearYouDays: num(s.new_near_you_days, d.schedule.newNearYouDays, 1, 30),
      tasteMin: num(s.taste_min, d.schedule.tasteMin, 0, 1),
      activeCrewDays: num(s.active_crew_days, d.schedule.activeCrewDays, 1, 365),
    },
  };
}
