import type { Client } from "@tonightly/contracts";
import { saveStore } from "@/src/features/explore/hub/saves";
import { accountClient } from "@/src/shell/api";
import type { Kv } from "@/src/shell/kv";
import type { SessionStore } from "@/src/shell/session";
import { movePhoneSaves } from "./phoneKept";
import { movePhonePlans } from "./phonePlans";

/**
 * No-account plans and saves move into the account, then the hearts show the account's list. What can't move stays. Only for this
 * account: when it leaves half-way, the rest is neither sent nor put back on the phone for the next person.
 */
export async function moveIn(session: Pick<SessionStore, "accountId">, shared: Client, kv: Kv, userId: string) {
  const api = accountClient(session, shared, userId);
  const still = () => session.accountId() === userId;
  const plans = await movePhonePlans(api, kv, undefined, new Date(), false, still).then((r) => r.moved, () => []);
  const saves = await movePhoneSaves(api, kv, still).catch(() => []);
  if (!still()) return { plans: [], saves: [] };
  if (saves.length > 0) void saveStore.reload(api, userId);
  return { plans, saves };
}
