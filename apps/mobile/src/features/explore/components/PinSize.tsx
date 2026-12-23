import { useReducedMotion } from "@tonightly/ui-native/v2";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { springTo } from "@/src/ui/motion";

/** A map pin that changes size grows or shrinks into it on a spring (M3-12). Reduce Motion: it is there at once. */
export function PinSize({ size, children }: { size: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const last = useRef(size);
  useLayoutEffect(() => {
    if (last.current === size) return;
    const from = last.current / size;
    last.current = size;
    if (reduced) return;
    scale.set(from);
    scale.set(springTo(1, "snappy"));
  }, [size, reduced, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }), [scale]);
  return <Animated.View style={animated}>{children}</Animated.View>;
}
