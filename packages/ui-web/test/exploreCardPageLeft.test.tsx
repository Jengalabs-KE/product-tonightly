// pui03 round 1, #3: the page goes away inside the five seconds without the card unmounting. Fixtures are made up.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { ExploreCard, ThemeProvider } from "../src/v2";

afterEach(() => {
  vi.useRealTimers();
});

const hide = () => {
  vi.useFakeTimers();
  const onNotForMe = vi.fn();
  const view = render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} onNotForMe={onNotForMe} /></ThemeProvider>);
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not for me" }));
  return { onNotForMe, ...view };
};
const leave = () => act(() => { window.dispatchEvent(new Event("pagehide")); });

describe("#3 the page goes away", () => {
  it("tells the app at once, only once, and takes Undo away", () => {
    const { onNotForMe, unmount } = hide();
    leave();
    expect(onNotForMe).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
    leave();
    act(() => { vi.advanceTimersByTime(60_000); });
    unmount();
    expect(onNotForMe).toHaveBeenCalledTimes(1);
  });

  it("does nothing when no wait is running", () => {
    const { onNotForMe } = hide();
    fireEvent.click(screen.getByRole("button", { name: /^Undo/ }));
    leave();
    expect(onNotForMe).not.toHaveBeenCalled();
  });
});
