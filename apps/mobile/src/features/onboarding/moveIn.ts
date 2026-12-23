import type { Client } from "@tonightly/contracts";
import { saveStore } from "@/src/features/explore/hub/saves";
import type { Kv } from "@/src/shell/kv";
import { movePhoneSaves } from "./phoneKept";
import { movePhonePlans } from "./phonePlans";

/** No-account plans and saves move into the account, then the hearts show the account's list. What can't move stays. */
export async function moveIn(api: Client, kv: Kv, userId: string) {
  const plans = await movePhonePlans(api, kv).then((r) => r.moved, () => []);
  const saves = await movePhoneSaves(api, kv).catch(() => []);
  if (saves.length > 0) void saveStore.reload(api, userId);
  return { plans, saves };
}
