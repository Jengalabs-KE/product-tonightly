/**
 * The tool gate (plan/01 6.4 step 2, plan/03 G2).
 *
 * The tools that send a booking message, change or cancel a booking, or start a payment call
 * `useApproval` with exactly what they are about to send. The database recomputes the hash and
 * marks the approval used, once. No match, expired, used or someone else's: refused, and the
 * refusal is logged. Agents never create approvals; only the API does, when the person taps
 * (POST /approvals). B28 and B29 import this from the API, never write user_approvals themselves.
 */
import type { Tx } from "../../lib/db";

export type ApprovalAction = "booking_send" | "booking_change" | "booking_cancel" | "counter_accept" | "payment_start" | "venue_message";
export type ApprovalTarget = "bookings" | "payment_intents" | "plans";

export interface UseApproval {
  approvalId: string | null | undefined;
  userId: string;
  action: ApprovalAction;
  targetTable: ApprovalTarget;
  targetId: string;
  /** Exactly what the tool will send. Must equal what the person saw, key for key. */
  details: Record<string, string | number | boolean | null>;
}

export type GateResult = { ok: true } | { ok: false; reason: "no_approval" | "refused" };

/**
 * Checks and spends an approval inside the caller's transaction. Use the same transaction for the
 * action itself, so a failed send can roll the spend back. The refusal log is written in its own
 * statement and survives only if the caller commits; tools that abort should call `logRefusal`
 * after rolling back.
 */
export async function useApproval(tx: Tx, a: UseApproval): Promise<GateResult> {
  if (!a.approvalId) {
    await logRefusal(tx, a, "no_approval");
    return { ok: false, reason: "no_approval" };
  }
  const [r] = await tx<{ ok: boolean }[]>`
    select private.use_approval(${a.approvalId}::uuid, ${a.userId}::uuid, ${a.action}, ${a.targetTable}, ${a.targetId}::uuid,
                                ${tx.json(a.details as never)}) as ok`;
  if (r?.ok) return { ok: true };
  await logRefusal(tx, a, "refused");
  return { ok: false, reason: "refused" };
}

/** IDs and the action only: never the details themselves (they can hold a name for the table). */
export async function logRefusal(tx: Tx, a: UseApproval, reason: string): Promise<void> {
  await tx`select private.log('approval.refused', ${a.targetTable}, ${a.targetId},
            ${tx.json({ action: a.action, approvalId: a.approvalId ?? null, userId: a.userId, reason })})`;
}

/** The hash the database stores for some details (for tools that want to compare before sending). */
export async function approvalHash(tx: Tx, details: Record<string, unknown>): Promise<string> {
  const [r] = await tx<{ h: string }[]>`select private.approval_hash(${tx.json(details as never)}) as h`;
  return r!.h;
}
