import { MOTION, OfflineBar, tokens, useReducedMotion } from "@tonightly/ui-native/v2";
import { useNetworkState } from "expo-network";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fadeTo, springTo } from "@/src/ui/motion";
import { offlineLine } from "./savedAt";

/** True while the phone has no internet. */
export function useOffline(): boolean {
  const net = useNetworkState();
  return net.isConnected === false || net.isInternetReachable === false;
}

/**
 * Shown above every screen while the phone has no internet: the kit's offline bar, "You're offline. Showing what was
 * saved at 6:12pm." (the time of the last answer from the API; left out when there is none) with Retry.
 *
 * It opens on `smooth` from the height of the safe area, which the page had anyway, and closes the same way over `state`
 * (`leaving`), so the page under it slides instead of jumping. This is the one place that animates a height: an overlay
 * would cover a Back or Skip button. Reduce Motion: it takes its room at once and fades.
 */
export function OfflineBanner({ offline, leaving = false, savedAt = null, onRetry }: { offline: boolean; leaving?: boolean; savedAt?: Date | null; onRetry?: () => void }) {
  if (!offline) return null;
  return <Strip leaving={leaving} text={offlineLine(savedAt)} onRetry={onRetry} />;
}

function Strip({ leaving, text, onRetry }: { leaving: boolean; text: string; onRetry?: () => void }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [full, setFull] = useState<number | null>(null);
  const open = useSharedValue(0);
  const seen = useSharedValue(0);
  const ready = full !== null;
  useEffect(() => {
    if (!ready) return;
    const to = leaving ? 0 : 1;
    if (reduced) {
      open.set(1);
      seen.set(fadeTo(to, MOTION.reduced));
    } else {
      open.set(leaving ? fadeTo(0, MOTION.state) : springTo(1, "smooth"));
      seen.set(fadeTo(to, MOTION.state));
    }
  }, [leaving, ready, reduced, open, seen]);
  const closed = insets.top;
  const height = full ?? closed;
  const room = useAnimatedStyle(() => ({ height: closed + (height - closed) * open.get(), opacity: seen.get() }), [closed, height, open, seen]);
  return (
    <Animated.View testID="offline-banner" aria-hidden={leaving || undefined} pointerEvents={leaving ? "none" : "auto"} style={[{ overflow: "hidden" }, room]}>
      <View onLayout={(e) => setFull(e.nativeEvent.layout.height)}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: insets.top + tokens.space[2], paddingBottom: tokens.space[1] }}>
        <OfflineBar text={text} onRetry={onRetry} />
      </View>
    </Animated.View>
  );
}
