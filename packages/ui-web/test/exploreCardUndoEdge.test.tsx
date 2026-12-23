// pui03 round 1, #2: Undo tapped after the five seconds, before the row is redrawn. Fixtures are made up.
import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ExploreCard, ThemeProvider } from "../src/v2";

afterEach(() => {
  vi.useRealTimers();
});

it("#2 once the app has been told, a late tap on Undo does nothing", async () => {
  vi.useFakeTimers();
  const onNotForMe = vi.fn(), onUndo = vi.fn();
  render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} onNotForMe={onNotForMe} onUndo={onUndo} /></ThemeProvider>);
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Not for me" }));
  const undo = screen.getByRole("button", { name: /^Undo/ });
  // Outside act(): the timer has fired, the redraw has not happened, so Undo is still on screen.
  vi.advanceTimersByTime(5000);
  expect(onNotForMe).toHaveBeenCalledTimes(1);
  expect(undo.isConnected).toBe(true);
  fireEvent.click(undo);
  expect(onUndo).not.toHaveBeenCalled();
  // The redraw queued above, outside act(), lands on React's own schedule.
  vi.useRealTimers();
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull());
  expect(screen.queryByText("Hidden.")).not.toBeNull();
});
