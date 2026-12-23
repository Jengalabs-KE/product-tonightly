// The browser build: a finger that starts on a draggable part must still scroll the page. This file runs the real
// gesture library and reads the element's own style; a mocked detector would only show what it was handed.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { describe, expect, it } from "vitest";

window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

import { SwipeCard, TimeRangeSlider } from "../src/index";
import { PressMenu, SwipeRow, ThemeProvider } from "../src/v2";

const draw = async (node: ReactNode) => {
  render(<ThemeProvider theme="light">{node}</ThemeProvider>);
  await act(() => new Promise<void>((r) => setTimeout(r, 50)));
};
const touch = (el: Element) => (el as HTMLElement).style.touchAction;

describe("a finger can still scroll the page from a draggable part", () => {
  it("the vote card", async () => {
    await draw(<SwipeCard name="Lantern House" meta="Bar" art="rooftop" reasons={[]} width={300} />);
    expect(touch(screen.getByTestId("swipe-card"))).toBe("pan-y");
  });
  it("both handles of the time slider", async () => {
    await draw(<TimeRangeSlider min={1080} max={1260} value={[1080, 1140]} />);
    expect(screen.getAllByRole("slider").map(touch)).toEqual(["pan-y", "pan-y"]);
  });
  it("a swipe row", async () => {
    await draw(<SwipeRow actions={[{ key: "hide", label: "Hide", icon: "x", onPress: () => undefined }]}><Text>Row</Text></SwipeRow>);
    expect(touch(screen.getByTestId("swipe-row"))).toBe("pan-y");
  });
  it("a card with a press menu", async () => {
    await draw(<PressMenu title="Lantern House" items={[{ key: "share", label: "Share", icon: "bell", onPress: () => undefined }]}><Text>Card</Text></PressMenu>);
    expect(touch(screen.getByTestId("press-menu"))).toBe("pan-y");
  });
});
