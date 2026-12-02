import { useNetworkState } from "expo-network";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Notice, space } from "./ui";

/** True while the phone has no internet. */
export function useOffline(): boolean {
  const net = useNetworkState();
  return net.isConnected === false || net.isInternetReachable === false;
}

/** Shown above every screen while the phone has no internet. Brand copy (brand/BRAND.md, offline). */
export function OfflineBanner({ offline }: { offline: boolean }) {
  const insets = useSafeAreaInsets();
  if (!offline) return null;
  return (
    // In the layout flow above the screens, so it never covers a Back or Skip button.
    <View pointerEvents="none" style={{ paddingTop: insets.top + space[2], paddingHorizontal: space[3], paddingBottom: space[1] }} testID="offline-banner">
      <Notice tone="warning" icon="wifi-slash">
        You're offline. Some things won't load or save until you're back online.
      </Notice>
    </View>
  );
}
