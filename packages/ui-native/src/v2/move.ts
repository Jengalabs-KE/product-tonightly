// The motion rules for Reanimated (design/MOTION.md): the same springs, times and curve as motion.ts, in a form that
// also works inside a worklet, so nothing here runs on the JavaScript thread while a finger is down.
// Name each shared value in the list after `useAnimatedStyle`: where the app's build step does not run (tests, the
// gallery), only the values in that list are watched.
// Reduce Motion is decided by the kit's own `useReducedMotion` (it knows the app's switch), so Reanimated's own check is off.
import { Easing, ReduceMotion, withSpring, withTiming } from "react-native-reanimated";
import { tokens } from "./tokens";

const ms = (v: string) => Number.parseInt(v, 10);
const T = tokens.motion.duration;
const curve = tokens.motion.easing.standard;
const CURVE = Easing.bezier(curve[0]!, curve[1]!, curve[2]!, curve[3]!);
const SNAPPY = { ...tokens.motion.spring.snappy };
const SMOOTH = { ...tokens.motion.spring.smooth };
const GENTLE = { ...tokens.motion.spring.gentle };
const POP = { ...tokens.motion.spring.pop };

/** Plain numbers: safe to use in a worklet, unlike the whole MOTION object. */
export const FADE_MS = ms(T.reduced);
export const STATE_MS = ms(T.state);

/** The share of its starting energy a leaving thing has when it counts as gone. */
const LEFT = 1e-4;

export type SpringName = "snappy" | "smooth" | "gentle" | "pop";
export type Done = (finished?: boolean) => void;

/**
 * Move to `to` on one of the kit's springs. `velocity` carries on at the finger's speed (points a second).
 * `clamp` is for a thing that leaves the screen: it never passes the end, and counts as there once it is within about
 * 1% of the way, so nothing waits for the last points of a move no one can see.
 */
export function spring(to: number, name: SpringName, velocity = 0, done?: Done, clamp = false): number {
  "worklet";
  const s = name === "snappy" ? SNAPPY : name === "smooth" ? SMOOTH : name === "gentle" ? GENTLE : POP;
  return withSpring(to, { mass: s.mass, stiffness: s.stiffness, damping: s.damping, velocity, overshootClamping: clamp, ...(clamp ? { energyThreshold: LEFT } : null), reduceMotion: ReduceMotion.Never }, done);
}

/** A timed change on the kit's curve: fades and colour. Default: the Reduce Motion fade, 150 ms. */
export function fade(to: number, duration = FADE_MS, done?: Done): number {
  "worklet";
  return withTiming(to, { duration, easing: CURVE, reduceMotion: ReduceMotion.Never }, done);
}

/** Past an edge the finger drags a thing less and less, never more than `limit` points. */
export function rubber(over: number, limit = 60): number {
  "worklet";
  const d = Math.abs(over);
  return Math.sign(over) * ((d * limit) / (d + limit));
}
