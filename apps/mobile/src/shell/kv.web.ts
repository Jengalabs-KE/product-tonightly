/**
 * Web build of the store. The phone app's web build is a developer preview (port 5181), not the
 * consumer website (apps/web, B18), so it keeps its session in localStorage. A public web build
 * would need the API's httpOnly refresh cookie instead (B18's request to B09).
 */
import type { Kv } from "./kv";

export type { Kv };

const mem = new Map<string, string>();

function ls(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const kv: Kv = {
  async get(key) {
    try {
      return ls()?.getItem(key) ?? mem.get(key) ?? null;
    } catch {
      return mem.get(key) ?? null;
    }
  },
  async set(key, value) {
    mem.set(key, value);
    try {
      ls()?.setItem(key, value);
    } catch {
      // Private mode or blocked storage: memory only.
    }
  },
  async remove(key) {
    mem.delete(key);
    try {
      ls()?.removeItem(key);
    } catch {
      // ignore
    }
  },
};

/** Removes every key, trying each one; throws when any of them may still be there. */
export async function removeKeys(store: Kv, keys: readonly string[]): Promise<void> {
  const done = await Promise.allSettled(keys.map((key) => store.remove(key)));
  const failed = done.find((d) => d.status === "rejected");
  if (failed) throw failed.reason;
}

export function memoryKv(seed: Record<string, string> = {}): Kv & { data: Record<string, string> } {
  const data = { ...seed };
  return {
    data,
    get: async (k) => data[k] ?? null,
    set: async (k, v) => {
      data[k] = v;
    },
    remove: async (k) => {
      delete data[k];
    },
  };
}
