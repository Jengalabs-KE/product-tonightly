/**
 * A mock provider for local use and tests. It behaves like the Daraja
 * sandbox at the level of the provider interface: prompts are accepted or
 * refused, results arrive by callback or status query, refunds by result.
 * No network, no money.
 */

import type {
  CallbackRequest,
  FailureReason,
  ParsedCallback,
  ParsedRefundResult,
  PaymentProvider,
  PromptRequest,
  PromptResponse,
  ProviderOutcome,
  RefundOutcome,
  RefundRequest,
  RefundResponse,
} from "./provider.js";
import { safeEqual } from "./hash.js";

export interface MockCallbackBody {
  mock: "payment";
  merchantRequestId: string;
  checkoutRequestId: string;
  outcome: Exclude<ProviderOutcome, { status: "pending" }>;
}

export interface MockRefundBody {
  mock: "refund";
  providerRefundRef: string;
  outcome: Exclude<RefundOutcome, { status: "pending" }>;
}

export class MockProvider implements PaymentProvider {
  readonly name = "mock" as const;
  readonly prompts: PromptRequest[] = [];
  readonly refunds: RefundRequest[] = [];
  /** What the next `startPrompt` returns. */
  nextPrompt: "accept" | { refuse: FailureReason; code: string } = "accept";
  /** What `refund` returns. */
  nextRefund: "accept" | { refuse: "partial_not_supported" | "provider_error"; code: string } = "accept";
  private readonly statuses = new Map<string, ProviderOutcome>();
  private readonly refundStatuses = new Map<string, RefundOutcome>();
  private counter = 0;

  constructor(
    private readonly secretPath = "/callbacks/mock/secret",
    private readonly allowedIps: readonly string[] = ["127.0.0.1"],
  ) {}

  async startPrompt(req: PromptRequest): Promise<PromptResponse> {
    this.prompts.push(structuredClone(req));
    if (this.nextPrompt !== "accept") return { accepted: false, code: this.nextPrompt.code, reason: this.nextPrompt.refuse };
    this.counter++;
    const checkoutRequestId = `ws_CO_mock_${this.counter}`;
    this.statuses.set(checkoutRequestId, { status: "pending" });
    return { accepted: true, merchantRequestId: `mr_mock_${this.counter}`, checkoutRequestId };
  }

  /** Sets what a status query returns for a checkout. */
  setStatus(checkoutRequestId: string, outcome: ProviderOutcome): void {
    this.statuses.set(checkoutRequestId, outcome);
  }

  /** Builds the callback the mock "M-Pesa" would send, and records the status to match. */
  callbackFor(checkoutRequestId: string, outcome: Exclude<ProviderOutcome, { status: "pending" }>, merchantRequestId?: string): CallbackRequest {
    this.statuses.set(checkoutRequestId, outcome);
    const n = checkoutRequestId.replace("ws_CO_mock_", "");
    const body: MockCallbackBody = { mock: "payment", merchantRequestId: merchantRequestId ?? `mr_mock_${n}`, checkoutRequestId, outcome };
    return { path: this.secretPath, sourceIp: this.allowedIps[0] ?? "127.0.0.1", body };
  }

  async queryStatus(checkoutRequestId: string): Promise<ProviderOutcome> {
    const s = this.statuses.get(checkoutRequestId);
    if (!s) throw new Error("unknown checkout request");
    // A status query never returns the receipt code (as with Daraja).
    if (s.status === "succeeded") return { status: "succeeded", resultCode: s.resultCode };
    return s;
  }

  verifyCallback(req: CallbackRequest): boolean {
    return safeEqual(req.path, this.secretPath) && this.allowedIps.includes(req.sourceIp);
  }

  parseCallback(body: unknown): ParsedCallback {
    const b = body as MockCallbackBody;
    if (!b || b.mock !== "payment" || typeof b.checkoutRequestId !== "string") throw new Error("not a mock payment callback");
    return { merchantRequestId: b.merchantRequestId, checkoutRequestId: b.checkoutRequestId, outcome: b.outcome };
  }

  async refund(req: RefundRequest): Promise<RefundResponse> {
    this.refunds.push(structuredClone(req));
    if (this.nextRefund !== "accept") return { accepted: false, code: this.nextRefund.code, reason: this.nextRefund.refuse };
    const ref = `rf_mock_${this.refunds.length}`;
    this.refundStatuses.set(ref, { status: "pending" });
    return { accepted: true, providerRefundRef: ref };
  }

  refundResultFor(providerRefundRef: string, outcome: Exclude<RefundOutcome, { status: "pending" }>): CallbackRequest {
    this.refundStatuses.set(providerRefundRef, outcome);
    const body: MockRefundBody = { mock: "refund", providerRefundRef, outcome };
    return { path: this.secretPath, sourceIp: this.allowedIps[0] ?? "127.0.0.1", body };
  }

  setRefundStatus(providerRefundRef: string, outcome: RefundOutcome): void {
    this.refundStatuses.set(providerRefundRef, outcome);
  }

  parseRefundResult(body: unknown): ParsedRefundResult {
    const b = body as MockRefundBody;
    if (!b || b.mock !== "refund") throw new Error("not a mock refund result");
    return { providerRefundRef: b.providerRefundRef, outcome: b.outcome };
  }

  async queryRefund(providerRefundRef: string): Promise<RefundOutcome> {
    return this.refundStatuses.get(providerRefundRef) ?? { status: "pending" };
  }
}
