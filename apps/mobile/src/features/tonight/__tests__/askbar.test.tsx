// The Tilly bar on Today: what it says, where a tap and the mic go, and how a screen reader names it.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider as KitV2ThemeProvider, themeColors } from "@tonightly/ui-native/v2";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { ASK_PLACEHOLDER, AskBar } from "../AskBar";

const show = (theme: "light" | "dark" = "light") => render(<KitV2ThemeProvider theme={theme}><AskBar /></KitV2ThemeProvider>);

beforeEach(() => router.push.mockClear());
afterEach(() => cleanup());

describe("the Tilly bar", () => {
  it("says the decided line", () => {
    expect(ASK_PLACEHOLDER).toBe("Ask Tilly: rooftop for 6 on Friday…");
    show();
    expect(screen.getByText("Ask Tilly: rooftop for 6 on Friday…")).toBeTruthy();
  });

  it("a tap opens Ask", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: ASK_PLACEHOLDER }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/ask");
  });

  it("the mic opens Ask with the voice sheet, and only that", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Ask by voice" }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/ask?voice=1");
  });

  it("has two controls, each with a name a screen reader can say", () => {
    show();
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([ASK_PLACEHOLDER, "Ask by voice"]);
  });

  it.each(["light", "dark"] as const)("reads the same in %s, in that theme's quiet text colour, dark enough to read on the field (F22)", (theme) => {
    show(theme);
    const line = screen.getByText(ASK_PLACEHOLDER);
    const hex = themeColors[theme]["text-2"];
    const want = `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
    expect(getComputedStyle(line).color.replace(/\s+/g, "").replace(/,/g, ", ")).toBe(want);
    expect(screen.getByRole("button", { name: "Ask by voice" })).toBeTruthy();
  });

  it("is built from the kit's SearchField only: no local button, chip or colour", () => {
    // Package tests run from apps/mobile.
    const src = readFileSync(join(process.cwd(), "src/features/tonight/AskBar.tsx"), "utf8");
    expect(src).toMatch(/import \{ SearchField \} from "@tonightly\/ui-native\/v2";/);
    expect(src).not.toMatch(/from "react-native"|Pressable|StyleSheet|style=|#[0-9A-Fa-f]{3,8}\b|fontSize|borderRadius/);
  });

  it("Today draws this bar, not the old kit's", () => {
    const src = readFileSync(join(process.cwd(), "src/features/tonight/TonightScreen.tsx"), "utf8");
    expect(src).toMatch(/import \{ AskBar \} from "\.\/AskBar";/);
    expect(src).toMatch(/<AskBar \/>/);
    expect(src.match(/<AskBar/g)).toHaveLength(1);
    expect(src).not.toMatch(/Ask for anything/);
  });
});
