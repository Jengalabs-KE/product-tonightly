// Carrying on at the finger's speed (design/MOTION.md, "Vote card, sheet"). A CSS curve always starts from
// rest, so after a drag the move is worked out here from where the finger let go and how fast it was going,
// and played as plain keyframes. That also works in browsers without linear().

/** The spring numbers of brand/v2/tokens.json, kept here so the first kit need not load the v2 tokens. test/drag.test.tsx checks they match. */
export const SPRINGS = {
  smooth: { damping: 39, stiffness: 380, mass: 1 },
  gentle: { damping: 42, stiffness: 440, mass: 1 },
} as const;

/** The longest any move takes, and the Reduce Motion fade (MOTION.celebrate and MOTION.reduced). */
export const LONGEST = 350;
export const FADE = 150;
const FRAME = 1000 / 60;

export type SpringPath = { points: number[]; duration: number };

/**
 * From `from` to `to` (px), starting at `velocity` (px per ms): one point per frame, evenly spaced, the last
 * one exactly `to`. Stops when it rests within half a pixel, and never takes longer than 350 ms.
 */
export function springPath(from: number, to: number, velocity: number, spring: { damping: number; stiffness: number; mass: number }): SpringPath {
  const points = [from];
  let x = from - to;
  let v = velocity * 1000;
  for (let ms = 1; ms <= LONGEST; ms += 1) {
    v += ((-spring.stiffness * x - spring.damping * v) / spring.mass) * 0.001;
    x += v * 0.001;
    if (ms >= points.length * FRAME) points.push(to + x);
    if (Math.abs(x) < 0.5 && Math.abs(v) < 20) break;
  }
  // What is left at the end is shared over the whole way, so the last frame does not jump.
  const left = points[points.length - 1]! - to;
  const n = points.length - 1;
  if (n < 1) return { points: [from, to], duration: Math.round(FRAME) };
  return { points: points.map((p, i) => (i === n ? to : p - left * (i / n) ** 2)), duration: Math.min(LONGEST, Math.round(n * FRAME)) };
}

type Sample = { at: number; pos: number };

/** The finger's speed in px per ms, from its last 80 ms. A finger that has stopped has none. */
export class Speed {
  private samples: Sample[] = [];
  add(pos: number, at: number) {
    this.samples = [...this.samples.filter((s) => at - s.at <= 80), { at, pos }];
  }
  read(now: number): number {
    const s = this.samples.filter((x) => now - x.at <= 80);
    const a = s[0];
    const b = s[s.length - 1];
    return a && b && b.at > a.at ? (b.pos - a.pos) / (b.at - a.at) : 0;
  }
}

/** Reduce Motion right now. Read when a move starts, not while drawing. */
export function prefersStill(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Whether this browser can play the moves. Without it everything still works, with no motion. */
export const canAnimate = (el: Element | null): el is HTMLElement => !!el && typeof el.animate === "function";
