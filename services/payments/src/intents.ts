/**
 * Payment intents: one attempt to collect one amount from one payer
 * (`plan/03`, section 9.3, rules D1–D12).
 *
 * The single way to send a PIN prompt is `startPayment`, and it needs an
 * approval created by the payer's own tap. Nothing else in this package
 * calls `provider.startPrompt` (a test checks the source).
 */

import { randomUUID } from "node:crypto";
import type { Actor, ApprovalGate, ApprovalRefusal } from "./approvals.js";
import { detailsHash } from "./approvals.js";
import { AuditLog } from "./audit.js";
import { digest, receiptHash, sha256Hex } from "./hash.js";
import { assertPositiveShillings, formatKsh } from "./money.js";
import type { CallbackRequest, PaymentProvider, ProviderOutcome } from "./provider.js";
import { FAILURE_TEXT } from "./provider.js";
import { refundRuleText, validateVenueRule, type VenueRefundRule } from "./refund-policy.js";
import { DEFAULT_RULES, nairobiDateTime, nairobiDay, type PaymentRules } from "./rules.js";
import { MemoryPaymentStore, TransactionRefVault } from "./store.js";
import type { BookingDetails, PayerPause, PaySheet, Payee, PaymentIntent, Purpose } from "./types.js";
import { CUSTOMER_MONEY, OPEN_STATES } from "./types.js";

export class PaymentRuleError extends Error {
  constructor(
    readonly rule: string,
    message: string,
  ) {
    super(`${rule}: ${message}`);
    this.name = "PaymentRuleError";
  }
}

/** Looks up a payer's phone from the encrypted phone store. The service never keeps the number. */
export interface PhoneDirectory {
  msisdnFor(phoneRef: string): Promise<string>;
}

export interface AccountDirectory {
  createdAt(userId: string): Promise<Date>;
}

export interface PaymentServiceDeps {
  provider: PaymentProvider;
  approvals: ApprovalGate;
  store: MemoryPaymentStore;
  vault: TransactionRefVault;
  audit: AuditLog;
  phones: PhoneDirectory;
  accounts: AccountDirectory;
  /** Key for the receipt-code hash (rule D9). From the secret store, never from git. */
  receiptHashKey: string;
  clock: () => Date;
  rules?: Partial<PaymentRules>;
}

export interface PrepareInput {
  purpose: Purpose;
  payerUserId: string;
  payerPhoneRef: string;
  organiserUserId: string;
  targetKind: PaymentIntent["targetKind"];
  targetId: string;
  payee: Payee;
  amount: number;
  booking: BookingDetails;
  refundRule: VenueRefundRule;
  /** Any fee the partner charges the payer. Shown before the tap. Usually 0 for a till. */
  payerFeeShillings?: number;
}

export interface Prepared {
  intent: PaymentIntent;
  /** Show this exactly; the user's tap approves these details. */
  sheet: PaySheet;
}

export type StartResult =
  | { ok: true; intent: PaymentIntent; statusChecksAt: Date[] }
  | { ok: false; refusal: ApprovalRefusal | "provider_refused" | "rule"; message: string; intent?: PaymentIntent };

export type CallbackResponse = { httpStatus: number; body: { ResultCode: number; ResultDesc: string } };

const KENYAN_MSISDN = /^254(7|1)\d{8}$/;

export function maskMsisdn(msisdn: string): string {
  if (!KENYAN_MSISDN.test(msisdn)) throw new PaymentRuleError("D2", "the payer's phone is not a Kenyan mobile number");
  return `+254 ${msisdn.slice(3, 4)}•• ••• ${msisdn.slice(9)}`;
}

function purposeText(purpose: Purpose): string {
  switch (purpose) {
    case "deposit":
      return "Table deposit";
    case "bill_share":
      return "Your share of the bill";
    case "chip_in":
      return "Party chip-in";
    case "venue_subscription":
      return "Tonightly subscription";
  }
}

/** The short reference M-Pesa shows and returns. Derived from the intent ID; unique in the store. */
export function accountReferenceFor(intentId: string): string {
  return `TN${sha256Hex(intentId).slice(0, 10).toUpperCase()}`;
}

/**
 * The only rails this build will run on. Adding a live partner here is a
 * go-live decision (`plan/03`, section 9.5), not a config change.
 */
export const SANDBOX_PROVIDERS: ReadonlySet<string> = new Set(["mock", "daraja_sandbox"]);

export class PaymentService {
  private readonly provider: PaymentProvider;
  private readonly approvals: ApprovalGate;
  readonly store: MemoryPaymentStore;
  private readonly vault: TransactionRefVault;
  private readonly audit: AuditLog;
  private readonly phones: PhoneDirectory;
  private readonly accounts: AccountDirectory;
  private readonly receiptHashKey: string;
  private readonly clock: () => Date;
  readonly rules: PaymentRules;

  constructor(deps: PaymentServiceDeps) {
    if (!SANDBOX_PROVIDERS.has(deps.provider.name)) {
      throw new Error(`this build is sandbox only; provider "${deps.provider.name}" waits for the founder's go-live (plan/03, 9.5)`);
    }
    this.provider = deps.provider;
    this.approvals = deps.approvals;
    this.store = deps.store;
    this.vault = deps.vault;
    this.audit = deps.audit;
    this.phones = deps.phones;
    this.accounts = deps.accounts;
    if (!deps.receiptHashKey) throw new Error("receiptHashKey is required");
    this.receiptHashKey = deps.receiptHashKey;
    this.clock = deps.clock;
    this.rules = { ...DEFAULT_RULES, ...deps.rules };
  }

  // ---------------------------------------------------------------- D1, D2, D4, D10, D11

  /** Checks the rules and builds the pay sheet. Sends nothing. */
  async prepare(input: PrepareInput): Promise<Prepared> {
    const now = this.clock();
    this.checkPayee(input.purpose, input.payee);
    this.checkWhoPays(input);
    assertPositiveShillings(input.amount);
    await this.checkLimits(input.payerUserId, input.amount, now);
    validateVenueRule(input.refundRule);
    if (!Number.isInteger(input.booking.partySize) || input.booking.partySize <= 0) {
      throw new PaymentRuleError("D2", "party size must be a whole number above zero");
    }
    const payerFee = input.payerFeeShillings ?? 0;
    if (!Number.isSafeInteger(payerFee) || payerFee < 0) throw new PaymentRuleError("D11", "a payer fee must be whole shillings");

    const msisdn = await this.phones.msisdnFor(input.payerPhoneRef);
    let id = randomUUID();
    while (this.store.listIntents((i) => i.accountReference === accountReferenceFor(id)).length > 0) id = randomUUID();

    const intent: PaymentIntent = {
      id,
      accountReference: accountReferenceFor(id),
      idempotencyKey: id,
      purpose: input.purpose,
      payerUserId: input.payerUserId,
      payerPhoneRef: input.payerPhoneRef,
      organiserUserId: input.organiserUserId,
      targetKind: input.targetKind,
      targetId: input.targetId,
      payee: structuredClone(input.payee),
      amount: input.amount,
      currency: "KES",
      provider: this.provider.name,
      booking: structuredClone(input.booking),
      refundRule: structuredClone(input.refundRule),
      refundRuleText: refundRuleText(input.refundRule, input.amount),
      venueFeeShillings: this.venueFee(input.amount, input.purpose),
      payerFeeShillings: payerFee,
      state: "created",
      refundedShillings: 0,
      createdAt: now,
    };
    this.store.insertIntent(intent);
    this.store.addEvent({ intentId: id, kind: "created", at: now });
    return { intent, sheet: buildSheet(intent, msisdn) };
  }

  /** D1: customer money only ever goes to a venue's (or host's) own till. */
  private checkPayee(purpose: Purpose, payee: Payee): void {
    if (CUSTOMER_MONEY.has(purpose)) {
      if (payee.type === "tonightly_own_till") {
        throw new PaymentRuleError("D1", "customer money can never be paid to a Tonightly account");
      }
      if (payee.type === "venue_own_till" && this.rules.tonightlyShortcodes.includes(payee.shortcode)) {
        throw new PaymentRuleError("D1", "this till belongs to Tonightly; customer money cannot go there");
      }
      if (payee.type === "partner_sub_merchant" && this.rules.tonightlyShortcodes.includes(payee.merchantRef)) {
        throw new PaymentRuleError("D1", "this merchant reference belongs to Tonightly");
      }
    } else if (payee.type !== "tonightly_own_till") {
      throw new PaymentRuleError("D1", "a venue subscription is paid to Tonightly's own till only");
    }
    if (!payee.registeredName.trim()) throw new PaymentRuleError("D2", "the payee's registered name is needed");
    const ref = payee.type === "partner_sub_merchant" ? payee.merchantRef : payee.shortcode;
    if (!ref.trim()) throw new PaymentRuleError("D1", "the payee needs a till, paybill or merchant reference");
  }

  /** D4: at V1 the organiser pays the whole deposit. */
  private checkWhoPays(input: PrepareInput): void {
    if (input.purpose === "deposit" && !this.rules.splitDeposits && input.payerUserId !== input.organiserUserId) {
      throw new PaymentRuleError("D4", "at V1 the organiser pays the whole deposit");
    }
  }

  /** D10: amount caps and the pause after three failures. */
  private async checkLimits(userId: string, amount: number, now: Date): Promise<void> {
    if (this.store.getPause(userId)) {
      throw new PaymentRuleError("D10", "payments are paused for this account after three failed payments today; support has a note");
    }
    if (amount > this.rules.maxAmountShillings) {
      throw new PaymentRuleError("D10", `the most for one payment is ${formatKsh(this.rules.maxAmountShillings)}`);
    }
    const created = await this.accounts.createdAt(userId);
    const ageMs = now.getTime() - created.getTime();
    // A date we cannot read (or one in the future) never lifts the lower limit.
    const isNew = !Number.isFinite(ageMs) || ageMs < this.rules.newAccountDays * 24 * 60 * 60 * 1000;
    if (isNew && amount > this.rules.newAccountMaxShillings) {
      throw new PaymentRuleError(
        "D10",
        `accounts under ${this.rules.newAccountDays} days old can pay up to ${formatKsh(this.rules.newAccountMaxShillings)}`,
      );
    }
  }

  /** D11: the fee is the venue's, rounded half up to a whole shilling. Never on our own income. */
  private venueFee(amount: number, purpose: Purpose): number {
    if (purpose === "venue_subscription") return 0;
    const percent = this.rules.venueFeePercent;
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new PaymentRuleError("D11", "the venue fee must be from 0 to 100 percent");
    // Whole-number maths in hundredths of a percent; no floating point touches the amount.
    return Number((BigInt(amount) * BigInt(Math.round(percent * 100)) + 5000n) / 10000n);
  }

  // ---------------------------------------------------------------- D3, D5, D8: the gate

  /**
   * Sends the PIN prompt. The only code path that can.
   *
   * Needs the approval from the payer's own tap on this intent's pay sheet,
   * unused and under 10 minutes old, with the details unchanged.
   */
  async startPayment(req: { intentId: string; approvalId: string | undefined; actor: Actor }): Promise<StartResult> {
    const now = this.clock();
    const intent = this.store.getIntent(req.intentId);
    if (!intent) return { ok: false, refusal: "wrong_target", message: "no such payment" };

    const refuse = (refusal: ApprovalRefusal | "rule", message: string): StartResult => {
      this.store.addEvent({ intentId: intent.id, kind: "prompt_refused", detail: refusal, at: now });
      this.audit.append(
        {
          actor: actorLabel(req.actor),
          onBehalfOf: intent.payerUserId,
          action: "payment_start",
          target: intent.id,
          ...(req.approvalId ? { approvalId: req.approvalId } : {}),
          result: `refused:${refusal}`,
        },
        now,
      );
      return { ok: false, refusal, message, intent };
    };

    // D3: only the payer, acting for themselves. No agent, timer, staff member or system job.
    if (req.actor.kind !== "user" || req.actor.userId !== intent.payerUserId) {
      return refuse("wrong_user", "only the payer's own tap can start a payment");
    }
    if (intent.state !== "created") {
      return refuse("used", `this payment is already ${intent.state}; a new try needs a new tap`);
    }

    // Recompute what we are about to send, and hash it the way the sheet was hashed.
    const msisdn = await this.phones.msisdnFor(intent.payerPhoneRef);
    const sheet = buildSheet(intent, msisdn);

    // Rules that may have changed since the sheet was shown. Checked before the
    // approval is used, so a refusal here leaves the tap unspent.
    try {
      this.checkPayee(intent.purpose, intent.payee);
      await this.checkLimits(intent.payerUserId, intent.amount, now);
    } catch (e) {
      return refuse("rule", e instanceof Error ? e.message : String(e));
    }
    // From here to the provider call nothing waits, so two requests cannot
    // both get through. (With a database this block is one transaction: a
    // conditional update of the intent from `created`, plus the partial
    // unique index for D5.)
    const fresh = this.store.getIntent(intent.id);
    if (!fresh || fresh.state !== "created" || digest(fresh) !== digest(intent)) {
      return refuse("used", "this payment was started or changed while this request was open; a new try needs a new tap");
    }
    const d5 = this.checkOnePromptAtATime(intent, now);
    if (d5) return refuse("rule", d5);

    const consumed = this.approvals.consume({
      approvalId: req.approvalId,
      userId: intent.payerUserId,
      action: "payment_start",
      target: intent.id,
      detailsHash: detailsHash(sheet),
      now,
    });
    if (!consumed.ok) return refuse(consumed.refusal, `approval refused: ${consumed.refusal}`);

    // Claim the intent before the prompt goes out: it is `prompt_sent` from
    // this instant, so a second tap, a second pay sheet for the same target
    // (D5) or a crash can never lead to a second prompt.
    intent.approvalId = consumed.approval.id;
    intent.state = "prompt_sent";
    intent.promptSentAt = now;
    this.store.updateIntent(intent);
    const request = {
      accountReference: intent.accountReference,
      amount: intent.amount,
      payerMsisdn: msisdn,
      payee: { reference: payeeReference(intent.payee) },
      description: intent.purpose === "deposit" ? "Deposit" : "Tonightly",
    };
    let response;
    try {
      response = await this.provider.startPrompt(request);
    } catch {
      // We cannot tell whether the prompt reached the phone. Treat it as
      // unknown so nobody is asked to pay again, and hand it to ops.
      intent.state = "unknown";
      intent.opsFlag = "start_error";
      intent.promptSentAt = now;
      this.store.updateIntent(intent);
      this.audit.append(
        { actor: actorLabel(req.actor), onBehalfOf: intent.payerUserId, action: "payment_start", target: intent.id, approvalId: consumed.approval.id, result: "provider_error" },
        now,
      );
      this.store.addEvent({ intentId: intent.id, kind: "state_change", detail: "unknown (provider error on start)", at: now });
      this.store.pushOutbox({ type: "ops_alert", intentId: intent.id, issue: "provider error while sending the prompt; check the statement" });
      this.store.pushOutbox({ type: "payment_unknown", intentId: intent.id, text: UNKNOWN_TEXT });
      return { ok: false, refusal: "provider_refused", message: UNKNOWN_TEXT, intent };
    }
    this.audit.append(
      {
        actor: actorLabel(req.actor),
        onBehalfOf: intent.payerUserId,
        action: "payment_start",
        target: intent.id,
        approvalId: consumed.approval.id,
        requestDigest: digest({ ...request, payerMsisdn: sha256Hex(msisdn) }),
        responseDigest: digest(response),
        result: response.accepted ? "prompt_sent" : `provider_refused:${response.code}`,
      },
      now,
    );

    if (!response.accepted) {
      intent.state = "failed";
      intent.failureReason = response.reason;
      intent.resultCode = response.code;
      intent.finalAt = now;
      // No prompt reached the phone, so it does not count towards D5's three in 15 minutes.
      delete intent.promptSentAt;
      this.store.updateIntent(intent);
      this.store.addEvent({ intentId: intent.id, kind: "state_change", rawResultCode: response.code, detail: "failed", at: now });
      this.afterFailure(intent, now);
      return { ok: false, refusal: "provider_refused", message: FAILURE_TEXT[response.reason], intent };
    }

    intent.merchantRequestId = response.merchantRequestId;
    intent.checkoutRequestId = response.checkoutRequestId;
    this.store.updateIntent(intent);
    this.store.addEvent({ intentId: intent.id, kind: "prompt_sent", at: now });
    return { ok: true, intent, statusChecksAt: this.statusChecksFor(intent) };
  }

  /** D5: one open prompt per payer per target; at most 3 in 15 minutes. Returns a reason to refuse, or null. */
  private checkOnePromptAtATime(intent: PaymentIntent, now: Date): string | null {
    const same = this.store.listIntents(
      (i) => i.id !== intent.id && i.payerUserId === intent.payerUserId && i.targetId === intent.targetId && i.purpose === intent.purpose,
    );
    if (same.some((i) => i.state === "prompt_sent")) {
      return "D5: a prompt is already open on this phone for this payment";
    }
    if (same.some((i) => i.state === "unknown" || i.opsFlag === "paid_after_final")) {
      return "D6: we're checking with M-Pesa. Please don't pay again yet.";
    }
    if (same.some((i) => i.state === "succeeded" || i.state === "refund_requested")) {
      return "D8: this is already paid";
    }
    const windowStart = now.getTime() - this.rules.promptWindowMs;
    const recent = same.filter((i) => i.promptSentAt && i.promptSentAt.getTime() > windowStart).length;
    if (recent >= this.rules.maxPromptsPerWindow) {
      return `D5: at most ${this.rules.maxPromptsPerWindow} prompts in ${Math.round(this.rules.promptWindowMs / 60000)} minutes`;
    }
    return null;
  }

  // ---------------------------------------------------------------- D6, D7, D8, D9: results

  /** D6: when to query the status, from the time the prompt went out. */
  statusChecksFor(intent: PaymentIntent): Date[] {
    if (!intent.promptSentAt) return [];
    const t = intent.promptSentAt.getTime();
    return this.rules.statusCheckOffsetsMs.map((o) => new Date(t + o));
  }

  /** Handles the provider's callback. Always answers; never throws to the provider. */
  handleCallback(req: CallbackRequest): CallbackResponse {
    const now = this.clock();
    const payloadDigest = digest(req.body);
    if (!this.provider.verifyCallback(req)) {
      this.store.addEvent({ intentId: null, kind: "rejected_callback", payloadDigest, detail: "source or path check failed", at: now });
      return { httpStatus: 403, body: { ResultCode: 1, ResultDesc: "Rejected" } };
    }
    let parsed;
    try {
      parsed = this.provider.parseCallback(req.body);
    } catch {
      this.store.addEvent({ intentId: null, kind: "rejected_callback", payloadDigest, detail: "unreadable body", at: now });
      this.store.pushOutbox({ type: "ops_alert", issue: "unreadable payment callback" });
      return { httpStatus: 400, body: { ResultCode: 1, ResultDesc: "Unreadable" } };
    }
    const intent = this.store.findByCheckout(parsed.checkoutRequestId);
    if (!intent) {
      this.store.addEvent({ intentId: null, kind: "rejected_callback", payloadDigest, detail: "unknown checkout request", at: now });
      this.store.pushOutbox({ type: "ops_alert", issue: "callback for a checkout request we did not send" });
      return { httpStatus: 200, body: { ResultCode: 0, ResultDesc: "Accepted" } };
    }
    if (intent.merchantRequestId && parsed.merchantRequestId !== intent.merchantRequestId) {
      this.store.addEvent({ intentId: intent.id, kind: "rejected_callback", payloadDigest, detail: "merchant request ID does not match", at: now });
      this.store.pushOutbox({ type: "ops_alert", intentId: intent.id, issue: "callback merchant request ID mismatch" });
      return { httpStatus: 200, body: { ResultCode: 0, ResultDesc: "Accepted" } };
    }
    // D8: a final intent never changes on a repeated or late callback.
    if (!OPEN_STATES.has(intent.state)) {
      this.store.addEvent({ intentId: intent.id, kind: "duplicate_callback", rawResultCode: parsed.outcome.resultCode, payloadDigest, at: now });
      this.flagIfContradicts(intent, parsed.outcome.status);
      return { httpStatus: 200, body: { ResultCode: 0, ResultDesc: "Accepted" } };
    }
    this.store.addEvent({ intentId: intent.id, kind: "callback", rawResultCode: parsed.outcome.resultCode, payloadDigest, at: now });
    this.applyOutcome(intent, parsed.outcome, now, "callback");
    return { httpStatus: 200, body: { ResultCode: 0, ResultDesc: "Accepted" } };
  }

  /**
   * A late result never changes a final intent (D8). But when it says the
   * opposite of what we show, money may have moved that we do not know about,
   * so it goes to ops and stays flagged until staff clear it.
   */
  private flagIfContradicts(intent: PaymentIntent, late: "succeeded" | "failed"): void {
    const showsPaid = intent.state === "succeeded" || intent.state === "refund_requested" || intent.state === "refunded";
    if ((late === "succeeded") === showsPaid) return;
    intent.opsFlag = late === "succeeded" ? "paid_after_final" : "not_paid_after_final";
    this.store.updateIntent(intent);
    this.store.pushOutbox({
      type: "ops_alert",
      intentId: intent.id,
      issue:
        late === "succeeded"
          ? `M-Pesa reports this payment as paid, but we show it as ${intent.state}; check the statement, and the venue or partner must send it back if it was taken`
          : `M-Pesa reports this payment as not paid, but we show it as ${intent.state}; check the statement`,
    });
  }

  /** Runs one D6 status check (called by the `payment_status_check` timer). */
  async runStatusCheck(intentId: string): Promise<PaymentIntent | undefined> {
    const now = this.clock();
    const intent = this.store.getIntent(intentId);
    if (!intent || intent.state !== "prompt_sent" || !intent.checkoutRequestId) return intent;
    let outcome: ProviderOutcome;
    try {
      outcome = await this.provider.queryStatus(intent.checkoutRequestId);
    } catch {
      outcome = { status: "pending" };
    }
    this.store.addEvent({
      intentId,
      kind: "status_query",
      ...(outcome.status === "pending" ? {} : { rawResultCode: outcome.resultCode }),
      detail: outcome.status,
      at: now,
    });
    if (outcome.status !== "pending") {
      this.applyOutcome(intent, outcome, now, "status_query");
      return this.store.getIntent(intentId);
    }
    const checks = this.statusChecksFor(intent);
    const last = checks.at(-1);
    if (last && now.getTime() >= last.getTime()) {
      intent.state = "unknown";
      this.store.updateIntent(intent);
      this.store.addEvent({ intentId, kind: "state_change", detail: "unknown", at: now });
      this.store.pushOutbox({ type: "payment_unknown", intentId, text: UNKNOWN_TEXT });
    }
    return this.store.getIntent(intentId);
  }

  /**
   * D12: settles one open intent against the provider (nightly reconciliation).
   * Returns what happened. Never sends a prompt.
   */
  async reconcileOne(intentId: string): Promise<"resolved" | "still_unknown" | "skipped" | "mismatch"> {
    const now = this.clock();
    const intent = this.store.getIntent(intentId);
    if (!intent || !OPEN_STATES.has(intent.state)) return "skipped";
    if (intent.state === "created") return "skipped";
    if (!intent.checkoutRequestId) {
      // Nothing to query: the provider failed, or we stopped, while the prompt was being sent.
      if (intent.state === "prompt_sent") {
        const age = now.getTime() - (intent.promptSentAt?.getTime() ?? 0);
        if (age < this.rules.callbackWaitMs) return "skipped"; // still being sent
        intent.state = "unknown";
        intent.opsFlag = "start_error";
        this.store.updateIntent(intent);
        this.store.addEvent({ intentId, kind: "state_change", detail: "unknown (no provider reference)", at: now });
        this.store.pushOutbox({ type: "payment_unknown", intentId, text: UNKNOWN_TEXT });
      }
      this.store.addEvent({ intentId, kind: "reconciliation", detail: "no provider reference", at: now });
      this.store.pushOutbox({ type: "ops_alert", intentId, issue: "unknown payment with no provider reference; check the statement" });
      return "still_unknown";
    }
    let outcome: ProviderOutcome;
    try {
      outcome = await this.provider.queryStatus(intent.checkoutRequestId);
    } catch {
      outcome = { status: "pending" };
    }
    this.store.addEvent({
      intentId,
      kind: "reconciliation",
      ...(outcome.status === "pending" ? {} : { rawResultCode: outcome.resultCode }),
      detail: outcome.status,
      at: now,
    });
    if (outcome.status === "pending") {
      if (intent.state === "prompt_sent") {
        intent.state = "unknown";
        this.store.updateIntent(intent);
        this.store.addEvent({ intentId, kind: "state_change", detail: "unknown (reconciliation)", at: now });
      }
      this.store.pushOutbox({ type: "ops_alert", intentId, issue: "payment still unknown after nightly reconciliation" });
      return "still_unknown";
    }
    if (intent.opsFlag === "amount_mismatch") {
      // Ops already has it; reconciliation does not overrule a mismatch.
      this.store.pushOutbox({ type: "ops_alert", intentId, issue: "amount mismatch still open" });
      return "mismatch";
    }
    this.applyOutcome(intent, outcome, now, "reconciliation");
    const after = this.store.getIntent(intentId);
    return after?.opsFlag === "amount_mismatch" ? "mismatch" : "resolved";
  }

  /** Applies a final result from the provider. Used by callbacks, status checks and reconciliation. */
  private applyOutcome(intent: PaymentIntent, outcome: Exclude<ProviderOutcome, { status: "pending" }>, now: Date, source: string): void {
    if (!OPEN_STATES.has(intent.state)) return;
    // Once ops has an amount mismatch, no automatic result overrules it.
    if (intent.opsFlag === "amount_mismatch") {
      this.store.addEvent({ intentId: intent.id, kind: "state_change", detail: `ignored ${outcome.status} via ${source}: mismatch open`, at: now });
      return;
    }
    intent.resultCode = outcome.resultCode;
    if (outcome.status === "succeeded") {
      // A callback must carry the amount; a status query never does (Daraja).
      const amountOk = outcome.amount === undefined ? source !== "callback" : outcome.amount === intent.amount;
      if (!amountOk) {
        // Never show "paid" on an amount we did not ask for, or cannot see. Ops settles it.
        intent.state = "unknown";
        intent.opsFlag = "amount_mismatch";
        this.store.updateIntent(intent);
        this.store.addEvent({ intentId: intent.id, kind: "state_change", detail: `unknown (amount mismatch via ${source})`, at: now });
        this.store.pushOutbox({ type: "ops_alert", intentId: intent.id, issue: "paid amount does not match the intent" });
        this.store.pushOutbox({ type: "payment_unknown", intentId: intent.id, text: UNKNOWN_TEXT });
        return;
      }
      intent.state = "succeeded";
      intent.finalAt = now;
      delete intent.failureReason;
      delete intent.opsFlag;
      if (outcome.receiptCode) {
        intent.receiptHash = receiptHash(outcome.receiptCode, this.receiptHashKey);
        this.vault.put(intent.id, outcome.receiptCode, new Date(now.getTime() + this.rules.transactionRefRetentionMs));
      } else {
        // A status query confirms success without the receipt code; reconciliation picks it up.
        intent.opsFlag = "receipt_missing";
      }
      this.store.updateIntent(intent);
      this.store.addEvent({ intentId: intent.id, kind: "state_change", detail: `succeeded via ${source}`, at: now });
      this.store.pushOutbox({ type: "receipt_ready", intentId: intent.id });
      this.store.pushOutbox({ type: "venue_told_paid", intentId: intent.id });
      return;
    }
    intent.state = "failed";
    intent.failureReason = outcome.reason;
    intent.finalAt = now;
    this.store.updateIntent(intent);
    this.store.addEvent({ intentId: intent.id, kind: "state_change", detail: `failed via ${source}`, at: now });
    this.afterFailure(intent, now);
  }

  /** D7 message and D10 pause after three failed payments in one Nairobi day. */
  private afterFailure(intent: PaymentIntent, now: Date): void {
    const reason = intent.failureReason ?? "provider_error";
    this.store.pushOutbox({ type: "payment_failed", intentId: intent.id, reason, text: FAILURE_TEXT[reason], tryAgain: true });
    const today = nairobiDay(now);
    const failures = this.store.listIntents(
      (i) => i.payerUserId === intent.payerUserId && i.state === "failed" && !!i.finalAt && nairobiDay(i.finalAt) === today,
    ).length;
    if (failures >= this.rules.failuresBeforePause && !this.store.getPause(intent.payerUserId)) {
      const pause: PayerPause = { userId: intent.payerUserId, since: now, reason: "three_failures_in_a_day" };
      this.store.setPause(pause);
      this.store.pushOutbox({ type: "support_note", userId: intent.payerUserId, issue: "payments paused after three failed payments today" });
    }
  }

  /**
   * Ops settle an `unknown` payment after checking the till's statement. This
   * is the way out when the provider has nothing to query (an error while the
   * prompt was sent) or the paid amount did not match. Staff only; it sends
   * nothing and moves no money.
   *
   * Not paid: the intent fails and the payer may try again with a new tap.
   * Paid: needs the M-Pesa receipt code and the amount on the statement, which
   * must be the intent's amount exactly. A different amount cannot be settled
   * here; the venue or partner sends it back from their side.
   */
  settleUnknownByOps(req: {
    intentId: string;
    actor: Actor;
    result: { paid: false } | { paid: true; receiptCode: string; amountShillings: number };
  }): PaymentIntent {
    const now = this.clock();
    if (req.actor?.kind !== "staff" || !req.actor.staffId) throw new PaymentRuleError("D12", "only ops staff settle an unknown payment");
    const intent = this.store.getIntent(req.intentId);
    if (!intent) throw new PaymentRuleError("D12", "no such payment");
    if (intent.state !== "unknown") throw new PaymentRuleError("D12", `only an unknown payment can be settled by hand (this one is ${intent.state})`);
    const result = req.result;
    if (result.paid) {
      if (typeof result.receiptCode !== "string" || !result.receiptCode.trim()) throw new PaymentRuleError("D12", "the M-Pesa receipt code from the statement is needed");
      if (result.amountShillings !== intent.amount) {
        throw new PaymentRuleError("D12", "the amount on the statement is not the amount asked for; the venue or partner must send it back");
      }
      intent.state = "succeeded";
      intent.receiptHash = receiptHash(result.receiptCode, this.receiptHashKey);
      this.vault.put(intent.id, result.receiptCode.trim().toUpperCase(), new Date(now.getTime() + this.rules.transactionRefRetentionMs));
      delete intent.failureReason;
    } else {
      intent.state = "failed";
      intent.failureReason = "provider_error";
    }
    intent.finalAt = now;
    delete intent.opsFlag;
    this.store.updateIntent(intent);
    const outcome = result.paid ? "paid" : "not_paid";
    this.store.addEvent({ intentId: intent.id, kind: "state_change", detail: `${intent.state} (settled by ops: ${outcome})`, at: now });
    this.audit.append({ actor: actorLabel(req.actor), onBehalfOf: intent.payerUserId, action: "payment_settle", target: intent.id, result: outcome }, now);
    if (result.paid) {
      this.store.pushOutbox({ type: "receipt_ready", intentId: intent.id });
      this.store.pushOutbox({ type: "venue_told_paid", intentId: intent.id });
    } else {
      // Told plainly, with "Try again". An ops settlement is not one of the payer's three failures (D10).
      this.store.pushOutbox({ type: "payment_failed", intentId: intent.id, reason: "provider_error", text: FAILURE_TEXT.provider_error, tryAgain: true });
    }
    return intent;
  }

  /** Ops clear a flag on a final payment once it is sorted out (receipt matched, late result checked). Staff only. */
  clearOpsFlag(intentId: string, actor: Actor): PaymentIntent {
    if (actor?.kind !== "staff" || !actor.staffId) throw new PaymentRuleError("D12", "only ops staff clear a flag");
    const intent = this.store.getIntent(intentId);
    if (!intent) throw new PaymentRuleError("D12", "no such payment");
    if (OPEN_STATES.has(intent.state)) throw new PaymentRuleError("D12", "an open payment is settled, not cleared");
    if (!intent.opsFlag) return intent;
    const now = this.clock();
    const flag = intent.opsFlag;
    delete intent.opsFlag;
    this.store.updateIntent(intent);
    this.audit.append({ actor: actorLabel(actor), onBehalfOf: intent.payerUserId, action: "payment_flag_clear", target: intent.id, result: `cleared:${flag}` }, now);
    return intent;
  }

  /** Staff lift a pause after talking to the payer. This allows new taps; it starts nothing. */
  liftPause(userId: string, actor: Actor): void {
    if (actor.kind !== "staff") throw new PaymentRuleError("D10", "only support staff can lift a pause");
    const pause = this.store.getPause(userId);
    if (!pause) return;
    pause.liftedAt = this.clock();
    this.store.setPause(pause);
  }

  /** The organiser or payer drops a payment before the prompt goes out. */
  cancelBeforePrompt(intentId: string, actor: Actor): PaymentIntent {
    const intent = this.store.getIntent(intentId);
    if (!intent) throw new PaymentRuleError("D3", "no such payment");
    if (actor.kind !== "user" || (actor.userId !== intent.payerUserId && actor.userId !== intent.organiserUserId)) {
      throw new PaymentRuleError("D3", "only the payer or organiser can cancel");
    }
    if (intent.state !== "created") throw new PaymentRuleError("D8", `cannot cancel a ${intent.state} payment`);
    intent.state = "cancelled";
    intent.finalAt = this.clock();
    this.store.updateIntent(intent);
    this.store.addEvent({ intentId, kind: "state_change", detail: "cancelled", at: intent.finalAt });
    return intent;
  }

  /** Created intents nobody tapped within the approval window. */
  expireUntapped(maxAgeMs = 10 * 60 * 1000): number {
    const now = this.clock();
    let n = 0;
    for (const intent of this.store.listIntents((i) => i.state === "created")) {
      if (now.getTime() - intent.createdAt.getTime() > maxAgeMs) {
        intent.state = "timed_out";
        intent.finalAt = now;
        this.store.updateIntent(intent);
        this.store.addEvent({ intentId: intent.id, kind: "state_change", detail: "timed_out (not tapped)", at: now });
        n++;
      }
    }
    return n;
  }

  // ---------------------------------------------------------------- What the app shows

  /** The line the app shows for a payment (D6, D7, D12). */
  displayStatus(intentId: string): { state: PaymentIntent["state"]; text: string; canTryAgain: boolean } {
    const now = this.clock();
    const intent = this.store.getIntent(intentId);
    if (!intent) throw new PaymentRuleError("D6", "no such payment");
    switch (intent.state) {
      case "created":
        return { state: intent.state, text: `Tap "Pay ${formatKsh(intent.amount)}" to get the M-Pesa prompt.`, canTryAgain: false };
      case "prompt_sent": {
        const waited = now.getTime() - (intent.promptSentAt?.getTime() ?? now.getTime());
        return waited < this.rules.callbackWaitMs
          ? { state: intent.state, text: "Check your phone and enter your M-Pesa PIN.", canTryAgain: false }
          : { state: intent.state, text: UNKNOWN_TEXT, canTryAgain: false };
      }
      case "unknown":
        return { state: intent.state, text: UNKNOWN_TEXT, canTryAgain: false };
      case "succeeded":
        return { state: intent.state, text: `Paid ${formatKsh(intent.amount)} to ${intent.payee.registeredName}.`, canTryAgain: false };
      case "failed":
        return { state: intent.state, text: FAILURE_TEXT[intent.failureReason ?? "provider_error"], canTryAgain: !this.store.getPause(intent.payerUserId) };
      case "cancelled":
        return { state: intent.state, text: "Payment cancelled. Nothing was taken.", canTryAgain: true };
      case "timed_out":
        return { state: intent.state, text: "Not started. Nothing was taken.", canTryAgain: true };
      case "refund_requested":
        return { state: intent.state, text: "Refund on its way to the same M-Pesa number.", canTryAgain: false };
      case "refunded":
        return { state: intent.state, text: "Refunded to the same M-Pesa number.", canTryAgain: false };
    }
  }

  /** D12: a booking shows "deposit paid" only on a succeeded intent; never on unknown. */
  isDepositPaid(targetId: string): boolean {
    return this.store
      .listIntents((i) => i.targetId === targetId && i.purpose === "deposit")
      .some((i) => i.state === "succeeded" || i.state === "refund_requested");
  }

  /** For the refund service: the sealed provider reference, while it is still kept. */
  transactionRefFor(intentId: string): string | undefined {
    return this.vault.get(intentId, this.clock());
  }
}

export const UNKNOWN_TEXT = "We're checking with M-Pesa. Please don't pay again yet.";

function payeeReference(payee: Payee): string {
  return payee.type === "partner_sub_merchant" ? payee.merchantRef : payee.shortcode;
}

function actorLabel(actor: Actor): string {
  switch (actor.kind) {
    case "user":
      return `user:${actor.userId}`;
    case "agent":
      return `agent:${actor.agent}`;
    case "timer":
      return `timer:${actor.job}`;
    case "staff":
      return `staff:${actor.staffId}`;
    case "system":
      return `system:${actor.reason}`;
  }
}

/** D2: everything shown before the tap. Built from the intent, so the gate can rebuild it. */
export function buildSheet(intent: PaymentIntent, msisdn: string): PaySheet {
  const { date, time } = nairobiDateTime(intent.booking.bookedTime);
  const amountText = formatKsh(intent.amount);
  const feeText =
    intent.payerFeeShillings > 0
      ? `Fee: ${formatKsh(intent.payerFeeShillings)}, shown here before you pay.`
      : intent.venueFeeShillings > 0
        ? "No fee for you. The venue pays Tonightly's fee."
        : "No fee.";
  return {
    amountShillings: intent.amount,
    amountText,
    buttonLabel: `Pay ${amountText}`,
    payeeRegisteredName: intent.payee.registeredName,
    payeeTill: payeeReference(intent.payee),
    purpose: intent.purpose,
    forText: `${purposeText(intent.purpose)}: ${intent.booking.venueName}, ${date} at ${time}, ${intent.booking.partySize} ${intent.booking.partySize === 1 ? "person" : "people"}`,
    venueName: intent.booking.venueName,
    date,
    time,
    partySize: intent.booking.partySize,
    refundRuleText: intent.refundRuleText,
    payerFeeShillings: intent.payerFeeShillings,
    feeText,
    phoneMasked: maskMsisdn(msisdn),
  };
}
