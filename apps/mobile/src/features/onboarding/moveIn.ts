import type { Client } from "@tonightly/contracts";
import { saveStore } from "@/src/features/explore/hub/saves";
import { accountClient } from "@/src/shell/api";
import type { Kv } from "@/src/shell/kv";
import type { SessionStore } from "@/src/shell/session";
import { movePhoneSaves, readPhoneSaves, type PhoneSave } from "./phoneKept";
import { movePhonePlans, readPhonePlans } from "./phonePlans";

/** What did not move, as the "Moved" page says it. `unsure`: plans whose answer never came back. */
export interface NotMoved {
  saves: number;
  plans: number;
  unsure: number;
  dropped: PhoneSave[];
}
export const ALL_MOVED: NotMoved = { saves: 0, plans: 0, unsure: 0, dropped: [] };
export const anyNotMoved = (n: NotMoved) => n.saves + n.plans + n.unsure + n.dropped.length > 0;

/**
 * No-account plans and saves move into the account, then the hearts show the account's list. What can't move stays. Only for this
 * account: when it leaves half-way, the rest is neither sent nor put back on the phone for the next person.
 */
export async function moveIn(session: Pick<SessionStore, "accountId">, shared: Client, kv: Kv, userId: string) {
  const api = accountClient(session, shared, userId);
  const still = () => session.accountId() === userId;
  const plans = await movePhonePlans(api, kv, undefined, new Date(), false, still)
    .catch(async () => ({ moved: [], left: await readPhonePlans(kv), unsure: [] }));
  const saves = await movePhoneSaves(api, kv, still).catch(async () => ({ moved: [], stayed: await readPhoneSaves(kv), dropped: [] }));
  if (!still()) return { plans: [], saves: [], notMoved: ALL_MOVED };
  if (saves.moved.length > 0) void saveStore.reload(api, userId);
  const notMoved: NotMoved = { saves: saves.stayed.length, plans: plans.left.length - plans.unsure.length, unsure: plans.unsure.length, dropped: saves.dropped };
  return { plans: plans.moved, saves: saves.moved, notMoved };
}
