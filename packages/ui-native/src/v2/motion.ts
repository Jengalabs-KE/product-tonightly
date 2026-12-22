// Motion for the v2 kit (design fix spec 4 Dec, pdes01, system rules 2, 3 and 11).
// One scale: 120 ms press, 180 ms state, 240 ms move, 300 ms slow, 350 ms celebrate, one iOS sheet curve, four springs.
// Transform and opacity only. Nothing loops. Under Reduce Motion every move becomes a 150 ms fade.
// The web kit's motion.ts has the same names from the same tokens. Which one to use: design/MOTION.md.
import { useEffect, useRef } from "react";
import { Animated, Easing, type ViewStyle } from "react-native";

/** A style object whose values may be animated (the kit passes it to an Animated.View). */
export type AnimatedStyle = Animated.AnimatedProps<{ style: ViewStyle }>["style"];
import { useReducedMotion } from "./playParts";
import { tokens } from "./tokens";

/** The one way to ask about Reduce Motion (the phone's setting or the app's own switch). */
export { useReducedMotion, ReduceMotionProvider } from "./playParts";

const ms = (v: string) => Number.parseInt(v, 10);
const bezier = (b: readonly number[]) => Easing.bezier(b[0]!, b[1]!, b[2]!, b[3]!);

export const MOTION = {
  press: ms(tokens.motion.duration.press),
  state: ms(tokens.motion.duration.state),
  move: ms(tokens.motion.duration.move),
  reduced: ms(tokens.motion.duration.reduced),
  /** A big move the eye must follow (a card growing into its page). */
  slow: ms(tokens.motion.duration.slow),
  /** The one-shot big moment. The longest time in the app. */
  celebrate: ms(tokens.motion.duration.celebrate),
  /** The iOS sheet curve, for every timed animation in and out. */
  curve: bezier(tokens.motion.easing.standard),
  /** One-shot joy only (a vote, a reaction, a Stamp, It's on). Never on money or booking screens. */
  popCurve: bezier(tokens.motion.easing.pop),
  /** snappy: under the finger. smooth: content landing. gentle: sheets and navigation. pop: one-shot joy. */
  spring: {
    snappy: { ...tokens.motion.spring.snappy },
    smooth: { ...tokens.motion.spring.smooth },
    gentle: { ...tokens.motion.spring.gentle },
    pop: { ...tokens.motion.spring.pop },
  },
  /** Press feedback values. */
  pressScale: 0.97,
  pressOpacity: 0.85,
  /** How far an appearing thing rises. */
  rise: 8,
  /** A button waits this long before it shows a spinner. */
  spinnerDelay: 300,
  /**
   * The Reduce Motion rule, the same in both kits: nothing moves, it becomes a 150 ms fade.
   * `const m = MOTION.rule(useReducedMotion(), MOTION.move)`: move only when `m.moves`, and take `m.duration`.
   */
  rule: (reduced: boolean, duration: number): { moves: boolean; duration: number } =>
    reduced ? { moves: false, duration: ms(tokens.motion.duration.reduced) } : { moves: true, duration },
} as const;

/** Run a timing on the native driver with the kit curve. */
export function timing(value: Animated.Value, toValue: number, duration: number, easing = MOTION.curve) {
  return Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });
}

/**
 * Press feedback for anything tappable: scale 0.97 and opacity 0.85 in 120 ms, back in 180 ms.
 * `row`: a grouped-list row keeps its size and shows a highlight instead (the caller paints it from `pressed`).
 * Reduce Motion keeps the opacity change and drops the scale.
 */
export function usePress({ row = false, reduceMotion }: { row?: boolean; reduceMotion?: boolean } = {}) {
  const reduced = useReducedMotion(reduceMotion);
  const v = useRef(new Animated.Value(0)).current;
  const onPressIn = () => timing(v, 1, MOTION.press).start();
  const onPressOut = () => timing(v, 0, MOTION.state).start();
  const style: AnimatedStyle = row
    ? {}
    : {
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, MOTION.pressOpacity] }),
        transform: reduced ? [] : [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, MOTION.pressScale] }) }],
      };
  return { onPressIn, onPressOut, style, pressed: v };
}

/**
 * Fade in and rise 8 px when `visible` turns true (180 ms in place, 240 ms for something that moves in).
 * Space for the thing is reserved by the caller; this never animates size. Reduce Motion: a 150 ms fade.
 */
export function useAppear(visible = true, { duration = MOTION.state, reduceMotion }: { duration?: number; reduceMotion?: boolean } = {}) {
  const reduced = useReducedMotion(reduceMotion);
  const v = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    const anim = timing(v, visible ? 1 : 0, reduced ? MOTION.reduced : visible ? duration : MOTION.state);
    anim.start();
    return () => anim.stop();
  }, [visible, duration, reduced, v]);
  const style: AnimatedStyle = {
    opacity: v,
    transform: reduced ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [MOTION.rise, 0] }) }],
  };
  return style;
}

/**
 * A number that changed rolls in: rises 6 px and fades in, 180 ms. Not on the first render.
 * Reduce Motion: a 150 ms fade.
 */
export function useRoll(value: unknown, { reduceMotion }: { reduceMotion?: boolean } = {}) {
  const reduced = useReducedMotion(reduceMotion);
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    v.setValue(0);
    const anim = timing(v, 1, reduced ? MOTION.reduced : MOTION.state);
    anim.start();
    return () => anim.stop();
  }, [value, reduced, v]);
  const style: AnimatedStyle = {
    opacity: v,
    transform: reduced ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
  };
  return style;
}

/** True once `delay` ms have passed while `active` stays true (the button spinner waits 300 ms). Shared with the v1 Button. */
export { useDelayed } from "../lib/delayed";
