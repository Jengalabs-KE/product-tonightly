import { createHash } from "node:crypto";
import type { FakeClock } from "./clock.js";
import { assertFakePhone, assertFakeTill } from "./guard.js";

/**
 * Fake M-Pesa, shaped like the Daraja STK Push flow: a prompt goes to the
 * payer's phone, then a callback arrives with a result code. Tests choose
 * what the payer does per phone number. Result codes follow Daraja's
 * public documentation for the common cases:
 *
 *   0     success
 *   1     insufficient funds
 *   1032  cancelled by the payer
 *   1037  no answer from the phone (timeout; no callback, only the status query)
 *   2001  wrong PIN
 *
 * Money only moves to venue tills from the fake range (never a Tonightly
 * account), matching `plan/03`, section 9.
 */

export type PayerOutcome = "success" | "insufficient" | "cancelled" | "timeout" | "wrong_pin" | "callback_lost";

const RESULT: Record<Exclude<PayerOutcome, "callback_lost">, { code: number; desc: string }> = {
  success: { code: 0, desc: "The service request is processed successfully." },
  insufficient: { code: 1, desc: "The balance is insufficient for the transaction." },
  cancelled: { code: 1032, desc: "Request cancelled by user." },
  timeout: { code: 1037, desc: "DS timeout user cannot be reached." },
  wrong_pin: { code: 2001, desc: "The initiator information is invalid." },
};

export interface StkPushInput {
  phone: string;
  /** Whole shillings, as Daraja takes them. */
  amountKes: number;
  till: string;
  accountRef: string;
  description: string;
  idempotencyKey: string;
}

export interface StkPushAccepted {
  merchantRequestId: string;
  checkoutRequestId: string;
  responseCode: "0";
  customerMessage: string;
}

export interface StkCallback {
  merchantRequestId: string;
  checkoutRequestId: string;
  resultCode: number;
  resultDesc: string;
  amountKes?: number;
  receipt?: string;
  phone?: string;
  at: string;
}

export class PaymentRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentRuleError";
  }
}

interface Prompt {
  input: StkPushInput;
  accepted: StkPushAccepted;
  outcome: PayerOutcome;
  result: StkCallback | null;
  refunded: boolean;
}

export class FakeMpesa {
  readonly prompts: Prompt[] = [];
  private outcomes = new Map<string, PayerOutcome>();
  private byKey = new Map<string, Prompt>();
  private listeners: ((c: StkCallback) => void)[] = [];
  private n = 0;

  constructor(
    private readonly clock: FakeClock,
    /** How long the payer takes to answer the prompt. */
    private readonly answerMs = 20_000,
  ) {}

  /** What this payer will do with the next prompts. Default: pays. */
  setOutcome(phone: string, outcome: PayerOutcome): void {
    this.outcomes.set(phone, outcome);
  }

  onCallback(fn: (c: StkCallback) => void): void {
    this.listeners.push(fn);
  }

  async stkPush(input: StkPushInput): Promise<StkPushAccepted> {
    assertFakePhone(input.phone);
    assertFakeTill(input.till);
    if (!Number.isInteger(input.amountKes) || input.amountKes < 1 || input.amountKes > 250_000) {
      throw new PaymentRuleError(`Amount must be a whole number of shillings from 1 to 250,000; got ${input.amountKes}.`);
    }
    const same = this.byKey.get(input.idempotencyKey);
    if (same) return same.accepted; // a retry with the same key never sends a second prompt
    if (this.prompts.some((p) => p.input.phone === input.phone && p.result === null)) {
      throw new PaymentRuleError("This phone already has an open prompt. Wait for it to finish.");
    }
    const k = ++this.n;
    const accepted: StkPushAccepted = {
      merchantRequestId: `FX-MR-${String(k).padStart(6, "0")}`,
      checkoutRequestId: `ws_CO_FAKE_${String(k).padStart(8, "0")}`,
      responseCode: "0",
      customerMessage: "Success. Request accepted for processing",
    };
    const outcome = this.outcomes.get(input.phone) ?? "success";
    const prompt: Prompt = { input, accepted, outcome, result: null, refunded: false };
    this.prompts.push(prompt);
    this.byKey.set(input.idempotencyKey, prompt);

    const finish = (o: Exclude<PayerOutcome, "callback_lost">, emit: boolean) => {
      const r = RESULT[o];
      prompt.result = {
        merchantRequestId: accepted.merchantRequestId,
        checkoutRequestId: accepted.checkoutRequestId,
        resultCode: r.code,
        resultDesc: r.desc,
        ...(o === "success" ? { amountKes: input.amountKes, receipt: receipt(accepted.checkoutRequestId), phone: input.phone } : {}),
        at: this.clock.iso(),
      };
      if (emit) for (const l of this.listeners) l(prompt.result);
    };
    if (outcome === "timeout") this.clock.after(60_000, () => finish("timeout", false));
    else if (outcome === "callback_lost") this.clock.after(this.answerMs, () => finish("success", false));
    else this.clock.after(this.answerMs, () => finish(outcome, true));
    return accepted;
  }

  /** The status query. Before the payer answers, Daraja reports the request as still processing. */
  async query(checkoutRequestId: string): Promise<{ resultCode: number | null; resultDesc: string }> {
    const p = this.prompts.find((x) => x.accepted.checkoutRequestId === checkoutRequestId);
    if (!p) throw new PaymentRuleError(`Unknown checkout request ${checkoutRequestId}.`);
    if (!p.result) return { resultCode: null, resultDesc: "The transaction is being processed" };
    return { resultCode: p.result.resultCode, resultDesc: p.result.resultDesc };
  }

  /** Refunds go back from the venue till through the partner. Only a paid prompt can be refunded, once. */
  async refund(checkoutRequestId: string): Promise<{ status: "refunded" }> {
    const p = this.prompts.find((x) => x.accepted.checkoutRequestId === checkoutRequestId);
    if (!p || p.result?.resultCode !== 0) throw new PaymentRuleError("Only a successful payment can be refunded.");
    if (p.refunded) throw new PaymentRuleError("Already refunded.");
    p.refunded = true;
    return { status: "refunded" };
  }

  /** Paid in total to one till, minus refunds. */
  paidTo(till: string): number {
    return this.prompts.filter((p) => p.input.till === till && p.result?.resultCode === 0 && !p.refunded).reduce((s, p) => s + p.input.amountKes, 0);
  }
}

function receipt(id: string): string {
  return "FXR" + createHash("sha256").update(id).digest("hex").slice(0, 7).toUpperCase();
}
