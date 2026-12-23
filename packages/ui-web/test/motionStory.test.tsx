// The "Motion" gallery shows what the web plays: the times of design/MOTION.md, not copies of its own.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MotionStory, MOTION_ROWS } from "../src/v2/motionStory";
import { MOTION } from "../src/v2/motion";

const row = (name: string) => MOTION_ROWS.find((r) => r.name === name)!;

/** Presses Replay and returns the options of each demo's animation, by row name. */
function replay(linear: boolean) {
  vi.stubGlobal("CSS", { supports: () => linear });
  const played: KeyframeAnimationOptions[] = [];
  HTMLElement.prototype.animate = vi.fn((_f, o) => (played.push(o as KeyframeAnimationOptions), {} as Animation));
  render(<MotionStory reduceMotion={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Replay" }));
  return Object.fromEntries(MOTION_ROWS.map((r, i) => [r.name, played[i]!]));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
});

describe("motion gallery", () => {
  it.each(["snappy", "smooth", "gentle", "pop"] as const)("spring.%s shows and plays the kit's own curve and time", (name) => {
    const { duration, easing } = MOTION.spring[name];
    expect(row(`spring.${name}`)).toMatchObject({ duration, easing });
    expect(row(`spring.${name}`).value).toContain(`${duration}ms`);
  });
  it("lists the two longer times", () => {
    expect(row("duration.slow")).toMatchObject({ duration: MOTION.slow, value: "300ms" });
    expect(row("duration.celebrate")).toMatchObject({ duration: MOTION.celebrate, value: "350ms" });
  });
  it("without linear() it still moves, on the plain curves, where the browser would have thrown", () => {
    const played = replay(false);
    expect(played["spring.gentle"]).toMatchObject({ easing: MOTION.curve, duration: MOTION.spring.gentle.duration });
    expect(played["spring.pop"]).toMatchObject({ easing: MOTION.popCurve });
  });
  it("with linear() it plays the spring", () => {
    expect(replay(true)["spring.smooth"]).toMatchObject({ easing: MOTION.spring.smooth.easing });
  });
});
