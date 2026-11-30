/**
 * Low-data mode (docs/product/03 A18; prototype Settings "Smaller photos, offline plan card"): one
 * switch on this phone, for everyone who uses it. Screens read it with `useLowData()`; B17's Take
 * cards show the illustration instead of photos while it is on. Other workstreams may read it too.
 */
import { useEffect, useSyncExternalStore } from "react";
import { kv as defaultKv, type Kv } from "@/src/shell/kv";

const KEY = "tonightly.low-data";
let value = false;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Reads the saved switch once per app start. */
export async function loadLowData(store: Kv = defaultKv): Promise<boolean> {
  const v = (await store.get(KEY).catch(() => null)) === "1";
  if (!loaded) {
    loaded = true;
    value = v;
    emit();
  }
  return value;
}

export async function setLowData(on: boolean, store: Kv = defaultKv): Promise<void> {
  loaded = true;
  value = on;
  emit();
  await (on ? store.set(KEY, "1") : store.remove(KEY)).catch(() => undefined);
}

export function useLowData(): boolean {
  useEffect(() => {
    if (!loaded) void loadLowData();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => value,
    () => value,
  );
}

/** Tests: back to off and not loaded. */
export function resetLowData(): void {
  value = false;
  loaded = false;
  emit();
}
