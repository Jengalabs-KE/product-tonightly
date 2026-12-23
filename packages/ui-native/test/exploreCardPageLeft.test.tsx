// pui03 round 1, #3: the app goes to the background inside the five seconds without the card unmounting. Fixtures are made up.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AppState } from "react-native";
import { ExploreCard, ThemeProvider } from "../src/v2";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const hide = () => {
  vi.useFakeTimers();
  const listeners = new Set<(s: string) => void>();
  vi.spyOn(AppState, "addEventListener").mockImplementation(((_type: string, fn: (s: string) => void) => {
    listeners.add(fn);
    return { remove: () => listeners.delete(fn) };
  }) as never);
  const onNotForMe = vi.fn();
  const view = render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} onNotForMe={onNotForMe} /></ThemeProvider>);
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not for me" }));
  const change = (s: string) => act(() => { for (const fn of [...listeners]) fn(s); });
  return { onNotForMe, change, listeners, ...view };
};

describe("#3 the app goes away", () => {
  it("tells the app at once when it goes to the background, only once, and takes Undo away", () => {
    const { onNotForMe, change, listeners, unmount } = hide();
    change("background");
    expect(onNotForMe).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
    expect(listeners.size).toBe(0);
    act(() => { vi.advanceTimersByTime(60_000); });
    unmount();
    expect(onNotForMe).toHaveBeenCalledTimes(1);
  });

  it("a passing 'inactive' (a system panel over the app) keeps the five seconds", () => {
    const { onNotForMe, change } = hide();
    change("inactive");
    expect(onNotForMe).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /^Undo/ })).not.toBeNull();
  });
});
