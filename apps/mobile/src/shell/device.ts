import * as Crypto from "expo-crypto";
import type { Kv } from "./kv";

export const DEVICE_ID_KEY = "tonightly.device-id";
const KEY = DEVICE_ID_KEY;

/**
 * A random ID for this install, sent as x-device-id and with sign-in so the API can apply its
 * per-device limits. It is not a hardware ID and says nothing about the person.
 */
export async function deviceId(store: Kv, make: () => string = Crypto.randomUUID): Promise<string> {
  const have = await store.get(KEY).catch(() => null);
  if (have && /^[A-Za-z0-9_.:-]{8,128}$/.test(have)) return have;
  const id = make();
  await store.set(KEY, id).catch(() => undefined);
  return id;
}
