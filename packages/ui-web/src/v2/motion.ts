// Motion for the v2 web kit (design fix spec 4 Dec, pdes01, system rules 2, 3 and 11).
// The same names and scale as the phone kit: 120 ms press, 180 ms state, 240 ms move, 300 ms slow,
// 350 ms celebrate, one iOS sheet curve, four springs (here as CSS linear() curves with their time).
// Transform and opacity only. Nothing loops. Under Reduce Motion every move becomes a 150 ms fade.
// In CSS use the --motion-* variables. Which one to use: design/MOTION.md.
import { tokens } from "./tokens";

/** The one way to ask about Reduce Motion (the browser setting, or an override). */
export { useReducedMotion } from "./playParts";

const ms = (v: string) => Number.parseInt(v, 10);
const bezier = (b: readonly number[]) => `cubic-bezier(${b.join(", ")})`;
const spring = (s: { duration: string; easing: string }) => ({ duration: ms(s.duration), easing: s.easing });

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
    snappy: spring(tokens.motion.springCurve.snappy),
    smooth: spring(tokens.motion.springCurve.smooth),
    gentle: spring(tokens.motion.springCurve.gentle),
    pop: spring(tokens.motion.springCurve.pop),
  },
  pressScale: 0.97,
  pressOpacity: 0.85,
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
