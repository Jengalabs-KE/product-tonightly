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
export const SYSTEM_REASONS = ["auto_phone_number", "pattern", "safety_report", "email_address"] as const;
export type SystemReason = (typeof SYSTEM_REASONS)[number];

export type ModerationCategory = "harm" | "fraud" | "spam" | "dispute" | "safety" | "legal" | "other";

export const CATEGORY_OF: Record<ReportReason | SystemReason, ModerationCategory> = {
  hate: "harm",
  threat: "harm",
  sexual: "harm",
  illegal: "harm",
  personal_data: "harm",
  doxxing: "harm",
  auto_phone_number: "harm",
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

const WHAT: Record<ModerationTarget, string> = {
  takes: "Take",
  take_comments: "comment",
  venue_replies: "reply",
  users: "account",
};

const WHY: Record<ModerationCategory, string> = {
  harm: "it broke our rules on hate, threats, sexual or illegal content, or other people's personal details",
  fraud: "it looked fake or paid for. Venues may not reward reviews",
  spam: "it was spam or not about the place or event",
  dispute: "it did not follow our review rules",
  safety: "it needed a check by our team",
  legal: "of a legal notice we received",
  other: "it did not follow our community rules",
};

/** The plain-English notice the author gets. Never names the reporter. */
export function noticeText(target: ModerationTarget, action: ModerationAction, category: ModerationCategory, autoPhone = false): string {
  const thing = WHAT[target];
  if (autoPhone) {
    return `We hid your ${thing} because it seems to include a phone number. A person will check it within a day. Edit it to take the number out and it comes back at once.`;
  }
  switch (action) {
    case "hide":
      return `We hid your ${thing} while we check it, because ${WHY[category]}. You can appeal once.`;
    case "remove":
      return `We removed your ${thing} because ${WHY[category]}. You can appeal once.`;
    case "warn":
      return `This is a warning: your ${thing} was reported and ${WHY[category]}. Nothing was removed. You can appeal once.`;
    case "suspend":
      return `We suspended your account because ${WHY[category]}. You can appeal once.`;
    default:
      return `We looked at a report on your ${thing}.`;
  }
}

export function dueBy(category: ModerationCategory, from: Date): Date {
  return new Date(from.getTime() + DUE_HOURS[category] * 3_600_000);
}
