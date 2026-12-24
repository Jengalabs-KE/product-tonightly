/**
 * This phone's part of plan notifications, for Settings: whether it lets Plansy send them, and asking it
 * to. The account's yes (C-NOT) is separate; the server sends nothing without both.
 */
import type { Client } from "@tonightly/contracts";
import { accountClient } from "@/src/shell/api";
import type { Kv } from "@/src/shell/kv";
import { pushAllowed } from "@/src/shell/notifications";
import { registerPush } from "@/src/shell/push";
import type { SessionStore } from "@/src/shell/session";
import { phonePush, type PushPermission } from "../plan/ui/NotifyAsk";

export interface PushSwitch extends PushPermission {
  /** The phone allows them already. Never asks. */
  allowed(): Promise<boolean>;
}

export const phonePushSwitch: PushSwitch = { allowed: pushAllowed, request: phonePush.request };

/** "on": this phone is on the account's list. "no_address": the phone gave no push address. "not_listed": it has one, and the list did not take it. */
export type PushResult = "on" | "no_address" | "not_listed";

/**
 * Asks the phone (only after our own yes) and puts this phone on the account's list. `userId` is the account that asked:
 * once somebody else is signed in, the phone is not asked and nothing is sent.
 */
export async function turnOnPush(d: { api: Client; session: Pick<SessionStore, "accountId">; kv: Kv; userId: string }, push: PushPermission): Promise<PushResult> {
  if (d.session.accountId() !== d.userId) return "not_listed";
  const token = await push.request();
  if (!token) return "no_address";
  const listed = await registerPush(accountClient(d.session, d.api, d.userId), d.kv, d.userId, token).catch(() => false);
  return listed ? "on" : "not_listed";
}
