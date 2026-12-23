/**
 * Tabs inside a place or event page swap with a 150 ms fade (design/MOTION.md). The tab bar is outside it and stays
 * still. Opacity only, so Reduce Motion gets the same. The first tab shown does not fade.
 */
import { useLayoutEffect, useRef } from "react";
import { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { MOTION } from "@/src/ui";
import { fadeTo } from "@/src/ui/motion";

/** One style for everything a tab shows: put it on each `Animated.View` that holds tab content. */
export function useTabFade(tab: string) {
  const seen = useSharedValue(1);
  const last = useRef(tab);
  useLayoutEffect(() => {
    if (last.current === tab) return;
    last.current = tab;
    seen.set(0);
    seen.set(fadeTo(1, MOTION.reduced));
  }, [tab, seen]);
  return useAnimatedStyle(() => ({ opacity: seen.get() }), [seen]);
}
