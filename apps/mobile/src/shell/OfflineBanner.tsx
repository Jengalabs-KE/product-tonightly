<<<<<<< HEAD
import { useNetworkState } from "expo-network";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Notice, space } from "./ui";
=======
import { OfflineBar, tokens } from "@tonightly/ui-native/v2";
import { useNetworkState } from "expo-network";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { offlineLine } from "./savedAt";
>>>>>>> origin/main

/** True while the phone has no internet. */
export function useOffline(): boolean {
  const net = useNetworkState();
  return net.isConnected === false || net.isInternetReachable === false;
}

/**
 * Shown above every screen while the phone has no internet: the kit's offline bar, "You're offline. Showing what was
 * saved at 6:12pm." (the time of the last answer from the API; left out when there is none) with Retry.
 */
export function OfflineBanner({ offline, savedAt = null, onRetry }: { offline: boolean; savedAt?: Date | null; onRetry?: () => void }) {
  const insets = useSafeAreaInsets();
  if (!offline) return null;
  return (
    // In the layout flow above the screens, so it never covers a Back or Skip button.
<<<<<<< HEAD
    <View pointerEvents="none" style={{ paddingTop: insets.top + space[2], paddingHorizontal: space[3], paddingBottom: space[1] }} testID="offline-banner">
      <Notice tone="warning" icon="wifi-slash">
        You're offline. Some things won't load or save until you're back online.
      </Notice>
=======
    <View style={{ paddingTop: insets.top + tokens.space[2], paddingBottom: tokens.space[1] }} testID="offline-banner">
      <OfflineBar text={offlineLine(savedAt)} onRetry={onRetry} />
>>>>>>> origin/main
    </View>
  );
}
