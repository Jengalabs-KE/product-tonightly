/**
 * The Activity list (docs/product/11 screen 43; prototype v3 `activity`, pb7), shared by the phone app and the
 * web so they cannot drift: which items ask the person to do something ("Needs you"), and the icon tile per kind.
 * Notification types are services/notify's catalogue; a type nobody knows falls back to the bell.
 */

export type ActivityTile = {
  icon: "warning-circle" | "star" | "users-three" | "hourglass-medium" | "timer" | "thumbs-up" | "check-circle" | "hands-clapping" | "moon-stars" | "bell";
  color: "error" | "accent" | "primary-fill" | "warning" | "switch-on" | "text-muted";
};

/** Types that ask the person to do something: answer, vote, say if they are still coming, pay, leave a Take. */
const ASKS = /^(plan_invite|plan_join_request|plan_seat_offer|plan_nudge|plan_lock_prompt|plan_rsvp_prompt|plan_walkin_offer|plan_keep_or_cancel|plan_limit_check|plan_helper_request|plan_repick_ask|plan_resize_offer|plan_self_check|plan_pitch|booking_counter_offer|squareup_request|squareup_reminder|night_home_safe_ask|review_nudge)$|vote/;

/** Unread items that ask for an answer. Once opened, an item moves to Earlier. */
export function needsYou(it: { type: string; opened: boolean }): boolean {
  return !it.opened && ASKS.test(it.type);
}

/** Needs you first, then Earlier; each keeps the feed's own order (newest first). */
export function splitActivity<T extends { type: string; opened: boolean }>(items: T[]): { needs: T[]; earlier: T[] } {
  const needs: T[] = [];
  const earlier: T[] = [];
  for (const it of items) (needsYou(it) ? needs : earlier).push(it);
  return { needs, earlier };
}

const TILES: Array<[RegExp, ActivityTile]> = [
  [/^moderation/, { icon: "warning-circle", color: "error" }],
  [/^review|take_prompt|did_you_go/, { icon: "star", color: "accent" }],
  [/invite|join|seat_offer|helper/, { icon: "users-three", color: "primary-fill" }],
  [/rsvp|still_coming|checkin|running_late/, { icon: "hourglass-medium", color: "warning" }],
  [/nudge|vote|pitch|lock_prompt|repick|keep_or_cancel|limit|resize|self_check|walkin/, { icon: "timer", color: "warning" }],
  [/^take_|reaction/, { icon: "thumbs-up", color: "accent" }],
  [/locked|confirmed|approved|restored/, { icon: "check-circle", color: "switch-on" }],
  [/squareup|money|payment/, { icon: "hands-clapping", color: "switch-on" }],
  [/home_safe/, { icon: "moon-stars", color: "text-muted" }],
];

export function tileFor(type: string): ActivityTile {
  for (const [re, t] of TILES) if (re.test(type)) return t;
  return { icon: "bell", color: "text-muted" };
}
