// The web preview has no push. Same exports as notifications.ts.
import type { NotificationTap } from "./links";

export async function setupNotificationChannels(): Promise<void> {}

/** Nothing is scheduled in the web preview. */
export async function clearAlerts(): Promise<void> {}

export async function unregisterPush(): Promise<void> {}
export async function pushAllowed(): Promise<boolean> {
  return false;
}
export async function pushToken(): Promise<string | null> {
  return null;
}

export function useNotificationTaps(_onTap: (tap: NotificationTap) => void): void {}
