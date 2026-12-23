import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { readTap, type NotificationTap } from "./links";

/**
 * Android channels the notify service sends on (services/notify: `plans` for plan updates,
 * `ideas` for alerts). Creating them needs no permission; asking for push is B14's, with the
 * C-NOT wording, when someone creates or joins a Plan.
 */
export async function setupNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("plans", {
    name: "Plan updates",
    description: "Votes, the decision, bookings and reminders for your plans.",
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync("ideas", {
    name: "Ideas and alerts",
    description: "New places, events you might like and ideas for the weekend.",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/**
 * When a session ends here: alerts already set, and those still showing, were the last person's. The phone also stops
 * taking pushes until someone who allows them registers it again (plan/ui/NotifyAsk), because the server still has it
 * under the old account. Each is best effort.
 */
export async function clearAlerts(): Promise<void> {
  await Promise.allSettled([
    (async () => Notifications.cancelAllScheduledNotificationsAsync())(),
    (async () => Notifications.dismissAllNotificationsAsync())(),
    (async () => Notifications.unregisterForNotificationsAsync())(),
  ]);
}

/** Calls `onTap` once for each tapped notification, including the one that opened the app. */
export function useNotificationTaps(onTap: (tap: NotificationTap) => void): void {
  const last = Notifications.useLastNotificationResponse();
  const seen = useRef<string | null>(null);
  const cb = useRef(onTap);
  useEffect(() => {
    cb.current = onTap;
  });
  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const key = last.notification.request.identifier;
    if (seen.current === key) return;
    seen.current = key;
    cb.current(readTap(last.notification.request.content.data));
  }, [last]);
}
