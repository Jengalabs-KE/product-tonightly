// Where a dragged thing goes when the finger lets go. Plain maths, safe in a worklet, tested on its own.
// Each looks a little ahead of the finger, so a quick flick counts as much as a long drag.

/** How far ahead to look, in seconds. */
const AHEAD = 0.15;

/** A sheet: the nearest of its resting places (distance of its top edge from the top), or `closed`. */
export function sheetRest(y: number, velocity: number, rests: readonly number[], closed: number): number {
  "worklet";
  const aim = y + velocity * AHEAD;
  let best = closed;
  for (const r of rests) if (Math.abs(r - aim) < Math.abs(best - aim)) best = r;
  return best;
}

/** The part of the card's width a finger must pass to vote. */
export const VOTE_LINE = 0.3;
const FLICK = 600;

/** Which side of the line the card is on: 1 In, -1 Pass, 0 neither. */
export function voteSide(x: number, width: number): -1 | 0 | 1 {
  "worklet";
  const line = width * VOTE_LINE;
  return x > line ? 1 : x < -line ? -1 : 0;
}

/** The vote on release: past the line and not moving back, or a quick flick the same way. */
export function voteOnRelease(x: number, velocity: number, width: number): -1 | 0 | 1 {
  "worklet";
  const dir = x > 0 ? 1 : x < 0 ? -1 : 0;
  if (dir === 0 || velocity * dir < -FLICK) return 0;
  if (voteSide(x, width) !== 0) return dir;
  return velocity * dir > FLICK && Math.abs(x) > width * 0.08 ? dir : 0;
}

/** A swipe row: shut (0), open on its buttons (1), or run the first action (2). `x` is how far it is pulled, positive. */
export function rowOnRelease(x: number, velocity: number, open: number, full: number): 0 | 1 | 2 {
  "worklet";
  if (x >= full && velocity > -FLICK) return 2;
  return x + velocity * AHEAD > open / 2 ? 1 : 0;
}
