/** "Is there a block between these two?", for code on the service connection. Either way round counts. */
import type { Tx } from "../../lib/db";

export async function blockedBetween(tx: Tx, a: string, b: string): Promise<boolean> {
  const [r] = await tx<{ blocked: boolean }[]>`select private.is_blocked_between(${a}::uuid, ${b}::uuid) as blocked`;
  return r?.blocked === true;
}

/** Of these people, the ones who share a block with `userId`. */
export async function blockedWith(tx: Tx, userId: string, others: string[]): Promise<Set<string>> {
  if (others.length === 0) return new Set();
  const rows = await tx<{ id: string }[]>`
    select x.id from unnest(${others}::uuid[]) as x(id) where private.is_blocked_between(x.id, ${userId}::uuid)`;
  return new Set(rows.map((r) => r.id));
}
