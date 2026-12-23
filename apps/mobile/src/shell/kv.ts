import * as SecureStore from "expo-secure-store";

/** A small key-value store. Native: the keychain or keystore (tokens are secrets). */
export interface Kv {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export const kv: Kv = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  remove: (key) => SecureStore.deleteItemAsync(key),
};

/** Removes every key, trying each one; throws when any of them may still be there. */
export async function removeKeys(store: Kv, keys: readonly string[]): Promise<void> {
  const done = await Promise.allSettled(keys.map((key) => store.remove(key)));
  const failed = done.find((d) => d.status === "rejected");
  if (failed) throw failed.reason;
}

/** For tests and previews. */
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
