import type { Tx } from "../../lib/db";
import { enqueue } from "../../worker/queue";
import type { WhatsappCommand } from "./jobs";

/** Queues one command for the WhatsApp worker, in the caller's transaction. On its own so that other modules need not load the gateway. */
export async function enqueueWhatsapp(tx: Tx, command: WhatsappCommand, opts: { dedupeKey?: string } = {}): Promise<void> {
  await enqueue(tx, "whatsapp.command", command as unknown as Record<string, unknown>, { priority: 4, maxAttempts: 6, ...(opts.dedupeKey ? { dedupeKey: opts.dedupeKey } : {}) });
}

/**
 * Does WhatsApp hold anything about anybody, or is something on its way in? Where it was never on, no: a job for its
 * worker would wait for good. A yes that is being linked right now is a job that runs, so those count.
 */
export const anyoneOnWhatsapp = (tx: Tx) => tx`(
  exists (select 1 from public.whatsapp_contacts where phone_enc is not null)
  or exists (select 1 from public.whatsapp_consent_log)
  or exists (select 1 from public.whatsapp_inbound where handled_at is null)
  or exists (select 1 from public.jobs where kind = 'whatsapp.command' and state in ('queued', 'running') and payload ->> 'name' in ('contact_on', 'contact_again')))`;

/**
 * Tells the gateway about an answer in the app, if there is anybody it could be about. The answer itself is saved by
 * the caller, and the gateway reads it before every message, so nothing is lost without the job.
 */
export async function tellWhatsapp(tx: Tx, command: Extract<WhatsappCommand, { name: "contact_off" | "marketing_off" | "contact_again" }>): Promise<void> {
  const [r] = await tx<{ anyone: boolean }[]>`select ${anyoneOnWhatsapp(tx)} as anyone`;
  if (r?.anyone) await enqueueWhatsapp(tx, command);
}
