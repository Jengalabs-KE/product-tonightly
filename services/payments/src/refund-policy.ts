/**
 * The refund table (`plan/03`, section 9.4) as code.
 *
 * The venue chooses its rule for guest cancellations within bounds; when the
 * venue is at fault the refund is always 100% and the venue has no say. The
 * exact rule is turned into plain words, shown before the tap and stored on
 * the intent.
 */

import { formatKsh } from "./money.js";

const HOUR_MS = 60 * 60 * 1000;

export interface RefundBand {
  /** This band applies when the guest cancels at least this many hours before the booked time. */
  minHoursBefore: number;
  /** Whole percent refunded, 0–100. */
  percent: number;
}

export interface VenueRefundRule {
  /** Bands from the earliest cancellation to the latest. Cancelling later than every band gets nothing. */
  bands: readonly RefundBand[];
  /** Per-head deposit, if the deposit is per head. A flat deposit leaves this out. */
  perHeadShillings?: number;
}

/** The default bands: 100% at 24 hours or more, 50% from 4 to 24 hours, nothing under 4 hours. */
export const DEFAULT_BANDS: readonly RefundBand[] = Object.freeze([
  { minHoursBefore: 24, percent: 100 },
  { minHoursBefore: 4, percent: 50 },
]);

export const DEFAULT_RULE: VenueRefundRule = Object.freeze({ bands: DEFAULT_BANDS });

/** A venue that has not seated the group this long after the booked time is at fault. */
export const SEAT_GRACE_MINUTES = 30;

export const REFUND_RAISE_WITHIN_MS = 1 * HOUR_MS;
export const REFUND_DUE_WITHIN_MS = 24 * HOUR_MS;
export const REFUND_LIMIT_MS = 72 * HOUR_MS;

export class RefundRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefundRuleError";
  }
}

/** Percent refunded when the guest cancels `hoursBefore` hours before the booked time. */
export function bandPercent(bands: readonly RefundBand[], hoursBefore: number): number {
  for (const band of bands) {
    if (hoursBefore >= band.minHoursBefore) return band.percent;
  }
  return 0;
}

/**
 * Checks a venue's rule. Assumption (README): "within these bounds" means a
 * venue may be more generous than the default at every time, never stricter,
 * and a refund never shrinks when the guest cancels earlier.
 */
export function validateVenueRule(rule: VenueRefundRule): void {
  const bands = rule.bands;
  if (bands.length === 0) throw new RefundRuleError("a refund rule needs at least one band");
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i] as RefundBand;
    if (!Number.isFinite(b.minHoursBefore) || b.minHoursBefore < 0) {
      throw new RefundRuleError("band hours must be zero or more");
    }
    if (!Number.isInteger(b.percent) || b.percent < 0 || b.percent > 100) {
      throw new RefundRuleError("band percent must be a whole number from 0 to 100");
    }
    const prev = bands[i - 1];
    if (prev) {
      if (b.minHoursBefore >= prev.minHoursBefore) throw new RefundRuleError("bands must run from earliest to latest");
      if (b.percent > prev.percent) throw new RefundRuleError("cancelling earlier can never get a smaller refund");
    }
  }
  // Compare with the default at every point where either rule changes.
  const points = new Set<number>([0]);
  for (const b of [...bands, ...DEFAULT_BANDS]) points.add(b.minHoursBefore);
  for (const h of points) {
    if (bandPercent(bands, h) < bandPercent(DEFAULT_BANDS, h)) {
      throw new RefundRuleError(
        `at ${h} hours before, this rule refunds ${bandPercent(bands, h)}%, less than the ${bandPercent(DEFAULT_BANDS, h)}% minimum`,
      );
    }
  }
  if (rule.perHeadShillings !== undefined && (!Number.isSafeInteger(rule.perHeadShillings) || rule.perHeadShillings <= 0)) {
    throw new RefundRuleError("a per-head deposit must be a whole number of shillings above zero");
  }
}

function hoursText(h: number): string {
  return h === 1 ? "1 hour" : `${h} hours`;
}

function percentText(p: number): string {
  if (p === 100) return "a full refund";
  if (p === 50) return "half back";
  if (p === 0) return "no refund";
  return `${p}% back`;
}

/** The rule in plain words, as shown on the pay sheet (rule D2). */
export function refundRuleText(rule: VenueRefundRule, amount: number): string {
  validateVenueRule(rule);
  const parts: string[] = [];
  rule.bands.forEach((band, i) => {
    const upper = rule.bands[i - 1]?.minHoursBefore;
    const when =
      upper === undefined
        ? `${hoursText(band.minHoursBefore)} or more before`
        : `${hoursText(band.minHoursBefore)} to ${hoursText(upper)} before`;
    const cap = percentText(band.percent);
    parts.push(`Cancel ${when}: ${cap}.`);
  });
  const last = rule.bands.at(-1) as RefundBand;
  if (last.minHoursBefore > 0) {
    parts.push(`Cancel under ${hoursText(last.minHoursBefore)} before, or don't show: no refund.`);
  } else {
    parts.push("Don't show: no refund.");
  }
  parts.push(`If the venue cancels or can't seat you within ${SEAT_GRACE_MINUTES} minutes: all ${formatKsh(amount)} back.`);
  parts.push("Refunds go back to the same M-Pesa number.");
  return parts.join(" ");
}

/** Reasons a refund is raised. Extends the data model's list; see README. */
export type RefundReason =
  | "venue_declined"
  | "venue_cancelled"
  | "venue_could_not_seat"
  | "guest_cancelled_in_time"
  | "group_shrank"
  | "shortfall"
  | "event_cancelled"
  | "dispute";

export type RefundSituation =
  | { kind: "venue_declined" }
  | { kind: "venue_cancelled" }
  /** Minutes after the booked time the group was seated, or null if never. */
  | { kind: "venue_could_not_seat"; seatedAfterMinutes: number | null }
  | { kind: "guest_cancelled"; cancelledAt: Date }
  | { kind: "no_show" }
  | { kind: "group_shrank"; droppedPeople: number; at: Date }
  | { kind: "group_showed_up" }
  | { kind: "split_deposit_short" }
  | { kind: "event_cancelled_by_organiser" };

export type StartedBy = "automatic" | "organiser_tap" | "venue" | "nobody";

export interface RefundDecision {
  /** Whole shillings to send back. 0 means no refund. */
  amount: number;
  percent: number;
  reason: RefundReason | null;
  startedBy: StartedBy;
  whoMustAct: "partner" | "venue";
  /** The venue was at fault, so Tonightly's fee on the venue is refunded too. */
  venueFeeRefunded: boolean;
  /** Deposit that comes off the bill on the night instead of a refund. */
  billCreditShillings: number;
  explanation: string;
}

export interface DecisionInput {
  situation: RefundSituation;
  rule: VenueRefundRule;
  /** Amount paid, whole shillings. */
  amount: number;
  bookedTime: Date;
  /** Party size the deposit was taken for. */
  partySize: number;
  /** Who settles refunds for this payee. */
  settledBy: "partner" | "venue";
}

/** Rounds a percentage of the amount up to a whole shilling, in the payer's favour. */
export function percentOf(amount: number, percent: number): number {
  return Math.ceil((amount * percent) / 100);
}

/** Applies the refund table to one situation. Pure: it moves no money. */
export function decideRefund(input: DecisionInput): RefundDecision {
  const { situation, rule, amount, bookedTime, settledBy } = input;
  validateVenueRule(rule);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RefundRuleError(`the amount paid must be whole shillings (got ${amount})`);
  if (!Number.isFinite(bookedTime.getTime())) throw new RefundRuleError("the booked time is not a readable time");
  const hoursBefore = (at: Date): number => {
    if (!Number.isFinite(at.getTime())) throw new RefundRuleError("the time of the cancellation is not a readable time");
    return (bookedTime.getTime() - at.getTime()) / HOUR_MS;
  };
  const full = (reason: RefundReason, startedBy: StartedBy, venueFault: boolean, explanation: string): RefundDecision => ({
    amount,
    percent: 100,
    reason,
    startedBy,
    whoMustAct: settledBy,
    venueFeeRefunded: venueFault,
    billCreditShillings: 0,
    explanation,
  });
  const none = (startedBy: StartedBy, explanation: string, billCredit = 0): RefundDecision => ({
    amount: 0,
    percent: 0,
    reason: null,
    startedBy,
    whoMustAct: settledBy,
    venueFeeRefunded: false,
    billCreditShillings: billCredit,
    explanation,
  });

  switch (situation.kind) {
    case "venue_declined":
      return full("venue_declined", "automatic", true, "The venue declined. Everything comes back.");
    case "venue_cancelled":
      return full("venue_cancelled", "automatic", true, "The venue cancelled. Everything comes back.");
    case "venue_could_not_seat": {
      const late = situation.seatedAfterMinutes;
      if (late !== null && (!Number.isFinite(late) || late < 0)) {
        throw new RefundRuleError("minutes late must be zero or more, or null if the group was never seated");
      }
      if (late === null || late > SEAT_GRACE_MINUTES) {
        return full("venue_could_not_seat", "automatic", true, `The venue could not seat you within ${SEAT_GRACE_MINUTES} minutes. Everything comes back.`);
      }
      return none("nobody", `You were seated within ${SEAT_GRACE_MINUTES} minutes, so the deposit comes off the bill.`, amount);
    }
    case "guest_cancelled": {
      const hours = hoursBefore(situation.cancelledAt);
      const percent = bandPercent(rule.bands, hours);
      if (percent === 0) return none("nobody", "Cancelled too late for a refund under the venue's rule.");
      return {
        amount: percentOf(amount, percent),
        percent,
        reason: "guest_cancelled_in_time",
        startedBy: "organiser_tap",
        whoMustAct: settledBy,
        venueFeeRefunded: false,
        billCreditShillings: 0,
        explanation: `Cancelled ${Math.floor(hours)} hours before: ${percent}% back.`,
      };
    }
    case "no_show":
      return none("nobody", "No-show: no refund.");
    case "group_shrank": {
      if (!Number.isInteger(situation.droppedPeople) || situation.droppedPeople <= 0 || situation.droppedPeople >= input.partySize) {
        throw new RefundRuleError("people who dropped must be at least 1 and fewer than the party");
      }
      if (rule.perHeadShillings === undefined) {
        return none("nobody", "This is a flat deposit, so a smaller group does not change it.");
      }
      const hours = hoursBefore(situation.at);
      const percent = bandPercent(rule.bands, hours);
      const perHeadPart = Math.min(amount, rule.perHeadShillings * situation.droppedPeople);
      const refund = percentOf(perHeadPart, percent);
      if (refund === 0) return none("nobody", "Too late to get back the deposit for people who dropped.");
      return {
        amount: refund,
        percent,
        reason: "group_shrank",
        startedBy: "organiser_tap",
        whoMustAct: settledBy,
        venueFeeRefunded: false,
        billCreditShillings: 0,
        explanation: `${situation.droppedPeople} fewer: ${percent}% of their ${formatKsh(perHeadPart)} back.`,
      };
    }
    case "group_showed_up":
      return none("venue", "The deposit comes off the bill.", amount);
    case "split_deposit_short":
      return full("shortfall", "automatic", false, "The deposit fell short, so every share comes back and the table is released.");
    case "event_cancelled_by_organiser":
      return full("event_cancelled", "automatic", false, "The organiser cancelled the event. Everything comes back.");
    default: {
      const never: never = situation;
      throw new RefundRuleError(`unknown situation ${(never as { kind: string }).kind}`);
    }
  }
}
