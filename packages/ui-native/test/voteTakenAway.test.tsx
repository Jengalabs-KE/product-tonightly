// A vote card taken away in the instant between the release and the screen hearing of it. jsdom has no finger: the pan
// gesture is caught here and driven by hand, and the message from the finger's thread is held back.
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";

type Phase = "onBegin" | "onUpdate" | "onDeactivate" | "onFinalize";
type Config = Partial<Record<Phase, (e?: unknown) => void>>;
const pans: Config[] = [];
vi.mock("react-native-gesture-handler", async (load) => ({
  ...(await load<object>()),
  usePanGesture: (c: Config) => { pans.push(c); return c; },
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));

/** While on, what the finger's thread sends to the screen's thread waits here. */
const wire = vi.hoisted(() => ({ hold: false, waiting: [] as Array<() => void> }));
vi.mock("react-native-worklets", async (load) => {
  const real = await load<{ scheduleOnRN: (f: (...a: unknown[]) => void, ...a: unknown[]) => void }>();
  return {
    ...real,
    scheduleOnRN: (f: (...a: unknown[]) => void, ...a: unknown[]) => {
      if (wire.hold) wire.waiting.push(() => f(...a));
      else real.scheduleOnRN(f, ...a);
    },
  };
});

window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

import { RoundVoteButtons, SwipeCard } from "../src/index";
import { ThemeProvider } from "../src/v2";

it("still sends the vote once, and the round buttons keep working for that place", async () => {
  const swiped = vi.fn();
  const tapped = vi.fn();
  const at = (shown: boolean) => (
    <ThemeProvider theme="light">
      {shown ? <SwipeCard name="Lantern House" meta="Bar" art="rooftop" reasons={[]} width={300} onVote={swiped} /> : null}
      <RoundVoteButtons placeName="Lantern House" onVote={tapped} />
    </ThemeProvider>
  );
  const { rerender } = render(at(true));
  const pan = pans.at(-1)!;
  await act(async () => { pan.onBegin!(); pan.onUpdate!({ translationX: 120 }); });
  wire.hold = true;
  await act(async () => { pan.onDeactivate!({ velocityX: 0, canceled: false }); pan.onFinalize!(); });
  wire.hold = false;
  rerender(at(false));
  await act(async () => { wire.waiting.splice(0).forEach((f) => f()); });
  await act(() => new Promise<void>((r) => setTimeout(r, 500)));
  expect(swiped.mock.calls).toEqual([["in"]]);
  fireEvent.click(screen.getByRole("button", { name: "Pass on Lantern House" }));
  expect(tapped.mock.calls).toEqual([["pass"]]);
});
