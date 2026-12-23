/**
 * The phone's store, with accounts that can be closed. Sign-out closes the account first and then clears what it kept,
 * so an answer that was still on its way cannot write any of it back for the next person to find.
 */
import type { Kv } from "./kv";

export interface AccountKv extends Kv {
  /** From here on nothing is saved under this account. Resolves once saves already on their way have landed. */
  close(userId: string): Promise<void>;
  /** The account signed in (again): its saves count. */
  open(userId: string): void;
}

/** Every key kept for one account holds that account's id. */
export function accountKv(store: Kv): AccountKv {
  const closed = new Set<string>();
  const saving = new Map<Promise<void>, string>();
  return {
    get: (key) => store.get(key),
    remove: (key) => store.remove(key),
    async set(key, value) {
      for (const id of closed) if (key.includes(id)) return;
      const p = store.set(key, value);
      saving.set(p, key);
      try {
        await p;
      } finally {
        saving.delete(p);
      }
    },
    async close(userId) {
      closed.add(userId);
      await Promise.allSettled([...saving].filter(([, key]) => key.includes(userId)).map(([p]) => p));
    },
    open(userId) {
      closed.delete(userId);
    },
  };
}
