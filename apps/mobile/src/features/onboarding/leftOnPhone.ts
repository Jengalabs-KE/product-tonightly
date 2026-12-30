import type { Kv } from "@/src/shell/kv";
import type { NotMoved } from "./moveIn";
import { readPhoneSaves } from "./phoneKept";
import { readPhonePlans } from "./phonePlans";

/** The saves being tried again as the app opens (shell/Gate.tsx): what is still on the phone is counted after it. */
const trying = new WeakMap<Kv, Promise<void>>();
export function noteSavesRetry(kv: Kv, retry: Promise<void>) {
  trying.set(kv, retry);
}

/**
 * What is still only on this phone, for a "Moved" page that holds nothing in memory (opened again after closing).
 * The lists read as empty when the store fails, so a failed read is noted here and thrown: empty is never taken for moved.
 */
export async function leftOnPhone(kv: Kv): Promise<NotMoved> {
  await trying.get(kv);
  let failed = false;
  const watched: Kv = {
    set: kv.set,
    remove: kv.remove,
    get: async (key) => {
      try {
        return await kv.get(key);
      } catch (e) {
        failed = true;
        throw e;
      }
    },
  };
  const [plans, saves] = await Promise.all([readPhonePlans(watched), readPhoneSaves(watched)]);
  if (failed) throw new Error("The phone's store could not be read.");
  // A plan that was sent and never answered may be in the account.
  const unsure = plans.filter((p) => p.sentAt).length;
  return { saves: saves.length, plans: plans.length - unsure, unsure, dropped: [] };
}
