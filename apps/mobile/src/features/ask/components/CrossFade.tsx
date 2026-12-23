import { MOTION, useReducedMotion } from "@tonightly/ui-native/v2";
import { useEffect, useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { fadeTo } from "@/src/ui/motion";

function Layer({ on, from, top, children }: { on: boolean; from: number; top: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const seen = useSharedValue(from);
  useEffect(() => {
    seen.set(fadeTo(on ? 1 : 0, reduced ? MOTION.reduced : MOTION.state));
  }, [on, reduced, seen]);
  const fade = useAnimatedStyle(() => ({ opacity: seen.get() }), [seen]);
  return (
    <Animated.View
      // The one on its way out sits over the new one and takes no touch and no screen-reader focus.
      pointerEvents={on ? "auto" : "none"}
      aria-hidden={on ? undefined : true}
      importantForAccessibility={on ? "auto" : "no-hide-descendants"}
      style={[top ? { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, justifyContent: "center" } : null, fade]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Swaps one of a few shapes for another in the same box: the old one fades out over the new one as it fades in.
 * Opacity only, so it is the same under Reduce Motion, just 150 ms. The box keeps at least `style.minHeight`, so give
 * it the tallest shape's height and nothing under it moves.
 */
export function CrossFade<K extends string>({ show, layers, style }: { show: K; layers: Record<K, ReactNode>; style?: StyleProp<ViewStyle> }) {
  const [state, setState] = useState<{ show: K; leaving: K | null; swapped: boolean }>({ show, leaving: null, swapped: false });
  if (state.show !== show) setState({ show, leaving: state.show, swapped: true });
  const leaving = state.leaving !== show ? state.leaving : null;
  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(() => setState((s) => ({ ...s, leaving: null })), MOTION.state);
    return () => clearTimeout(t);
  }, [leaving, show]);
  return (
    <View style={[{ justifyContent: "center" }, style]}>
      {/* What is there when the screen opens is simply there; only a swap fades. */}
      <Layer key={show} on from={state.swapped ? 0 : 1} top={false}>{layers[show]}</Layer>
      {leaving ? <Layer key={leaving} on={false} from={1} top>{layers[leaving]}</Layer> : null}
    </View>
  );
}
