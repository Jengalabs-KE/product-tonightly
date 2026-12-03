// Motion for the v2 web kit (design fix spec 4 Dec, pdes01, system rules 2, 3 and 11).
// The same scale as the phone kit: 120 ms press, 180 ms state, 240 ms move, one iOS sheet curve.
// Transform and opacity only. Nothing loops. Under Reduce Motion every move becomes a 150 ms fade.
import { useEffect, useState } from "react";
import { tokens } from "./tokens";

const ms = (v: string) => Number.parseInt(v, 10);
const bezier = (b: readonly number[]) => `cubic-bezier(${b.join(", ")})`;

export const MOTION = {
  press: ms(tokens.motion.duration.press),
  state: ms(tokens.motion.duration.state),
  move: ms(tokens.motion.duration.move),
  reduced: ms(tokens.motion.duration.reduced),
  /** The iOS sheet curve, for every timed animation in and out. */
  curve: bezier(tokens.motion.easing.standard),
  /** One-shot joy only (a vote, a reaction, a Stamp, It's on). Never on money or booking screens. */
  popCurve: bezier(tokens.motion.easing.pop),
  pressScale: 0.97,
  pressOpacity: 0.85,
  rise: 8,
  /** A button waits this long before it shows a spinner. */
  spinnerDelay: 300,
} as const;

/** True once `delay` ms have passed while `active` stays true (the button spinner waits 300 ms). */
export function useDelayed(active: boolean, delay: number = MOTION.spinnerDelay) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) { setShown(false); return; }
    const t = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(t);
  }, [active, delay]);
  return active && shown;
}
