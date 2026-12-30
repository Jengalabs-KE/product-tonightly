// pui03 round 1, #9: Android and Windows send contextmenu and no click after a long press. Fixtures are made up.
import { afterEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ExploreCard, ThemeProvider } from "../src/v2";

afterEach(() => {
  vi.useRealTimers();
});

it("#9 long press, contextmenu, no click: the next real click opens the card", () => {
  vi.useFakeTimers();
  const onClick = vi.fn();
  const { container } = render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} onClick={onClick} onWhy={() => undefined} /></ThemeProvider>);
  const main = container.querySelector(".xc-main")!;
  fireEvent.pointerDown(main, { pointerType: "touch" });
  act(() => { vi.advanceTimersByTime(500); });
  fireEvent.contextMenu(main);
  fireEvent.pointerCancel(main, { pointerType: "touch" });
  act(() => { vi.advanceTimersByTime(1000); });
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(main);
  expect(onClick).toHaveBeenCalledTimes(1);
});

it("#9 long press, contextmenu and nothing after it (no lift, no click): the next real click still opens the card", () => {
  vi.useFakeTimers();
  const onClick = vi.fn();
  const { container } = render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} onClick={onClick} onWhy={() => undefined} /></ThemeProvider>);
  const main = container.querySelector(".xc-main")!;
  fireEvent.pointerDown(main, { pointerType: "touch" });
  act(() => { vi.advanceTimersByTime(500); });
  fireEvent.contextMenu(main);
  act(() => { vi.advanceTimersByTime(1000); });
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(main);
  expect(onClick).toHaveBeenCalledTimes(1);
});
