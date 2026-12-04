import { cleanup, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Screen } from "@/src/shell/Screen";
import { contextFor } from "../context";

// A phone with a notch. On the web the provider reads the real (zero) insets, so give the hook these.
const INSETS = vi.hoisted(() => ({ top: 47, left: 0, right: 0, bottom: 34 }));
vi.mock("react-native-safe-area-context", async (orig) => ({ ...(await orig<typeof import("react-native-safe-area-context")>()), useSafeAreaInsets: () => INSETS }));

function wrap(ui: React.ReactNode) {
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: INSETS }}>
      <ThemeProvider theme="light" fonts="system">{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

afterEach(() => cleanup());

const px = (v: string) => Number.parseFloat(v);

describe("Screen with and without the tilly prop", () => {
  it("without the prop it renders as before: no header row, no button, the body clears the safe area itself", () => {
    render(wrap(<Screen testID="plain"><View testID="body" /></Screen>));
    expect(screen.queryByRole("button", { name: "Ask Tilly" })).toBeNull();
    expect(screen.queryByTestId("screen-header")).toBeNull();
    // Scroll body padding: safe-area top + 8, as in the shell (main).
    const scroll = screen.getByTestId("body").parentElement!;
    expect(px(getComputedStyle(scroll).paddingTop)).toBe(INSETS.top + 8);
    expect(px(getComputedStyle(scroll).paddingBottom)).toBe(INSETS.bottom + 24);
    // The same page, not scrolling.
    cleanup();
    render(wrap(<Screen scroll={false}><View testID="body2" /></Screen>));
    expect(px(getComputedStyle(screen.getByTestId("body2").parentElement!).paddingTop)).toBe(INSETS.top + 8);
  });

  it("with the prop the bottom padding is the shell's: safe area + 24, or 24 above a docked bar", () => {
    render(wrap(<Screen tilly={contextFor("activity")}><View testID="body" /></Screen>));
    expect(px(getComputedStyle(screen.getByTestId("body").parentElement!).paddingBottom)).toBe(INSETS.bottom + 24);
    cleanup();
    render(wrap(<Screen tilly={contextFor("activity")} bottom={<View testID="dock" />}><View testID="body" /></Screen>));
    expect(px(getComputedStyle(screen.getByTestId("body").parentElement!).paddingBottom)).toBe(24);
  });

  it("with the prop it draws one button named Ask Tilly, at least 44 by 44, inside the safe area", () => {
    render(wrap(<Screen testID="withtilly" tilly={contextFor("activity")}><View testID="body" /></Screen>));
    const buttons = screen.getAllByRole("button", { name: "Ask Tilly" });
    expect(buttons).toHaveLength(1);
    const style = getComputedStyle(buttons[0]!);
    expect(px(style.width)).toBeGreaterThanOrEqual(44);
    expect(px(style.height)).toBeGreaterThanOrEqual(44);
    // The header row starts below the status bar and notch, and sits at the right edge.
    const header = screen.getByTestId("screen-header");
    expect(px(getComputedStyle(header).paddingTop)).toBeGreaterThanOrEqual(INSETS.top);
    expect(getComputedStyle(header).alignItems).toBe("flex-end");
    expect(px(getComputedStyle(header).paddingRight)).toBeGreaterThanOrEqual(16);
  });

  it("the body no longer adds the safe-area top (the header row did), so the page does not gain a gap", () => {
    render(wrap(<Screen tilly={contextFor("activity")}><View testID="body" /></Screen>));
    expect(px(getComputedStyle(screen.getByTestId("body").parentElement!).paddingTop)).toBe(6);
  });

  it("the button lives in the header row above the body: not over the content, not scrolled with it", () => {
    render(wrap(<Screen testID="root" tilly={contextFor("plan", { name: "Friday dinner", id: "pl1" })} bottom={<View testID="dock" />}><View testID="body" /></Screen>));
    const root = screen.getByTestId("root");
    const header = screen.getByTestId("screen-header");
    const button = screen.getByRole("button", { name: "Ask Tilly" });
    const body = screen.getByTestId("body");
    const dock = screen.getByTestId("dock");
    expect(header.parentElement).toBe(root);
    expect(header.contains(button)).toBe(true);
    expect(header.contains(body)).toBe(false);
    expect(header.contains(dock)).toBe(false);
    // Document order: header first, then the body, then the docked bar.
    expect(header.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(body.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing from the button up to the page is positioned over the content.
    for (let el: HTMLElement | null = button; el && el !== root; el = el.parentElement) expect(getComputedStyle(el).position).not.toBe("absolute");
  });

  it("draws the button for a page that does not scroll as well", () => {
    render(wrap(<Screen scroll={false} tilly={contextFor("crew", { id: "pl1" })}><View testID="body" /></Screen>));
    expect(screen.getAllByRole("button", { name: "Ask Tilly" })).toHaveLength(1);
  });
});
