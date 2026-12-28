import { render } from "@testing-library/react";

/**
 * Call it after waiting for something to be drawn and before touching it. A drawn button answers a touch only once its
 * effects have run, which is a turn after the draw: on a busy machine a test can see the button, or see it turned on,
 * and touch it too early, and the touch is lost. React runs the effects still waiting before it draws again, so a small
 * draw here runs them now, with no waiting on the clock.
 */
export function wired(): void {
  render(<></>).unmount();
}
