// The web preview has no push. Same exports as notifications.ts.
import type { NotificationTap } from "./links";

export async function setupNotificationChannels(): Promise<void> {}

/** Nothing is scheduled in the web preview. */
export async function clearAlerts(): Promise<void> {}

export function useNotificationTaps(_onTap: (tap: NotificationTap) => void): void {}
