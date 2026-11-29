import type { FailureReason, ProviderName } from "./provider.js";
import type { RefundReason, VenueRefundRule } from "./refund-policy.js";

export type Purpose = "deposit" | "bill_share" | "chip_in" | "venue_subscription";

/** Purposes where the money belongs to a customer. Tonightly must never receive it (rule D1). */
export const CUSTOMER_MONEY: ReadonlySet<Purpose> = new Set<Purpose>(["deposit", "bill_share", "chip_in"]);

/**
 * Who receives the money. There is deliberately no "person" or "organiser"
 * payee: STK Push pays a business till, and paying a person back would mean
 * Tonightly holding the money.
 */
export type Payee =
  /** A venue or host signed up as a sub-merchant of a licensed partner, settled to them directly. */
  | { type: "partner_sub_merchant"; partner: string; merchantRef: string; ownerId: string; registeredName: string }
  /** A venue's own Daraja till or paybill, with credentials tied to that till. */
  | { type: "venue_own_till"; shortcode: string; ownerId: string; registeredName: string }
  /** Tonightly's own till. Only for venue subscriptions, our own income. */
  | { type: "tonightly_own_till"; shortcode: string; registeredName: string };

export type IntentState =
  | "created"
  | "prompt_sent"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "timed_out"
  | "unknown"
  | "refund_requested"
  | "refunded";

/** States where a callback or status result can still change the outcome. */
export const OPEN_STATES: ReadonlySet<IntentState> = new Set<IntentState>(["created", "prompt_sent", "unknown"]);

export interface BookingDetails {
  venueName: string;
  /** Booked start, as an instant. Shown as date and time in Nairobi. */
  bookedTime: Date;
  partySize: number;
}

/** The pay sheet: everything shown before the tap (rule D2). Its hash is what the user approves. */
export interface PaySheet {
  amountShillings: number;
  amountText: string;
  buttonLabel: string;
  payeeRegisteredName: string;
  /** The till, paybill or partner merchant number the money goes to. Shown, and part of what the tap approves. */
  payeeTill: string;
  purpose: Purpose;
  forText: string;
  venueName: string;
  date: string;
  time: string;
  partySize: number;
  refundRuleText: string;
  payerFeeShillings: number;
  feeText: string;
  phoneMasked: string;
}

export interface PaymentIntent {
  id: string;
  /** Short form of the intent ID: Daraja's AccountReference holds 12 characters. Unique. */
  accountReference: string;
  /** Our intent ID (rule D8). */
  idempotencyKey: string;
  purpose: Purpose;
  payerUserId: string;
  /** Opaque reference to the payer's phone in the encrypted phone store. Never the number. */
  payerPhoneRef: string;
  /** The plan organiser, for rule D4. */
  organiserUserId: string;
  /** What is being paid for, e.g. a booking. One open prompt per payer per target (rule D5). */
  targetKind: "booking" | "square_up" | "party" | "subscription";
  targetId: string;
  payee: Payee;
  amount: number;
  currency: "KES";
  provider: ProviderName;
  booking: BookingDetails;
  refundRule: VenueRefundRule;
  refundRuleText: string;
  /** Tonightly's fee, charged to the venue, never added to the payer's amount (rule D11). */
  venueFeeShillings: number;
  payerFeeShillings: number;
  state: IntentState;
  approvalId?: string;
  merchantRequestId?: string;
  checkoutRequestId?: string;
  resultCode?: string;
  failureReason?: FailureReason;
  /** Keyed hash of the M-Pesa receipt code (rule D9). */
  receiptHash?: string;
  refundedShillings: number;
  createdAt: Date;
  promptSentAt?: Date;
  finalAt?: Date;
  /**
   * Set when something needs a person: `start_error`, `amount_mismatch`,
   * `receipt_missing`, `paid_after_final`, `not_paid_after_final`.
   */
  opsFlag?: string;
}

export type PaymentEventKind =
  | "created"
  | "prompt_sent"
  | "prompt_refused"
  | "callback"
  | "duplicate_callback"
  | "rejected_callback"
  | "status_query"
  | "state_change"
  | "reconciliation"
  | "refund";

export interface PaymentEvent {
  intentId: string | null;
  kind: PaymentEventKind;
  rawResultCode?: string;
  /** Digest of the provider payload, never the payload itself. */
  payloadDigest?: string;
  detail?: string;
  at: Date;
}

export type RefundState = "requested" | "sent" | "confirmed" | "failed";

export interface Refund {
  id: string;
  intentId: string;
  amount: number;
  reason: RefundReason;
  state: RefundState;
  whoMustAct: "partner" | "venue";
  venueFeeRefunded: boolean;
  requestedAt: Date;
  /** 24 hours after it was raised. */
  dueBy: Date;
  /** 72 hours after it was raised: the hard limit. */
  limitBy: Date;
  providerRefundRef?: string;
  sentAt?: Date;
  confirmedAt?: Date;
  failedAt?: Date;
  failureCode?: string;
  attempts: number;
  /**
   * Set just before the provider is called and cleared when it answers. While
   * set, nobody else may send this refund. If the call dies, it stays set
   * until staff release it, so a refund is never sent twice.
   */
  sendingSince?: Date;
  /** The caller's key for this request, so a repeat makes no second refund. */
  requestKey?: string;
  /** The band that applied, as a whole percent. */
  percent: number;
  /** For a smaller-group refund: how many people it covers. */
  droppedPeople?: number;
}

export interface PayerPause {
  userId: string;
  since: Date;
  reason: "three_failures_in_a_day";
  liftedAt?: Date;
}

/** Messages the service hands to notifications, ops and the booking flow. IDs only. */
export type OutboxMessage =
  | { type: "receipt_ready"; intentId: string }
  | { type: "venue_told_paid"; intentId: string }
  | { type: "payment_failed"; intentId: string; reason: FailureReason; text: string; tryAgain: true }
  | { type: "payment_unknown"; intentId: string; text: string }
  | { type: "ops_alert"; intentId?: string; refundId?: string; issue: string }
  | { type: "support_note"; userId: string; issue: string }
  | { type: "refund_update"; refundId: string; intentId: string; state: RefundState; text: string };
