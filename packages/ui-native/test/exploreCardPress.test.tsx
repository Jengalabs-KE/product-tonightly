// pui03 round 1, #11: a long press opens the menu and does not also open the card. Fixtures are made up.
import { afterEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ExploreCard, ThemeProvider } from "../src/v2";

afterEach(() => {
  vi.useRealTimers();
});

it("#11 a long press opens the menu without calling onPress; a short press still calls it", () => {
  vi.useFakeTimers();
  const onPress = vi.fn();
  render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} onPress={onPress} onWhy={() => undefined} /></ThemeProvider>);
  const main = screen.getByRole("button", { name: /^Lantern House\./ });
  const press = (ms: number) => {
    act(() => {
      fireEvent.mouseDown(main);
      vi.advanceTimersByTime(ms);
    });
    act(() => {
      fireEvent.mouseUp(main);
      fireEvent.click(main);
      vi.advanceTimersByTime(1000);
    });
  };
  press(50);
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
  press(1000);
  expect(screen.queryByRole("dialog")).not.toBeNull();
  expect(onPress).toHaveBeenCalledTimes(1);
});
