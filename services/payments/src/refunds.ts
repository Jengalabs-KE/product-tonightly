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

/** Refunds that start with the organiser's own tap. Everything else is raised by Tonightly. */
const TAP_REASONS: ReadonlySet<string> = new Set(["guest_cancelled_in_time", "group_shrank"]);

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
  raise(req: { intentId: string; situation: RefundSituation; actor: Actor; situationAt?: Date; requestKey?: string }): RaiseResult {
    const now = this.deps.clock();
    const intent = this.store.getIntent(req.intentId);
    if (!intent) throw new RefundError("no such payment");
    const isOrganiser = req.actor?.kind === "user" && req.actor.userId === intent.organiserUserId;
    const isAutomatic = AUTOMATIC_ACTORS.has(req.actor?.kind);
    const mine = this.store.listRefunds((r) => r.intentId === intent.id);

    // The same request again (a double tap, a retried call) makes no second refund.
    if (req.requestKey) {
      const before = mine.find((r) => r.requestKey === req.requestKey);
      if (before) {
        const byTap = TAP_REASONS.has(before.reason);
        if (byTap ? !isOrganiser : !isAutomatic && !isOrganiser) throw new RefundError("this refund is not yours to ask about");
        return {
          refund: before,
          decision: {
            amount: before.amount,
            percent: before.percent,
            reason: before.reason,
            startedBy: byTap ? "organiser_tap" : "automatic",
            whoMustAct: before.whoMustAct,
            venueFeeRefunded: before.venueFeeRefunded,
            billCreditShillings: 0,
            explanation: "This refund was already raised.",
          },
        };
      }
    }

    if (intent.state !== "succeeded" && intent.state !== "refund_requested") {
      throw new RefundError(`only a paid payment can be refunded (this one is ${intent.state})`);
    }

    // A guest's cancellation ends the booking: it is refunded once, by the band
    // at that time. Without this, each repeat would pay the band's share of
    // what was left (half, then half of the rest, and so on).
    const guestSide = req.situation.kind === "guest_cancelled" || req.situation.kind === "group_shrank";
    if (guestSide && mine.some((r) => r.reason === "guest_cancelled_in_time")) {
      throw new RefundError("this booking was already cancelled and its refund raised");
    }
    if (req.situation.kind === "group_shrank") {
      if (!req.requestKey) throw new RefundError("a smaller-group refund needs a request key, so a repeat cannot pay twice");
      const already = mine.reduce((a, r) => a + (r.reason === "group_shrank" ? (r.droppedPeople ?? 0) : 0), 0);
      if (Number.isInteger(req.situation.droppedPeople) && already + req.situation.droppedPeople >= intent.booking.partySize) {
        throw new RefundError(`${already} of ${intent.booking.partySize} already dropped; this many more would leave nobody`);
      }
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
      if (!isOrganiser) throw new RefundError("this refund is started by the organiser's tap");
    } else if (decision.startedBy === "automatic") {
      // Venue-fault and shortfall refunds are raised by Tonightly, from what
      // the booking flow saw. A user's say-so cannot raise one, or anyone
      // could turn a late cancellation into 100% back. The one exception is
      // the organiser cancelling their own event.
      const organiserMay = req.situation.kind === "event_cancelled_by_organiser" && isOrganiser;
      if (!isAutomatic && !organiserMay) throw new RefundError("this refund is raised by Tonightly");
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
      percent: decision.percent,
      ...(req.requestKey ? { requestKey: req.requestKey } : {}),
      ...(req.situation.kind === "group_shrank" ? { droppedPeople: req.situation.droppedPeople } : {}),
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
    if (refund.sendingSince) {
      throw new RefundError("this refund is being sent, or its last send did not finish; ops must check and release it");
    }
    const intent = this.store.getIntent(refund.intentId);
    if (!intent) throw new RefundError("refund for a missing payment");
    const originalRef = this.deps.payments.transactionRefFor(intent.id);
    if (!originalRef) {
      refund.whoMustAct = "venue";
      this.store.updateRefund(refund);
      this.store.pushOutbox({ type: "ops_alert", intentId: intent.id, refundId, issue: "no transaction reference kept; the venue or partner must refund from their side" });
      return refund;
    }
    // Claim it before the provider is called, with nothing waiting in between,
    // so two workers cannot both send it. (With a database: a conditional update.)
    refund.attempts += 1;
    refund.sendingSince = now;
    this.store.updateRefund(refund);
    const request = {
      refundId,
      amount: refund.amount,
      originalAmount: intent.amount,
      originalTransactionRef: originalRef,
      payee: { reference: intent.payee.type === "partner_sub_merchant" ? intent.payee.merchantRef : intent.payee.shortcode },
      remarks: `Refund ${intent.accountReference}`,
    };
    let response;
    try {
      response = await this.deps.provider.refund(request);
    } catch {
      // We cannot tell whether the provider took it. It stays claimed, so no
      // worker sends it again, until ops check and release it.
      this.deps.audit.append(
        { actor: "system:refund_worker", onBehalfOf: intent.payerUserId, action: "refund_send", target: refundId, result: "provider_error" },
        now,
      );
      this.store.addEvent({ intentId: intent.id, kind: "refund", detail: `send outcome unknown ${refundId}`, at: now });
      this.store.pushOutbox({
        type: "ops_alert",
        intentId: intent.id,
        refundId,
        issue: "refund send did not finish; it is not known whether the provider took it. Check, then release it or record it as paid",
      });
      return refund;
    }
    delete refund.sendingSince;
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
    delete refund.sendingSince;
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
    if (!refund) {
      this.store.addEvent({ intentId: null, kind: "rejected_callback", payloadDigest: digest(req.body), detail: "refund result for a refund we did not send", at: now });
      this.store.pushOutbox({ type: "ops_alert", issue: "refund result for a refund we did not send" });
      return { httpStatus: 200 };
    }
    if (refund.state !== "sent") {
      // A repeat is ignored. A result that says the opposite of what we hold goes to ops.
      const saysConfirmed = parsed.outcome.status === "confirmed";
      if (saysConfirmed !== (refund.state === "confirmed")) {
        this.store.addEvent({ intentId: refund.intentId, kind: "refund", detail: `late result ${parsed.outcome.status} for ${refund.state} refund ${refund.id}`, at: now });
        this.store.pushOutbox({
          type: "ops_alert",
          intentId: refund.intentId,
          refundId: refund.id,
          issue: `the provider reports this refund as ${parsed.outcome.status}, but we hold it as ${refund.state}; check before sending it again`,
        });
      }
      return { httpStatus: 200 };
    }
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
    let outcome;
    try {
      outcome = await this.deps.provider.queryRefund(refund.providerRefundRef);
    } catch {
      // One provider error must not stop the nightly run; the deadline checks still catch this refund.
      return refund;
    }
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
    const stuck = refund.state === "requested" && refund.sendingSince !== undefined;
    if (refund.state !== "failed" && !stuck) throw new RefundError(`cannot retry a ${refund.state} refund`);
    const now = this.deps.clock();
    refund.state = "requested";
    delete refund.sendingSince;
    this.store.updateRefund(refund);
    this.store.addEvent({ intentId: refund.intentId, kind: "refund", detail: `released for another send ${refund.id}`, at: now });
    this.deps.audit.append({ actor: actorText(actor), action: "refund_retry", target: refund.id, result: "requested" }, now);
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
