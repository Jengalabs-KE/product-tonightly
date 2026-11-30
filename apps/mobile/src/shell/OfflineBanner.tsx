import { Notice } from "@tonightly/ui-native";
import { useNetworkState } from "expo-network";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Shown over every screen while the phone has no internet. Brand copy (brand/BRAND.md, offline). */
export function OfflineBanner() {
  const net = useNetworkState();
  const insets = useSafeAreaInsets();
  const offline = net.isConnected === false || net.isInternetReachable === false;
  if (!offline) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 6, left: 12, right: 12, zIndex: 10 }} testID="offline-banner">
      <Notice tone="warning" icon="wifi-slash">
        You're offline. Your answers are kept and will send when you're back online.
      </Notice>
    </View>
  );
}
