/**
 * Refunds: raising, sending and tracking them (`plan/03`, section 9.4).
 *
 * States: requested → sent → confirmed, or failed (ops chases; the payer is
 * told the truth). A refund goes back the same way to the same number: the
 * provider call takes the original payment's reference and has no field for
 * another destination. A refund never needs the payer to do anything.
 */

import { randomUUID } from "node:crypto";
import type { Actor } from "./approvals.js";
import { AuditLog } from "./audit.js";
import { digest } from "./hash.js";
import { formatKsh } from "./money.js";
import type { CallbackRequest, PaymentProvider } from "./provider.js";
import {
  REFUND_DUE_WITHIN_MS,
  REFUND_LIMIT_MS,
  REFUND_RAISE_WITHIN_MS,
  decideRefund,
  type RefundDecision,
  type RefundSituation,
} from "./refund-policy.js";
import type { PaymentService } from "./intents.js";
import type { MemoryPaymentStore } from "./store.js";
import type { PaymentIntent, Refund } from "./types.js";

export class RefundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefundError";
  }
}

export interface RefundServiceDeps {
  provider: PaymentProvider;
  payments: PaymentService;
  store: MemoryPaymentStore;
  audit: AuditLog;
  clock: () => Date;
}

export interface RaiseResult {
  decision: RefundDecision;
  refund?: Refund;
}

const AUTOMATIC_ACTORS: ReadonlySet<Actor["kind"]> = new Set(["system", "agent", "timer", "staff"]);

export class RefundService {
  constructor(private readonly deps: RefundServiceDeps) {}

  private get store(): MemoryPaymentStore {
    return this.deps.store;
  }

  private settledBy(intent: PaymentIntent): "partner" | "venue" {
    return intent.payee.type === "partner_sub_merchant" ? "partner" : "venue";
  }

  /** Money not yet refunded or on its way back. */
  remaining(intent: PaymentIntent): number {
    const open = this.store
      .listRefunds((r) => r.intentId === intent.id && (r.state === "requested" || r.state === "sent" || r.state === "failed"))
      .reduce((a, r) => a + r.amount, 0);
    return intent.amount - intent.refundedShillings - open;
  }

  /**
   * Applies the refund table to a situation and raises the refund if one is due.
   * Guest-side situations need the organiser's tap; venue-fault ones are raised
   * automatically.
   *
   * @param situationAt when the situation happened (venue declined, etc.), for the 1-hour raise check.
   */
  raise(req: { intentId: string; situation: RefundSituation; actor: Actor; situationAt?: Date }): RaiseResult {
    const now = this.deps.clock();
    const intent = this.store.getIntent(req.intentId);
    if (!intent) throw new RefundError("no such payment");
    if (intent.state !== "succeeded" && intent.state !== "refund_requested") {
      throw new RefundError(`only a paid payment can be refunded (this one is ${intent.state})`);
    }
    const remaining = this.remaining(intent);
    const decision = decideRefund({
      situation: req.situation,
      rule: intent.refundRule,
      amount: remaining,
      bookedTime: intent.booking.bookedTime,
      partySize: intent.booking.partySize,
      settledBy: this.settledBy(intent),
    });

    if (decision.startedBy === "organiser_tap") {
      if (req.actor.kind !== "user" || req.actor.userId !== intent.organiserUserId) {
        throw new RefundError("this refund is started by the organiser's tap");
      }
    } else if (decision.startedBy === "automatic") {
      if (!AUTOMATIC_ACTORS.has(req.actor.kind) && !(req.actor.kind === "user" && req.actor.userId === intent.organiserUserId)) {
        throw new RefundError("this refund is raised by Tonightly");
      }
    }

    if (decision.amount <= 0 || !decision.reason) return { decision };

    const refund: Refund = {
      id: randomUUID(),
      intentId: intent.id,
      amount: Math.min(decision.amount, remaining),
      reason: decision.reason,
      state: "requested",
      whoMustAct: decision.whoMustAct,
      venueFeeRefunded: decision.venueFeeRefunded,
      requestedAt: now,
      dueBy: new Date(now.getTime() + REFUND_DUE_WITHIN_MS),
      limitBy: new Date(now.getTime() + REFUND_LIMIT_MS),
      attempts: 0,
    };
    this.store.insertRefund(refund);
    intent.state = "refund_requested";
    this.store.updateIntent(intent);
    this.store.addEvent({ intentId: intent.id, kind: "refund", detail: `requested ${refund.id} ${refund.reason}`, at: now });
    this.deps.audit.append(
      { actor: actorText(req.actor), onBehalfOf: intent.payerUserId, action: "refund_request", target: refund.id, result: "requested" },
      now,
    );
    this.store.pushOutbox({
      type: "refund_update",
      refundId: refund.id,
      intentId: intent.id,
      state: "requested",
      text: `${formatKsh(refund.amount)} is coming back to the same M-Pesa number, within 24 hours.`,
    });
    if (req.situationAt && now.getTime() - req.situationAt.getTime() > REFUND_RAISE_WITHIN_MS) {
      this.store.pushOutbox({ type: "ops_alert", intentId: intent.id, refundId: refund.id, issue: "refund raised more than 1 hour after the venue's failure" });
    }
    return { decision, refund };
  }

  /** Sends a requested refund to the provider (refund worker). */
  async send(refundId: string): Promise<Refund> {
    const now = this.deps.clock();
    const refund = this.mustGet(refundId);
    if (refund.state !== "requested") throw new RefundError(`cannot send a ${refund.state} refund`);
    const intent = this.store.getIntent(refund.intentId);
    if (!intent) throw new RefundError("refund for a missing payment");
    const originalRef = this.deps.payments.transactionRefFor(intent.id);
    if (!originalRef) {
      refund.whoMustAct = "venue";
      this.store.updateRefund(refund);
      this.store.pushOutbox({ type: "ops_alert", intentId: intent.id, refundId, issue: "no transaction reference kept; the venue or partner must refund from their side" });
      return refund;
    }
    refund.attempts += 1;
    const request = {
      refundId,
      amount: refund.amount,
      originalAmount: intent.amount,
      originalTransactionRef: originalRef,
      payee: { reference: intent.payee.type === "partner_sub_merchant" ? intent.payee.merchantRef : intent.payee.shortcode },
      remarks: `Refund ${intent.accountReference}`,
    };
    const response = await this.deps.provider.refund(request);
    this.deps.audit.append(
      {
        actor: "system:refund_worker",
        onBehalfOf: intent.payerUserId,
        action: "refund_send",
        target: refundId,
        requestDigest: digest({ ...request, originalTransactionRef: "sealed" }),
        responseDigest: digest(response),
        result: response.accepted ? "sent" : `refused:${response.code}`,
      },
      now,
    );
    if (response.accepted) {
      refund.state = "sent";
      refund.sentAt = now;
      refund.providerRefundRef = response.providerRefundRef;
      this.store.updateRefund(refund);
      this.store.addEvent({ intentId: intent.id, kind: "refund", detail: `sent ${refundId}`, at: now });
      return refund;
    }
    if (response.reason === "partial_not_supported") {
      // Stays requested; the venue or partner pays it from their side and ops records it.
      refund.whoMustAct = "venue";
      this.store.updateRefund(refund);
      this.store.pushOutbox({ type: "ops_alert", intentId: intent.id, refundId, issue: "provider cannot send a part refund; venue must refund from their side" });
      return refund;
    }
    return this.fail(refund, intent, response.code, now);
  }

  private fail(refund: Refund, intent: PaymentIntent, code: string, now: Date): Refund {
    refund.state = "failed";
    refund.failedAt = now;
    refund.failureCode = code;
    this.store.updateRefund(refund);
    this.store.addEvent({ intentId: intent.id, kind: "refund", detail: `failed ${refund.id}`, rawResultCode: code, at: now });
    this.store.pushOutbox({ type: "ops_alert", intentId: intent.id, refundId: refund.id, issue: "refund failed; chase it" });
    this.store.pushOutbox({
      type: "refund_update",
      refundId: refund.id,
      intentId: intent.id,
      state: "failed",
      text: `Your refund of ${formatKsh(refund.amount)} has not gone through yet. We're chasing it and will tell you when it lands.`,
    });
    return refund;
  }

  private confirm(refund: Refund, now: Date): Refund {
    const intent = this.store.getIntent(refund.intentId);
    if (!intent) throw new RefundError("refund for a missing payment");
    refund.state = "confirmed";
    refund.confirmedAt = now;
    this.store.updateRefund(refund);
    intent.refundedShillings += refund.amount;
    const stillOpen = this.store.listRefunds(
      (r) => r.intentId === intent.id && r.id !== refund.id && (r.state === "requested" || r.state === "sent" || r.state === "failed"),
    ).length;
    if (intent.refundedShillings >= intent.amount) intent.state = "refunded";
    else if (stillOpen === 0) intent.state = "succeeded";
    this.store.updateIntent(intent);
    this.store.addEvent({ intentId: intent.id, kind: "refund", detail: `confirmed ${refund.id}`, at: now });
    this.store.pushOutbox({
      type: "refund_update",
      refundId: refund.id,
      intentId: intent.id,
      state: "confirmed",
      text: `${formatKsh(refund.amount)} is back in your M-Pesa.`,
    });
    return refund;
  }

  /** The provider's result callback for a refund. */
  handleResult(req: CallbackRequest): { httpStatus: number } {
    const now = this.deps.clock();
    if (!this.deps.provider.verifyCallback(req)) {
      this.store.addEvent({ intentId: null, kind: "rejected_callback", payloadDigest: digest(req.body), detail: "refund result failed source check", at: now });
      return { httpStatus: 403 };
    }
    let parsed;
    try {
      parsed = this.deps.provider.parseRefundResult(req.body);
    } catch {
      this.store.pushOutbox({ type: "ops_alert", issue: "unreadable refund result" });
      return { httpStatus: 400 };
    }
    const refund = this.store.findRefundByProviderRef(parsed.providerRefundRef);
    if (!refund || refund.state !== "sent") return { httpStatus: 200 };
    const intent = this.store.getIntent(refund.intentId);
    if (!intent) return { httpStatus: 200 };
    if (parsed.outcome.status === "confirmed") this.confirm(refund, now);
    else this.fail(refund, intent, parsed.outcome.code, now);
    return { httpStatus: 200 };
  }

  /** Checks a sent refund with the provider (used by reconciliation). */
  async check(refundId: string): Promise<Refund> {
    const now = this.deps.clock();
    const refund = this.mustGet(refundId);
    if (refund.state !== "sent" || !refund.providerRefundRef) return refund;
    const outcome = await this.deps.provider.queryRefund(refund.providerRefundRef);
    if (outcome.status === "confirmed") return this.confirm(refund, now);
    if (outcome.status === "failed") {
      const intent = this.store.getIntent(refund.intentId);
      if (intent) return this.fail(refund, intent, outcome.code, now);
    }
    return refund;
  }

  /** Ops sends a failed refund again. */
  retry(refundId: string, actor: Actor): Refund {
    if (actor.kind !== "staff") throw new RefundError("only ops staff retry a failed refund");
    const refund = this.mustGet(refundId);
    if (refund.state !== "failed") throw new RefundError(`cannot retry a ${refund.state} refund`);
    refund.state = "requested";
    this.store.updateRefund(refund);
    return refund;
  }

  /** Ops records a refund the venue or partner paid from their side, with the partner's reference. */
  recordPaidByHand(refundId: string, actor: Actor, partnerRef: string): Refund {
    if (actor.kind !== "staff") throw new RefundError("only ops staff record a refund paid by hand");
    if (!partnerRef.trim()) throw new RefundError("a partner reference is needed");
    const refund = this.mustGet(refundId);
    if (refund.state === "confirmed") throw new RefundError("already confirmed");
    refund.providerRefundRef = partnerRef;
    return this.confirm(refund, this.deps.clock());
  }

  private mustGet(id: string): Refund {
    const r = this.store.getRefund(id);
    if (!r) throw new RefundError("no such refund");
    return r;
  }
}

function actorText(actor: Actor): string {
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
