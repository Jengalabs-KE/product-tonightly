import type { Tx } from "../../lib/db";
import { enqueue } from "../../worker/queue";
import type { WhatsappCommand } from "./jobs";

/** Queues one command for the WhatsApp worker, in the caller's transaction. On its own so that other modules need not load the gateway. */
export async function enqueueWhatsapp(tx: Tx, command: WhatsappCommand, opts: { dedupeKey?: string } = {}): Promise<void> {
  await enqueue(tx, "whatsapp.command", command as unknown as Record<string, unknown>, { priority: 4, maxAttempts: 6, ...(opts.dedupeKey ? { dedupeKey: opts.dedupeKey } : {}) });
}
