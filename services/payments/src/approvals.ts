/**
 * Approvals: the user's tap that allows one payment (rule D3, `plan/01`, section 6.4).
 *
 * - Only a signed-in user's own tap can create one. Agents, timers, staff and
 *   the system cannot (they get `ApprovalError`).
 * - It allows one action on one target, with the exact details the user saw,
 *   for 10 minutes, once.
 * - The payment service only ever *consumes* approvals, through the narrow
 *   `ApprovalGate` interface. It has no way to create one.
 */

import { randomUUID } from "node:crypto";
import { digest } from "./hash.js";

export const PAYMENT_APPROVAL_TTL_MS = 10 * 60 * 1000;

export type Actor =
  | { kind: "user"; userId: string }
  | { kind: "agent"; agent: string }
  | { kind: "timer"; job: string }
  | { kind: "staff"; staffId: string }
  | { kind: "system"; reason: string };

export type ApprovalAction = "payment_start";

export interface ApprovalRecord {
  id: string;
  userId: string;
  action: ApprovalAction;
  /** The payment intent ID. */
  target: string;
  /** The details exactly as shown on the pay sheet. */
  detailsShown: unknown;
  detailsHash: string;
  createdAt: Date;
  expiresAt: Date;
  usedAt?: Date;
}

export type ApprovalRefusal = "missing" | "not_found" | "wrong_user" | "wrong_action" | "wrong_target" | "details_changed" | "expired" | "used";

export class ApprovalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApprovalError";
  }
}

export interface ConsumeRequest {
  approvalId: string | undefined;
  userId: string;
  action: ApprovalAction;
  target: string;
  /** Recomputed by the caller from what it is about to send. */
  detailsHash: string;
  now: Date;
}

export type ConsumeResult = { ok: true; approval: ApprovalRecord } | { ok: false; refusal: ApprovalRefusal };

/** What the payment service is allowed to see of approvals: check and use, nothing else. */
export interface ApprovalGate {
  consume(req: ConsumeRequest): ConsumeResult;
}

export function detailsHash(details: unknown): string {
  return digest(details);
}

/**
 * In-memory approval store. In production the API writes `user_approvals`
 * from the user's authenticated tap request; this class has the same rules.
 */
export class ApprovalStore implements ApprovalGate {
  private readonly records = new Map<string, ApprovalRecord>();

  /**
   * Records a user's tap on "Pay KSh …". The API calls this from the tap
   * request, never from an agent tool, a timer or a staff screen.
   */
  recordTap(
    actor: Actor,
    input: { action: ApprovalAction; target: string; detailsShown: unknown },
    now: Date,
  ): ApprovalRecord {
    if (actor.kind !== "user") {
      throw new ApprovalError(`only the user's own tap can approve a payment (got ${actor.kind})`);
    }
    if (!actor.userId) throw new ApprovalError("a tap needs a signed-in user");
    const record: ApprovalRecord = {
      id: randomUUID(),
      userId: actor.userId,
      action: input.action,
      target: input.target,
      detailsShown: structuredClone(input.detailsShown),
      detailsHash: detailsHash(input.detailsShown),
      createdAt: now,
      expiresAt: new Date(now.getTime() + PAYMENT_APPROVAL_TTL_MS),
    };
    this.records.set(record.id, record);
    return structuredClone(record);
  }

  consume(req: ConsumeRequest): ConsumeResult {
    if (!req.approvalId) return { ok: false, refusal: "missing" };
    const record = this.records.get(req.approvalId);
    if (!record) return { ok: false, refusal: "not_found" };
    if (record.userId !== req.userId) return { ok: false, refusal: "wrong_user" };
    if (record.action !== req.action) return { ok: false, refusal: "wrong_action" };
    if (record.target !== req.target) return { ok: false, refusal: "wrong_target" };
    if (record.detailsHash !== req.detailsHash) return { ok: false, refusal: "details_changed" };
    if (record.usedAt) return { ok: false, refusal: "used" };
    if (req.now.getTime() >= record.expiresAt.getTime()) return { ok: false, refusal: "expired" };
    record.usedAt = req.now;
    return { ok: true, approval: structuredClone(record) };
  }

  get(id: string): ApprovalRecord | undefined {
    const r = this.records.get(id);
    return r ? structuredClone(r) : undefined;
  }
}
