/** The plans whose "reminder limit" sheet this account has already seen on this phone: shown once per plan. */
import type { Kv } from "@/src/shell/kv";

/** One list per account, so it can go at sign-out (shell/phoneKeys.ts). */
export const remindSheetKey = (userId: string) => `tonightly.plan.remind-sheet.${userId}`;
const MAX = 50;

async function read(kv: Kv, userId: string): Promise<string[]> {
  try {
    const v = JSON.parse((await kv.get(remindSheetKey(userId))) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function remindSheetSeen(kv: Kv, userId: string, planId: string): Promise<boolean> {
  return (await read(kv, userId)).includes(planId);
}

export async function markRemindSheetSeen(kv: Kv, userId: string, planId: string): Promise<void> {
  const seen = (await read(kv, userId)).filter((x) => x !== planId);
  await kv.set(remindSheetKey(userId), JSON.stringify([...seen, planId].slice(-MAX))).catch(() => undefined);
}
