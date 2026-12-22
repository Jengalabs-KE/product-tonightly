/**
 * The app's Reanimated helpers: the kit's own numbers (`MOTION`, design/MOTION.md) run on the UI thread.
 * Springs follow the phone's Reduce Motion by themselves; fades always run, because a fade is what Reduce Motion gets.
 */
import { MOTION, tokens, useReducedMotion } from "@tonightly/ui-native/v2";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { StyleProp, ViewProps, ViewStyle } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";

const [x1, y1, x2, y2] = tokens.motion.easing.standard;
/** The kit's one curve, as Reanimated wants it. */
const curve = Easing.bezier(x1, y1, x2, y2);

/** A timed fade on the kit curve. It runs under Reduce Motion too: use it for opacity and colour, never for movement. */
export function fadeTo(to: number, ms: number) {
  return withTiming(to, { duration: ms, easing: curve, reduceMotion: ReduceMotion.Never });
}

/** A movement on one of the kit's springs. */
export function springTo(to: number, spring: keyof typeof MOTION.spring) {
  return withSpring(to, MOTION.spring[spring]);
}

/**
 * Fades its children in and lets them rise into place (`smooth`); `leaving` fades them out over `state`.
 * Reduce Motion: a 150 ms fade both ways, nothing moves. Only opacity and transform change, so nothing else shifts.
 */
export function Appear({ children, leaving = false, rise = MOTION.rise, style, testID, pointerEvents }: { children: ReactNode; leaving?: boolean; rise?: number; style?: StyleProp<ViewStyle>; testID?: string; pointerEvents?: ViewProps["pointerEvents"] }) {
  const reduced = useReducedMotion();
  const seen = useSharedValue(0);
  const up = useSharedValue(0);
  useEffect(() => {
    const to = leaving ? 0 : 1;
    seen.set(fadeTo(to, reduced ? MOTION.reduced : MOTION.state));
    up.set(reduced ? 1 : leaving ? fadeTo(0, MOTION.state) : springTo(1, "smooth"));
  }, [leaving, reduced, seen, up]);
  const moving = useAnimatedStyle(() => ({ opacity: seen.get(), transform: [{ translateY: (1 - up.get()) * rise }] }), [seen, up, rise]);
  return <Animated.View testID={testID} pointerEvents={pointerEvents} style={[style, moving]}>{children}</Animated.View>;
}

/** Keeps the last thing for as long as its way out takes, so it can leave instead of vanish. */
export function useLeaving<T>(value: T | null | undefined): { shown: T | null; leaving: boolean } {
  const [shown, setShown] = useState<T | null>(value ?? null);
  if (value && value !== shown) setShown(value);
  const leaving = !value && shown !== null;
  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(() => setShown(null), MOTION.state);
    return () => clearTimeout(t);
  }, [leaving]);
  return { shown: value ?? shown, leaving };
}

/**
 * Where a switch or segment thumb is: it slides to `at` on `snappy`. Reduce Motion: it is there at once and fades in.
 * `on` runs 0 to 1 with it, for the track's colour.
 */
export function useThumb(at: number) {
  const reduced = useReducedMotion();
  const place = useSharedValue(at);
  const seen = useSharedValue(1);
  const tone = useSharedValue(at);
  const last = useRef(at);
  useEffect(() => {
    if (last.current === at) return;
    const from = last.current;
    last.current = at;
    tone.set(fadeTo(at, reduced ? MOTION.reduced : MOTION.press));
    if (reduced || from < 0) {
      place.set(at);
      seen.set(0);
      seen.set(fadeTo(1, MOTION.reduced));
    } else {
      place.set(springTo(at, "snappy"));
    }
  }, [at, reduced, place, seen, tone]);
  return { place, seen, tone };
}
