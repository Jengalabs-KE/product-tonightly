// Tap sizes for the Explore parts (README, Accessibility: primary buttons 52, controls 40 or more,
// small buttons, chips and icon buttons get hitSlop to 44).

/** The smallest tap target, in points. */
export const TAP_MIN = 44;

/** hitSlop that grows a control of `visible` points tall to at least TAP_MIN. */
export function slopFor(visible: number): { top: number; bottom: number } {
  const pad = Math.max(0, Math.ceil((TAP_MIN - visible) / 2));
  return { top: pad, bottom: pad };
}
