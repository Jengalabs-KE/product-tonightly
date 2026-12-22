// Where a dragged thing goes when the finger lets go. Plain maths, safe in a worklet, tested on its own.
// A sheet and a swipe row look a little ahead of the finger, so a quick flick counts as much as a long drag.
// A vote does not: only a card let go past the line votes.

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

/** The vote on release: past the line and not being flicked back. A flick short of the line is no vote. */
export function voteOnRelease(x: number, velocity: number, width: number): -1 | 0 | 1 {
  "worklet";
  const side = voteSide(x, width);
  return side !== 0 && velocity * side >= -FLICK ? side : 0;
}
/** A swipe row: shut (0), open on its buttons (1), or run the first action (2). `x` is how far it is pulled, positive. */
export function rowOnRelease(x: number, velocity: number, open: number, full: number): 0 | 1 | 2 {
  "worklet";
  if (x >= full && velocity > -FLICK) return 2;
  return x + velocity * AHEAD > open / 2 ? 1 : 0;
}
