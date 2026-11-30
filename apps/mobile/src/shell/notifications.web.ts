// The web preview has no push. Same exports as notifications.ts.
import { pathFromLink } from "./links";

export async function setupNotificationChannels(): Promise<void> {}

export interface NotificationTap {
  path: string | null;
  notificationId: string | null;
}

export function readTap(data: unknown): NotificationTap {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const id = typeof d.notificationId === "string" && /^[0-9a-f-]{36}$/i.test(d.notificationId) ? d.notificationId : null;
  return { path: pathFromLink(d.url), notificationId: id };
}

export function useNotificationTaps(_onTap: (tap: NotificationTap) => void): void {}
