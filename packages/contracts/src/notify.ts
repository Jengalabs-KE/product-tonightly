import { z } from "zod";
import { IsoTime, Ok, Uuid } from "./common";
import type { RouteDef } from "./routes";

/**
 * Notifications (B24, services/notify): settings, the Activity tab, "opened", and the staff dry run.
 *
 * Owned by B24. These routes are not in `routes` yet: B09 adds them with one line
 * (`...notifyRoutes` in src/routes.ts, plus `export * from "./notify"` in src/index.ts) when it
 * mounts the handlers in apps/api (they call services/notify's getSettings, updateSetting,
 * listActivity, markOpened and dryRunWeek). Until then apps can code against these shapes.
 */

/**
 * The one shared list of group-loop notification type ids (plan/G3-PARTS.md, plg3n1's fixed type
 * table). Every part that writes a notification row for a Plan uses one of these ids, and
 * services/notify's CATALOGUE has a row for each (test: services/notify/test/config-catalogue.test.ts,
 * which also checks each one's cap flag, in-app flag and live states). `crew_weekly_prompt` is not
 * bound to a plan.
 */
export const PLAN_NOTIFICATION_TYPES = [
  "plan_locked",
  "plan_lock_prompt",
  "plan_place_changed",
  "plan_first_reply",
  "plan_new_places",
  "plan_reminder",
  "plan_checkin",
  "plan_rsvp_prompt",
  "plan_walkin_offer",
  "plan_keep_or_cancel",
  "plan_cancelled",
  "plan_reopened",
  "plan_restored",
  "plan_table_lost",
  "plan_limit_check",
  "plan_helper_request",
  "plan_repick_ask",
  "plan_repick_answer",
  "plan_quick_repick",
  "crew_weekly_prompt",
  "plan_changed",
  "plan_note_updated",
  "plan_still_coming",
  "plan_resize_offer",
  "plan_running_late",
  "plan_option_turned_down",
  "plan_self_check",
] as const;

export type PlanNotificationType = (typeof PLAN_NOTIFICATION_TYPES)[number];

/** A notification type the settings screen can show (services/notify CATALOGUE). */
export const NotificationType = z.string().regex(/^[a-z_]{3,60}$/);

const MinuteOfDay = z.number().int().min(0).max(1439);

export const QuietHours = z
  .strictObject({ from: MinuteOfDay, to: MinuteOfDay })
  .refine((q) => q.from !== q.to, { message: "quiet hours need a start and an end" });

export const NotificationSetting = z.object({
  type: NotificationType,
  /** Plain-English name, e.g. "Thursday weekend ideas". */
  label: z.string(),
  group: z.enum(["plans", "reminders", "bookings", "money", "ideas", "safety"]),
  push: z.boolean(),
  whatsapp: z.boolean(),
});

export const NotificationSettings = z.object({
  /** Master switches and the person's own quiet hours, on top of 23:00-09:00. */
  all: z.object({ push: z.boolean(), whatsapp: z.boolean(), quietHours: QuietHours.nullable() }),
  types: z.array(NotificationSetting),
  /** Crews whose Thursday ideas are muted. */
  mutedCrews: z.array(Uuid),
});

/** Path param `type` is "all" or a switchable type. Quiet hours only on "all"; muteCrew only on "thursday_plan". */
export const UpdateNotificationSettingBody = z.strictObject({
  push: z.boolean().optional(),
  whatsapp: z.boolean().optional(),
  quietHours: QuietHours.nullable().optional(),
  muteCrew: z.strictObject({ crewId: Uuid, muted: z.boolean() }).optional(),
});

export const ActivityQuery = z.strictObject({
  /** The `nextBefore` of the previous page. */
  before: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const ActivityItem = z.object({
  id: Uuid,
  type: NotificationType,
  title: z.string(),
  body: z.string(),
  /** Deep link the app opens (tonightly://...). */
  url: z.string(),
  at: IsoTime,
  opened: z.boolean(),
});

export const ActivityList = z.object({
  items: z.array(ActivityItem),
  /** Pass as `before` for the next page; null on the last page. Opaque. */
  nextBefore: z.string().nullable(),
});

export const DryRunQuery = z.strictObject({
  userId: Uuid,
  /** Start of the week (the day is taken in the city's time); default today. */
  from: IsoTime.optional(),
  days: z.coerce.number().int().min(1).max(7).optional(),
  /** Why staff are looking (kept in audit_log with the staff ID and the person's ID). */
  reason: z.string().trim().min(5).max(200),
});

export const DryRunItem = z.object({
  at: IsoTime,
  type: NotificationType,
  result: z.enum(["sent", "queued", "deferred", "suppressed", "retry", "failed", "duplicate", "skipped"]),
  channel: z.string().nullable(),
  class: z.string().nullable(),
  /** Why it was held back or waited, in plain words. */
  reason: z.string().nullable(),
  title: z.string().nullable(),
  body: z.string().nullable(),
});

export const DryRunReport = z.object({
  userId: Uuid,
  from: IsoTime,
  to: IsoTime,
  timeZone: z.string(),
  items: z.array(DryRunItem),
  totals: z.object({ sent: z.number().int(), held: z.number().int(), byChannel: z.record(z.string(), z.number().int()) }),
});

export const notifyRoutes = {
  getNotificationSettings: {
    method: "GET", path: "/me/notification-settings", access: "user", limit: "read",
    response: NotificationSettings, status: 200,
    summary: "Your notification switches, per type, and your quiet hours.",
  },
  updateNotificationSetting: {
    method: "PUT", path: "/me/notification-settings/:type", access: "user", limit: "write",
    params: z.strictObject({ type: z.union([z.literal("all"), NotificationType]) }),
    body: UpdateNotificationSettingBody, response: NotificationSettings, status: 200,
    summary: "Turn one type on or off, set quiet hours (on all), or mute a Crew's Thursday ideas.",
  },
  listActivity: {
    method: "GET", path: "/me/activity", access: "user", limit: "read",
    query: ActivityQuery, response: ActivityList, status: 200,
    summary: "Your notifications, newest first, including ones held back from the lock screen.",
  },
  markNotificationOpened: {
    method: "POST", path: "/me/notifications/:notificationId/opened", access: "user", limit: "write",
    params: z.strictObject({ notificationId: Uuid }), response: Ok, status: 200,
    summary: "You tapped a notification. Only your own.",
  },
  notifyDryRun: {
    method: "GET", path: "/staff/notify/dry-run", access: "staff", staffRoles: ["ops", "founder"], limit: "staff",
    query: DryRunQuery, response: DryRunReport, status: 200,
    summary: "What one person would get over a week. Nothing is sent and nothing changes. Logged with the reason.",
  },
} as const satisfies Record<string, RouteDef>;

/** The settings screens' groups, in the order the phone and the web show them. */
export const NOTIFY_GROUPS = ["plans", "reminders", "bookings", "money", "safety", "ideas"] as const;
export type NotifyGroup = (typeof NOTIFY_GROUPS)[number];

/** Our own quiet hours, on top of the person's: 23:00 to 09:00 (minutes after local midnight). */
export const OUR_QUIET_HOURS = { from: 23 * 60, to: 9 * 60 } as const;

/**
 * What the notification settings say about each group: its title and its limit, in plain words.
 * One copy for the app and the web (pb7). The rules are services/notify's policy (policy.ts):
 * decision #11 (alerts and ideas 1 a day and 5 a week; other messages up to 3 a day unless the
 * plan is tonight) and decision #13 (a venue's reply that needs your answer waits for quiet hours
 * and counts toward the daily limit). Change the words here when the policy changes.
 */
export const NOTIFY_GROUP_WORDS: Record<NotifyGroup, { title: string; limit: string }> = {
  plans: { title: "Plans", limit: "Up to 3 a day. On the day of your plan, updates come as they happen." },
  reminders: { title: "Reminders", limit: "Counted with plan updates: up to 3 a day, unless the plan is tonight." },
  bookings: { title: "Bookings", limit: "A venue reply that needs your answer waits for quiet hours to end and counts toward the 3 a day. A table that falls through tells you at once." },
  money: { title: "Money", limit: "Square up reminders: at most 2 for each plan." },
  safety: { title: "Getting home", limit: "Getting-home checks for a plan you're in always come through." },
  ideas: { title: "Ideas and alerts", limit: "At most 1 a day and 5 a week. Never in quiet hours." },
};

/** Messages nobody can switch off on their own (they still stop when every notification is off). */
export const NOTIFY_ALWAYS: ReadonlyArray<{ label: string; why: string }> = [
  { label: "Sign-in codes", why: "By text message, only when you ask for one." },
  { label: "A venue's reply that needs your answer", why: "Declined, or another time offered. It still waits for quiet hours." },
  { label: "A table that falls through", why: "Straight away, even in quiet hours, so you can find another." },
  { label: "Home safe check", why: "After a night out, if you asked us to check." },
];

/** "11pm", "9:30am": a minute of the day as the brand writes times. */
export function minuteLabel(m: number): string {
  const h = Math.floor(m / 60) % 24;
  const min = m % 60;
  return `${h % 12 === 0 ? 12 : h % 12}${min ? `:${String(min).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/** The quiet hours that apply, in words: ours alone, or the person's added to ours. */
export function quietWords(own: { from: number; to: number } | null): string {
  if (!own) return `Quiet from ${minuteLabel(OUR_QUIET_HOURS.from)} to ${minuteLabel(OUR_QUIET_HOURS.to)}.`;
  return `Quiet from ${minuteLabel(own.from)} to ${minuteLabel(own.to)}, plus our own ${minuteLabel(OUR_QUIET_HOURS.from)} to ${minuteLabel(OUR_QUIET_HOURS.to)}.`;
}
