import type { Tx } from "../lib/db";

export interface EnqueueOptions {
  /** Only one waiting job per key; a second enqueue with the same key is dropped. */
  dedupeKey?: string;
  runAt?: Date;
  priority?: number;
  maxAttempts?: number;
}

/**
 * Adds a job inside the caller's transaction, so the job exists only if the change that needs it
 * commits. Payloads carry IDs only.
 */
export async function enqueue(tx: Tx, kind: string, payload: Record<string, unknown>, opts: EnqueueOptions = {}): Promise<number | null> {
  const rows = await tx<{ id: number }[]>`
    insert into public.jobs (kind, payload, run_at, priority, max_attempts, dedupe_key)
    values (${kind}, ${tx.json(payload as never)}, ${opts.runAt ?? tx`now()`}, ${opts.priority ?? 5},
            ${opts.maxAttempts ?? 5}, ${opts.dedupeKey ?? null})
    on conflict (dedupe_key) where state = 'queued' do nothing
    returning id`;
  return rows[0]?.id ?? null;
}

export interface Job {
  id: number;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
}
