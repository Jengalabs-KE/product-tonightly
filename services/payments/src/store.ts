/**
 * In-memory store with the same unique rules as the data model
 * (`plan/02`, section 7). The real tables come with B08; this keeps the logic
 * testable now and documents the constraints the schema must hold.
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { OutboxMessage, PayerPause, PaymentEvent, PaymentIntent, Refund } from "./types.js";
import { OPEN_STATES } from "./types.js";

export class StoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreError";
  }
}

const clone = <T>(v: T): T => structuredClone(v);

export class MemoryPaymentStore {
  private readonly intents = new Map<string, PaymentIntent>();
  private readonly byIdempotency = new Map<string, string>();
  private readonly byAccountRef = new Map<string, string>();
  private readonly byCheckout = new Map<string, string>();
  private readonly events: PaymentEvent[] = [];
  private readonly refunds = new Map<string, Refund>();
  private readonly pauses = new Map<string, PayerPause>();
  private readonly outbox: OutboxMessage[] = [];

  insertIntent(intent: PaymentIntent): void {
    if (this.intents.has(intent.id)) throw new StoreError("intent ID already used");
    if (this.byIdempotency.has(intent.idempotencyKey)) throw new StoreError("idempotency key already used");
    if (this.byAccountRef.has(intent.accountReference)) throw new StoreError("account reference already used");
    this.intents.set(intent.id, clone(intent));
    this.byIdempotency.set(intent.idempotencyKey, intent.id);
    this.byAccountRef.set(intent.accountReference, intent.id);
  }

  updateIntent(intent: PaymentIntent): void {
    const current = this.intents.get(intent.id);
    if (!current) throw new StoreError("no such intent");
    if (intent.checkoutRequestId && intent.checkoutRequestId !== current.checkoutRequestId) {
      const other = this.byCheckout.get(intent.checkoutRequestId);
      if (other && other !== intent.id) throw new StoreError("checkout request ID already used");
      this.byCheckout.set(intent.checkoutRequestId, intent.id);
    }
    // Partial unique index: one prompt_sent per (payer, purpose, target).
    if (intent.state === "prompt_sent") {
      for (const other of this.intents.values()) {
        if (
          other.id !== intent.id &&
          other.state === "prompt_sent" &&
          other.payerUserId === intent.payerUserId &&
          other.purpose === intent.purpose &&
          other.targetId === intent.targetId
        ) {
          throw new StoreError("another prompt is already open for this payer and target");
        }
      }
    }
    this.intents.set(intent.id, clone(intent));
  }

  getIntent(id: string): PaymentIntent | undefined {
    const i = this.intents.get(id);
    return i ? clone(i) : undefined;
  }

  findByCheckout(checkoutRequestId: string): PaymentIntent | undefined {
    const id = this.byCheckout.get(checkoutRequestId);
    return id ? this.getIntent(id) : undefined;
  }

  listIntents(filter: (i: PaymentIntent) => boolean = () => true): PaymentIntent[] {
    return [...this.intents.values()].filter(filter).map(clone);
  }

  listOpenIntents(): PaymentIntent[] {
    return this.listIntents((i) => OPEN_STATES.has(i.state));
  }

  addEvent(event: PaymentEvent): void {
    this.events.push(clone(event));
  }

  listEvents(intentId?: string): PaymentEvent[] {
    return this.events.filter((e) => intentId === undefined || e.intentId === intentId).map(clone);
  }

  insertRefund(refund: Refund): void {
    if (this.refunds.has(refund.id)) throw new StoreError("refund ID already used");
    this.refunds.set(refund.id, clone(refund));
  }

  updateRefund(refund: Refund): void {
    if (!this.refunds.has(refund.id)) throw new StoreError("no such refund");
    this.refunds.set(refund.id, clone(refund));
  }

  getRefund(id: string): Refund | undefined {
    const r = this.refunds.get(id);
    return r ? clone(r) : undefined;
  }

  findRefundByProviderRef(ref: string): Refund | undefined {
    for (const r of this.refunds.values()) if (r.providerRefundRef === ref) return clone(r);
    return undefined;
  }

  listRefunds(filter: (r: Refund) => boolean = () => true): Refund[] {
    return [...this.refunds.values()].filter(filter).map(clone);
  }

  setPause(pause: PayerPause): void {
    this.pauses.set(pause.userId, clone(pause));
  }

  getPause(userId: string): PayerPause | undefined {
    const p = this.pauses.get(userId);
    return p && !p.liftedAt ? clone(p) : undefined;
  }

  pushOutbox(message: OutboxMessage): void {
    this.outbox.push(clone(message));
  }

  drainOutbox(): OutboxMessage[] {
    return this.outbox.splice(0, this.outbox.length);
  }

  peekOutbox(): OutboxMessage[] {
    return this.outbox.map(clone);
  }

  /** Everything the store holds, as text. Tests search it for data that must never be kept (rule D9). */
  dump(): string {
    return JSON.stringify({
      intents: [...this.intents.values()],
      events: this.events,
      refunds: [...this.refunds.values()],
      pauses: [...this.pauses.values()],
      outbox: this.outbox,
    });
  }
}

/**
 * Holds the provider's transaction reference for a paid intent, encrypted,
 * only for as long as a refund could be needed, then forgets it.
 *
 * Why this exists: a Daraja reversal needs the M-Pesa transaction ID, which is
 * the receipt code that rule D9 says we keep only as a hash. This vault is the
 * narrow exception, flagged for the founder and the review (README, question 1).
 * It is kept apart from the intents table and is never logged.
 */
export class TransactionRefVault {
  private readonly key: Buffer;
  private readonly sealed = new Map<string, { iv: Buffer; tag: Buffer; data: Buffer; deleteAfter: Date }>();

  constructor(key: Buffer = randomBytes(32)) {
    if (key.length !== 32) throw new StoreError("vault key must be 32 bytes");
    this.key = key;
  }

  put(intentId: string, ref: string, deleteAfter: Date): void {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(Buffer.from(intentId, "utf8"));
    const data = Buffer.concat([cipher.update(ref, "utf8"), cipher.final()]);
    this.sealed.set(intentId, { iv, tag: cipher.getAuthTag(), data, deleteAfter });
  }

  get(intentId: string, now: Date): string | undefined {
    const s = this.sealed.get(intentId);
    if (!s) return undefined;
    if (now.getTime() > s.deleteAfter.getTime()) {
      this.sealed.delete(intentId);
      return undefined;
    }
    const decipher = createDecipheriv("aes-256-gcm", this.key, s.iv);
    decipher.setAAD(Buffer.from(intentId, "utf8"));
    decipher.setAuthTag(s.tag);
    return Buffer.concat([decipher.update(s.data), decipher.final()]).toString("utf8");
  }

  /** Deletes every reference past its retention. Returns how many went. */
  purge(now: Date): number {
    let n = 0;
    for (const [id, s] of this.sealed) {
      if (now.getTime() > s.deleteAfter.getTime()) {
        this.sealed.delete(id);
        n++;
      }
    }
    return n;
  }

  has(intentId: string): boolean {
    return this.sealed.has(intentId);
  }
}
