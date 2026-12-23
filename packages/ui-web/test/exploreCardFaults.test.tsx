// The Explore card faults of review "pui03 round 1" (row pkcard-p1). One group per row. Fixtures are made up.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { ExploreCard, ThemeProvider, type ExploreCardProps } from "../src/v2";

const base: ExploreCardProps = { kind: "place", title: "Lantern House", meta: "Rooftop grill · Westlands", photo: null };
const card = (props: Partial<ExploreCardProps>) => (
  <ThemeProvider theme="light"><ExploreCard {...base} {...props} /></ThemeProvider>
);
const pickNotForMe = () => {
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not for me" }));
};
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const undoButton = () => screen.queryByRole("button", { name: /^Undo/ });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("#1 a card reused for another item", () => {
  const cases: Array<[string, Partial<ExploreCardProps>, Partial<ExploreCardProps>]> = [
    ["by itemId", { itemId: "a" }, { itemId: "b" }],
    ["by kind and title, with no itemId", {}, { title: "Mango Yard" }],
  ];
  for (const [name, one, two] of cases) {
    it(`${name}: the old item is told at once with its own callback, and the new one shows`, () => {
      vi.useFakeTimers();
      const first = vi.fn(), second = vi.fn();
      const view = render(card({ ...one, onNotForMe: first }));
      pickNotForMe();
      wait(1000);
      view.rerender(card({ ...two, onNotForMe: second }));
      expect(first).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Hidden.")).toBeNull();
      wait(60_000);
      view.unmount();
      expect(first).toHaveBeenCalledTimes(1);
      expect(second).not.toHaveBeenCalled();
    });
  }

  it("after the time ended, the next item is not drawn hidden, and the old one stays hidden", () => {
    vi.useFakeTimers();
    const told = vi.fn();
    const view = render(card({ itemId: "a", onNotForMe: told }));
    pickNotForMe();
    wait(5000);
    view.rerender(card({ itemId: "b", onNotForMe: told }));
    expect(screen.queryByText("Hidden.")).toBeNull();
    view.rerender(card({ itemId: "a", onNotForMe: told }));
    expect(screen.queryByText("Hidden.")).not.toBeNull();
    expect(undoButton()).toBeNull();
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("the same itemId with a corrected title is the same item", () => {
    vi.useFakeTimers();
    const told = vi.fn();
    const view = render(card({ itemId: "a", onNotForMe: told }));
    pickNotForMe();
    view.rerender(card({ itemId: "a", title: "Lantern House Grill", onNotForMe: told }));
    expect(told).not.toHaveBeenCalled();
    expect(undoButton()).not.toBeNull();
  });
});
