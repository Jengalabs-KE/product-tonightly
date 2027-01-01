// Tabs at large text: no word breaks inside itself, every tab stays on the screen and at least 44 high.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native/v2";
import { Dimensions } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUDGET_BANDS } from "@/src/features/onboarding/model";
import { Segmented, tabColumns } from "..";

const PLACE = [{ value: "overview", label: "Overview" }, { value: "menu", label: "Menu" }, { value: "reviews", label: "Takes" }, { value: "events", label: "Events" }];
const win = Dimensions.get("window");
const was = { ...win };
const phone = (width: number, fontScale: number) => Object.assign(win, { width, fontScale });
afterEach(() => {
  cleanup();
  Object.assign(win, was);
});

describe.each(["light", "dark"] as const)("the place page's four tabs (%s)", (theme) => {
  const draw = () => {
    const onChange = vi.fn();
    render(<ThemeProvider theme={theme}><Segmented label="Place sections" value="overview" onChange={onChange} options={PLACE} /></ThemeProvider>);
    return { onChange, tabs: screen.getAllByRole("tab") };
  };

  it.each([320, 390])("%i wide, normal text: one row, as before", (width) => {
    phone(width, 1);
    for (const t of draw().tabs) expect(t.style.width).toBe("");
  });

  it.each([[320, 1.5], [320, 2], [390, 1.5], [390, 2]])("%i wide, text at %s: two and two", (width, scale) => {
    phone(width, scale);
    const { tabs, onChange } = draw();
    expect(tabs.map((t) => t.textContent)).toEqual(["Overview", "Menu", "Takes", "Events"]);
    for (const t of tabs) {
      expect(t.style.width).toBe("50%");
      expect(t.style.minHeight).toBe("44px");
    }
    expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
    // The choice is still marked: its own colour, not the others'.
    expect(tabs[0]!.style.backgroundColor).not.toBe(tabs[1]!.style.backgroundColor);
    fireEvent.click(tabs[3]!);
    expect(onChange).toHaveBeenCalledWith("events");
  });
});

describe("how many tabs stand side by side", () => {
  it("never leaves one alone on the last row, and keeps short words in one row", () => {
    expect(tabColumns(["Overview", "Menu", "Takes", "Events"], 330, 1.3, 15)).toBe(2);
    expect(tabColumns(["List", "Map"], 284, 2, 15)).toBe(2);
    expect(tabColumns(["Even", "By item", "Custom"], 284, 2, 15)).toBe(1);
    expect(tabColumns(["For you", "Seen"], 284, 2, 15)).toBe(2);
  });

  it("the spend tabs, 390 wide with text at 1.5: a digit counts as wide as Inter draws it, so \"2–4,000\" stays whole", () => {
    phone(390, 1.5);
    render(<ThemeProvider theme="light"><Segmented label="Usual spend each" value="" onChange={() => undefined} options={["Under 1,000", "1–2,000", "2–4,000", "More"].map((l) => ({ value: l, label: l }))} /></ThemeProvider>);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toContain("2–4,000");
    for (const t of tabs) expect(t.style.width).toBe("50%");
  });

  it("the spend tabs of sign-up stand in one row at 393, each with room at its sides", () => {
    // The widest is 8 letters; the row is 393 less the page's 32.
    expect(Math.max(...BUDGET_BANDS.map((b) => b.short.length))).toBeLessThanOrEqual(8);
    expect(tabColumns(BUDGET_BANDS.map((b) => b.short), 361, 1, 15)).toBe(4);
  });
});
