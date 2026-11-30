// The web preview has no push. Same exports as notifications.ts.
import type { NotificationTap } from "./links";

export async function setupNotificationChannels(): Promise<void> {}

export function useNotificationTaps(_onTap: (tap: NotificationTap) => void): void {}
