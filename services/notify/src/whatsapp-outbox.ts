import type { Tx } from "./db";
import type { WhatsAppMessage, WhatsAppResult } from "./channels/types";
import { typeDef } from "./catalogue";

/**
 * WhatsApp through the WhatsApp worker (B22). The gateway lives only in that worker, so a send here
 * is a durable hand-over, not a call:
 *
 *   1. The notifier claims a row and decides WhatsApp. In one transaction it moves the row to
 *      `whatsapp_queued` and the outbox queues one job for the worker (`enqueue` below). A crash
 *      before the commit leaves the row `sending`; the lease brings it back and nothing was queued.
 *   2. The WhatsApp worker sends it with the gateway's durable send key for that message (the same
 *      key the Plan-wide "It's on" and reminders use), so a repeated job, a worker restart or a
 *      Plan-wide send for the same Plan never sends it twice.
 *   3. The worker calls `recordWhatsAppOutcome` in the same transaction that saves its own state:
 *      sent, back to `queued` for another try later (the notifier decides again: limits, quiet
 *      hours, consent), or failed.
 *
 * A row the worker never answers for is failed after WHATSAPP_HANDOFF_MS by the notifier's drain;
 * a late answer for it is still recorded (the gateway sends at most once).
 */
export interface WhatsAppOutbox {
  /** Queue the worker's job inside `tx` (the transaction that moves the row to `whatsapp_queued`). */
  enqueue(tx: Tx, m: WhatsAppMessage & { notificationId: string }): Promise<void>;
}

/** How long a row may wait for the WhatsApp worker before the drain gives up on it. */
export const WHATSAPP_HANDOFF_MS = 30 * 60_000;
export const HANDOFF_TIMEOUT_ERROR = "the WhatsApp worker did not answer in time";

export type RecordedOutcome = "sent" | "retry" | "failed" | "skipped";

/**
 * Records what the WhatsApp worker did with a handed-over notification. Only a row still waiting for
 * the worker changes (or, for a send that went out, one the drain gave up on while the worker was slow). `now` is the caller's
 * clock; `maxAttempts` the notifier's (config `maxAttempts`).
 */
export async function recordWhatsAppOutcome(
  tx: Tx,
  notificationId: string,
  r: WhatsAppResult,
  opts: { now?: Date; maxAttempts: number; detail?: string },
): Promise<RecordedOutcome> {
  const now = opts.now ?? new Date();
  if (r.ok) {
    // A late send for a row the drain gave up on is still recorded: it did go out.
    const waiting = tx`(state = 'whatsapp_queued' or (state = 'failed' and last_error = ${HANDOFF_TIMEOUT_ERROR}))`;
    const n = await tx`
      update public.notifications
         set state = 'sent', channel = 'whatsapp', sent_at = ${now}, claimed_at = null, last_error = null,
             deliveries = deliveries || ${tx.json([{ channel: "whatsapp", message_id: r.messageId, status: "ok" }] as never)}::jsonb,
             cost_minor = cost_minor + ${r.costMinor}, updated_at = ${now}
       where id = ${notificationId} and ${waiting}`;
    return n.count ? "sent" : "skipped";
  }
  const why = `WhatsApp: ${r.reason}${opts.detail ? ` (${opts.detail})` : ""}`.slice(0, 300);
  // A failure only changes a row still waiting; one the drain gave up on stays failed.
  const [row] = await tx<{ attempts: number; type: string }[]>`
    select attempts, type from public.notifications where id = ${notificationId} and state = 'whatsapp_queued' for update`;
  if (!row) return "skipped";
  if (r.retryable && row.attempts < opts.maxAttempts) {
    const wait = Math.min(1800, 60 * 4 ** Math.max(0, row.attempts - 1));
    await tx`
      update public.notifications
         set state = 'queued', deliver_after = ${new Date(now.getTime() + wait * 1000)}, claimed_at = null,
             last_error = ${why}, updated_at = ${now}
       where id = ${notificationId}`;
    return "retry";
  }
  // Thursday ideas went to WhatsApp instead of push (decision #14). If WhatsApp will not take it
  // (no wa_marketing consent at the gateway, template not approved, STOP, budget), the person still
  // gets the push: the row goes back to the queue marked so the next decision never picks WhatsApp.
  // Not after "duplicate": that send may already have gone out, so a push could make it two.
  if (typeDef(row.type)?.whatsapp === "ideas_opt_in" && r.reason !== "duplicate") {
    await tx`
      update public.notifications
         set state = 'queued', deliver_after = ${now}, claimed_at = null, last_error = ${why}, updated_at = ${now}, attempts = 0,
             payload = coalesce(payload, '{}'::jsonb) || '{"whatsappRefused": true}'::jsonb
       where id = ${notificationId}`;
    return "retry";
  }
  await tx`
    update public.notifications set state = 'failed', claimed_at = null, last_error = ${why}, updated_at = ${now}
     where id = ${notificationId}`;
  return "failed";
}
