/**
 * Moderation (feature G13; docs/product/06, Moderation). What a report is about, how fast a
 * person must look, what may be done, and what the author is told.
 */

/** Why someone reports a Take, a comment, a venue reply or an account. */
export const REPORT_REASONS = [
  "hate",
  "threat",
  "sexual",
  "illegal",
  "personal_data",
  "doxxing",
  "fake",
  "incentivised",
  "spam",
  "off_topic",
  "venue_dispute",
  "safety",
  "legal",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Reports the system files itself (reporter is empty). */
export const SYSTEM_REASONS = ["auto_phone_number", "auto_abusive_text", "pattern", "safety_report", "email_address"] as const;
export type SystemReason = (typeof SYSTEM_REASONS)[number];

/** System reasons that hide the item at once until a person checks it (or the author fixes it). */
export const AUTO_HOLD_REASONS = ["auto_phone_number", "auto_abusive_text"] as const;
export type AutoHoldReason = (typeof AUTO_HOLD_REASONS)[number];

export type ModerationCategory = "harm" | "fraud" | "spam" | "dispute" | "safety" | "legal" | "other";

export const CATEGORY_OF: Record<ReportReason | SystemReason, ModerationCategory> = {
  hate: "harm",
  threat: "harm",
  sexual: "harm",
  illegal: "harm",
  personal_data: "harm",
  doxxing: "harm",
  auto_phone_number: "harm",
  auto_abusive_text: "harm",
  email_address: "harm",
  fake: "fraud",
  incentivised: "fraud",
  pattern: "fraud",
  spam: "spam",
  off_topic: "spam",
  venue_dispute: "dispute",
  safety: "safety",
  safety_report: "safety",
  legal: "legal",
  other: "other",
};

/**
 * Hours until a person must decide, by category (docs/product/06 table):
 * harm: hidden within 1 hour of a flag, reviewed within 24; fraud 72; spam 48; venue disputes 7
 * days; legal notices go to the founder the same day; safety reports are "checked quickly".
 * "Other" is not in the doc: 48 hours, like spam.
 */
export const DUE_HOURS: Record<ModerationCategory, number> = {
  harm: 24,
  fraud: 72,
  spam: 48,
  dispute: 168,
  safety: 24,
  legal: 24,
  other: 48,
};

/** Harm reports need a first look (hide or not) within an hour. */
export const FIRST_LOOK_HOURS: Partial<Record<ModerationCategory, number>> = { harm: 1, legal: 4 };

/** Legal notices are for the founder (with the legal adviser), not a moderator. */
export const FOUNDER_ONLY: readonly ModerationCategory[] = ["legal"];

export type ModerationTarget = "takes" | "take_comments" | "venue_replies" | "users";

export type ModerationAction = "dismiss" | "hide" | "remove" | "restore" | "warn" | "suspend";

export const ACTIONS_FOR: Record<ModerationTarget, readonly ModerationAction[]> = {
  takes: ["dismiss", "hide", "remove", "restore"],
  take_comments: ["dismiss", "hide", "remove", "restore"],
  venue_replies: ["dismiss", "remove"],
  users: ["dismiss", "warn", "suspend", "restore"],
};

/** Actions that tell the author and offer one appeal ("every removal tells the author why"). */
export const NOTICE_ACTIONS: readonly ModerationAction[] = ["hide", "remove", "warn", "suspend"];

// The notice wording lives in one place: the database function private.b30_notice_text (migration
// b30_01), so a decision made in the admin console reads the same as one made through the API.

export function dueBy(category: ModerationCategory, from: Date): Date {
  return new Date(from.getTime() + DUE_HOURS[category] * 3_600_000);
}
