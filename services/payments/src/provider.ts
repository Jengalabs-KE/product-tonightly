/**
 * The payment-provider interface.
 *
 * A provider is the rail that asks a payer to approve a payment on their own
 * phone and pays the venue directly: the Daraja sandbox now, a licensed
 * partner at V1. Tonightly never receives customer money (rule D1), so the
 * interface has no "pay out to a person" call. The only money movement back
 * is a refund to the same number the money came from.
 *
 * Only `PaymentService.startPayment` may call `startPrompt`; a test checks
 * that no other code does.
 */

export type ProviderName = "daraja_sandbox" | "mock" | (string & { readonly __partner?: never });

/** Why a payment did not go through, in words a payer understands (rule D7). */
export type FailureReason =
  | "cancelled_by_user"
  | "wrong_pin"
  | "insufficient_funds"
  | "unreachable"
  | "timed_out"
  | "in_progress_elsewhere"
  | "provider_error";

export const FAILURE_TEXT: Record<FailureReason, string> = {
  cancelled_by_user: "You cancelled the M-Pesa prompt.",
  wrong_pin: "The M-Pesa PIN was not right.",
  insufficient_funds: "There was not enough money in M-Pesa.",
  unreachable: "We could not reach your phone.",
  timed_out: "The M-Pesa prompt timed out.",
  in_progress_elsewhere: "Another M-Pesa payment was already in progress on this phone.",
  provider_error: "M-Pesa could not take the payment just now.",
};

/** Where the money goes. Only a till that settles to the venue (or host) directly. */
export interface ProviderPayee {
  /** Shortcode, till or partner merchant reference that receives the money. */
  reference: string;
}

export interface PromptRequest {
  /** Our intent's short reference, also the idempotency key at the provider (rule D8). */
  accountReference: string;
  /** Whole shillings. */
  amount: number;
  /** Payer's phone in 2547XXXXXXXX form. Used for this call only; never stored by the service. */
  payerMsisdn: string;
  payee: ProviderPayee;
  /** Short text shown on the payer's prompt. */
  description: string;
}

export type PromptResponse =
  | { accepted: true; merchantRequestId: string; checkoutRequestId: string }
  | { accepted: false; code: string; reason: FailureReason };

export type ProviderOutcome =
  | { status: "pending" }
  | {
      status: "succeeded";
      resultCode: string;
      /** Whole shillings, as the provider reports. Absent from a status query. */
      amount?: number;
      /** The M-Pesa receipt code. Hashed straight away; never stored as text (rule D9). */
      receiptCode?: string;
    }
  | { status: "failed"; resultCode: string; reason: FailureReason };

export interface CallbackRequest {
  /** Path the callback arrived on (holds the secret segment). */
  path: string;
  /** Source address, as seen by our edge. */
  sourceIp: string;
  body: unknown;
}

export interface ParsedCallback {
  merchantRequestId: string;
  checkoutRequestId: string;
  outcome: Exclude<ProviderOutcome, { status: "pending" }>;
}

export interface RefundRequest {
  refundId: string;
  /** Whole shillings. */
  amount: number;
  /** Full amount of the original payment. */
  originalAmount: number;
  /** The provider's reference for the original payment (for Daraja, the M-Pesa transaction ID). */
  originalTransactionRef: string;
  payee: ProviderPayee;
  remarks: string;
}

export type RefundResponse =
  | { accepted: true; providerRefundRef: string }
  | { accepted: false; code: string; reason: "partial_not_supported" | "provider_error" };

export type RefundOutcome = { status: "pending" } | { status: "confirmed" } | { status: "failed"; code: string };

export interface ParsedRefundResult {
  providerRefundRef: string;
  outcome: Exclude<RefundOutcome, { status: "pending" }>;
}

export interface PaymentProvider {
  readonly name: ProviderName;
  /** Sends the PIN prompt to the payer's phone. Only the approval gate may call this. */
  startPrompt(req: PromptRequest): Promise<PromptResponse>;
  queryStatus(checkoutRequestId: string): Promise<ProviderOutcome>;
  /** True when the request came from the provider (source and secret path, rule D8). */
  verifyCallback(req: CallbackRequest): boolean;
  /** Reads a payment callback. Throws on a body it does not recognise. */
  parseCallback(body: unknown): ParsedCallback;
  /** Sends money back the same way to the same number. Never to anyone else. */
  refund(req: RefundRequest): Promise<RefundResponse>;
  parseRefundResult(body: unknown): ParsedRefundResult;
  queryRefund(providerRefundRef: string): Promise<RefundOutcome>;
}
