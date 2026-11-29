/**
 * Daraja sandbox adapter: STK Push, callback, status query and reversal.
 *
 * Sandbox only. The constructor refuses any base URL that is not Safaricom's
 * sandbox host: live Daraja waits for the founder, a licensed partner and the
 * lawyer (`plan/03`, section 9.5).
 *
 * The HTTP client is passed in. Tests pass one that answers from the recorded
 * fixtures in `fixtures/daraja/`; nothing here opens a socket by itself.
 */

import { safeEqual } from "../hash.js";
import type {
  CallbackRequest,
  ParsedCallback,
  ParsedRefundResult,
  PaymentProvider,
  PromptRequest,
  PromptResponse,
  ProviderOutcome,
  RefundOutcome,
  RefundRequest,
  RefundResponse,
} from "../provider.js";
import { STILL_PROCESSING, isKnownResultCode, mapResultCode } from "./result-codes.js";

export const SANDBOX_BASE_URL = "https://sandbox.safaricom.co.ke";
const SANDBOX_HOST = "sandbox.safaricom.co.ke";

export interface HttpRequest {
  method: "GET" | "POST";
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

export interface HttpResponse {
  status: number;
  body: unknown;
}

export type HttpClient = (req: HttpRequest) => Promise<HttpResponse>;

export interface DarajaConfig {
  baseUrl?: string;
  consumerKey: string;
  consumerSecret: string;
  /** BusinessShortCode: the paybill, or the store number for a till. */
  shortcode: string;
  passkey: string;
  transactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline";
  /** Tills and paybills this set of credentials may collect for (PartyB). Defaults to the shortcode. */
  allowedPayees?: readonly string[];
  /** Public HTTPS base for our callback routes. */
  callbackBaseUrl: string;
  /** Secret path segment, at least 32 characters (rule D8). From the secret store. */
  callbackSecret: string;
  /** Source addresses Safaricom sends callbacks from. Must be set; there is no default. */
  allowedCallbackIps: readonly string[];
  /** For reversals. */
  initiatorName: string;
  securityCredential: string;
}

export class DarajaConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DarajaConfigError";
  }
}

/** YYYYMMDDHHmmss in Nairobi time (UTC+3), as Daraja expects. */
export function darajaTimestamp(at: Date): string {
  const eat = new Date(at.getTime() + 3 * 60 * 60 * 1000).toISOString();
  return eat.slice(0, 19).replace(/[-T:]/g, "");
}

export function darajaPassword(shortcode: string, passkey: string, timestamp: string): string {
  return Buffer.from(`${shortcode}${passkey}${timestamp}`, "utf8").toString("base64");
}

interface StkCallbackItem {
  Name: string;
  Value?: string | number;
}

export class DarajaSandboxAdapter implements PaymentProvider {
  readonly name = "daraja_sandbox" as const;
  private readonly baseUrl: string;
  private token: { value: string; expiresAt: number } | undefined;

  constructor(
    private readonly config: DarajaConfig,
    private readonly http: HttpClient,
    private readonly clock: () => Date = () => new Date(),
  ) {
    const base = config.baseUrl ?? SANDBOX_BASE_URL;
    let host: string;
    try {
      const u = new URL(base);
      if (u.protocol !== "https:") throw new Error();
      host = u.host;
    } catch {
      throw new DarajaConfigError("baseUrl must be an https URL");
    }
    if (host !== SANDBOX_HOST) {
      throw new DarajaConfigError("this build is sandbox only; live Daraja waits for the founder's go-live (plan/03, 9.5)");
    }
    this.baseUrl = base.replace(/\/$/, "");
    if (config.callbackSecret.length < 32) throw new DarajaConfigError("callbackSecret must be at least 32 characters");
    if (config.allowedCallbackIps.length === 0) throw new DarajaConfigError("allowedCallbackIps must list Safaricom's callback addresses");
    if (!config.callbackBaseUrl.startsWith("https://")) throw new DarajaConfigError("callbackBaseUrl must be https");
  }

  /** Paths our edge routes to this adapter. Each holds the secret segment. */
  get paths(): { stk: string; reversalResult: string; reversalTimeout: string } {
    const s = this.config.callbackSecret;
    return {
      stk: `/payments/daraja/stk/${s}`,
      reversalResult: `/payments/daraja/reversal/${s}`,
      reversalTimeout: `/payments/daraja/reversal-timeout/${s}`,
    };
  }

  private async accessToken(): Promise<string> {
    const now = this.clock().getTime();
    if (this.token && this.token.expiresAt > now) return this.token.value;
    const basic = Buffer.from(`${this.config.consumerKey}:${this.config.consumerSecret}`, "utf8").toString("base64");
    const res = await this.http({
      method: "GET",
      url: `${this.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      headers: { Authorization: `Basic ${basic}` },
    });
    const body = res.body as { access_token?: string; expires_in?: string | number };
    if (res.status !== 200 || !body?.access_token) throw new Error(`Daraja token request failed (${res.status})`);
    const seconds = Number(body.expires_in ?? 3599);
    // Refresh a minute early.
    this.token = { value: body.access_token, expiresAt: now + Math.max(0, seconds - 60) * 1000 };
    return body.access_token;
  }

  private async post(path: string, body: unknown, token?: string): Promise<HttpResponse> {
    token ??= await this.accessToken();
    return this.http({
      method: "POST",
      url: `${this.baseUrl}${path}`,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body,
    });
  }

  private allowedPayees(): readonly string[] {
    return this.config.allowedPayees ?? [this.config.shortcode];
  }

  async startPrompt(req: PromptRequest): Promise<PromptResponse> {
    if (!Number.isSafeInteger(req.amount) || req.amount <= 0) return { accepted: false, code: "local.amount", reason: "provider_error" };
    if (!/^254(7|1)\d{8}$/.test(req.payerMsisdn)) return { accepted: false, code: "local.phone", reason: "provider_error" };
    if (!this.allowedPayees().includes(req.payee.reference)) {
      // These credentials may only collect for their own till (rule D1).
      return { accepted: false, code: "local.payee", reason: "provider_error" };
    }
    if (req.accountReference.length > 12) return { accepted: false, code: "local.reference", reason: "provider_error" };
    // Get the token first, apart from the push. If this fails, no prompt can
    // have gone out, so it is a clean refusal and the payer may try again.
    let token: string;
    try {
      token = await this.accessToken();
    } catch {
      return { accepted: false, code: "local.token", reason: "provider_error" };
    }
    const timestamp = darajaTimestamp(this.clock());
    const res = await this.post("/mpesa/stkpush/v1/processrequest", {
      BusinessShortCode: this.config.shortcode,
      Password: darajaPassword(this.config.shortcode, this.config.passkey, timestamp),
      Timestamp: timestamp,
      TransactionType: this.config.transactionType,
      Amount: req.amount,
      PartyA: req.payerMsisdn,
      PartyB: req.payee.reference,
      PhoneNumber: req.payerMsisdn,
      CallBackURL: `${this.config.callbackBaseUrl.replace(/\/$/, "")}${this.paths.stk}`,
      AccountReference: req.accountReference,
      TransactionDesc: req.description.slice(0, 13),
    }, token);
    const body = res.body as {
      ResponseCode?: string;
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      errorCode?: string;
    };
    if (res.status === 200 && body?.ResponseCode === "0" && body.MerchantRequestID && body.CheckoutRequestID) {
      return { accepted: true, merchantRequestId: body.MerchantRequestID, checkoutRequestId: body.CheckoutRequestID };
    }
    // Only a 4xx is a refusal. On a server error, or a 200 we cannot read, the
    // prompt may still have gone out: throw, so the service holds the payment
    // as `unknown` and nobody is told to try again.
    if (res.status < 400 || res.status >= 500) throw new Error(`Daraja STK push gave no clear answer (${res.status})`);
    return { accepted: false, code: body?.errorCode ?? body?.ResponseCode ?? `http.${res.status}`, reason: "provider_error" };
  }

  async queryStatus(checkoutRequestId: string): Promise<ProviderOutcome> {
    const timestamp = darajaTimestamp(this.clock());
    const res = await this.post("/mpesa/stkpushquery/v1/query", {
      BusinessShortCode: this.config.shortcode,
      Password: darajaPassword(this.config.shortcode, this.config.passkey, timestamp),
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    });
    const body = res.body as { ResultCode?: string | number; CheckoutRequestID?: string; errorCode?: string };
    if (body?.errorCode === STILL_PROCESSING) return { status: "pending" };
    if (res.status === 200 && body?.ResultCode !== undefined) {
      if (body.CheckoutRequestID && body.CheckoutRequestID !== checkoutRequestId) {
        throw new Error("status query answered for a different checkout request");
      }
      // A code this build does not know is not proof of failure (some mean
      // "still processing"). Keep waiting; D6 ends at `unknown` and ops.
      if (!isKnownResultCode(body.ResultCode)) return { status: "pending" };
      const mapped = mapResultCode(body.ResultCode);
      const code = String(body.ResultCode);
      // A query does not return the receipt code or the amount.
      return mapped.status === "succeeded" ? { status: "succeeded", resultCode: code } : { status: "failed", resultCode: code, reason: mapped.reason };
    }
    throw new Error(`Daraja status query failed (${res.status} ${body?.errorCode ?? ""})`);
  }

  verifyCallback(req: CallbackRequest): boolean {
    const p = this.paths;
    const pathOk = safeEqual(req.path, p.stk) || safeEqual(req.path, p.reversalResult) || safeEqual(req.path, p.reversalTimeout);
    return pathOk && this.config.allowedCallbackIps.includes(req.sourceIp);
  }

  parseCallback(body: unknown): ParsedCallback {
    const cb = (body as { Body?: { stkCallback?: Record<string, unknown> } })?.Body?.stkCallback;
    if (!cb || typeof cb.CheckoutRequestID !== "string" || typeof cb.MerchantRequestID !== "string" || cb.ResultCode === undefined) {
      throw new Error("not an STK callback");
    }
    const code = String(cb.ResultCode);
    const mapped = mapResultCode(code);
    if (mapped.status === "failed") {
      return { merchantRequestId: cb.MerchantRequestID, checkoutRequestId: cb.CheckoutRequestID, outcome: { status: "failed", resultCode: code, reason: mapped.reason } };
    }
    // Read only Amount and the receipt. PhoneNumber and Balance are dropped here (rule D9).
    const items = ((cb.CallbackMetadata as { Item?: StkCallbackItem[] })?.Item ?? []) as StkCallbackItem[];
    const amountItem = items.find((i) => i.Name === "Amount");
    const receiptItem = items.find((i) => i.Name === "MpesaReceiptNumber");
    const amount = amountItem?.Value === undefined ? undefined : Number(amountItem.Value);
    return {
      merchantRequestId: cb.MerchantRequestID,
      checkoutRequestId: cb.CheckoutRequestID,
      outcome: {
        status: "succeeded",
        resultCode: code,
        ...(amount !== undefined && Number.isFinite(amount) ? { amount } : {}),
        ...(receiptItem?.Value !== undefined ? { receiptCode: String(receiptItem.Value) } : {}),
      },
    };
  }

  /**
   * Daraja's Transaction Reversal returns the whole payment. A part refund
   * (50% band, smaller group) cannot go this way; the partner or the venue
   * pays it from their side (README, question 2).
   */
  async refund(req: RefundRequest): Promise<RefundResponse> {
    if (req.amount !== req.originalAmount) return { accepted: false, code: "local.partial", reason: "partial_not_supported" };
    if (!this.allowedPayees().includes(req.payee.reference)) return { accepted: false, code: "local.payee", reason: "provider_error" };
    const base = this.config.callbackBaseUrl.replace(/\/$/, "");
    const res = await this.post("/mpesa/reversal/v1/request", {
      Initiator: this.config.initiatorName,
      SecurityCredential: this.config.securityCredential,
      CommandID: "TransactionReversal",
      TransactionID: req.originalTransactionRef,
      Amount: req.amount,
      ReceiverParty: req.payee.reference,
      // Spelling as in the Daraja API. "11" per the public examples; confirm at build time.
      RecieverIdentifierType: "11",
      ResultURL: `${base}${this.paths.reversalResult}`,
      QueueTimeOutURL: `${base}${this.paths.reversalTimeout}`,
      Remarks: req.remarks.slice(0, 100),
      Occasion: req.refundId.slice(0, 100),
    });
    const body = res.body as { ResponseCode?: string; ConversationID?: string; errorCode?: string };
    if (res.status === 200 && body?.ResponseCode === "0" && body.ConversationID) {
      return { accepted: true, providerRefundRef: body.ConversationID };
    }
    return { accepted: false, code: body?.errorCode ?? body?.ResponseCode ?? `http.${res.status}`, reason: "provider_error" };
  }

  parseRefundResult(body: unknown): ParsedRefundResult {
    const r = (body as { Result?: Record<string, unknown> })?.Result;
    if (!r || typeof r.ConversationID !== "string" || r.ResultCode === undefined) throw new Error("not a reversal result");
    const code = String(r.ResultCode);
    return {
      providerRefundRef: r.ConversationID,
      outcome: code === "0" ? { status: "confirmed" } : { status: "failed", code },
    };
  }

  /** Reversal results arrive only by callback; reconciliation flags ones that never come. */
  async queryRefund(_providerRefundRef: string): Promise<RefundOutcome> {
    return { status: "pending" };
  }
}
