/**
 * This phone's part of plan notifications, for Settings: whether it lets Plansy send them, and asking it
 * to. The account's yes (C-NOT) is separate; the server sends nothing without both.
 */
import type { Client } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";
import { pushAllowed } from "@/src/shell/notifications";
import { registerPush } from "@/src/shell/push";
import { phonePush, type PushPermission } from "../plan/ui/NotifyAsk";

export interface PushSwitch extends PushPermission {
  /** The phone allows them already. Never asks. */
  allowed(): Promise<boolean>;
}

export const phonePushSwitch: PushSwitch = { allowed: pushAllowed, request: phonePush.request };

/** Asks the phone (only after our own yes) and puts this phone on the account's list. */
export async function turnOnPush(d: { api: Client; kv: Kv; userId: string | null }, push: PushPermission): Promise<void> {
  const token = await push.request();
  if (token) await registerPush(d.api, d.kv, d.userId, token).catch(() => undefined);
}
