// Small layout faults seen on an Android phone: a sheet's last button under the phone's own, and a page title cut with dots.
import { cleanup, render, screen } from "@testing-library/react";
import { Dimensions } from "react-native";
import { afterEach, describe, expect, it } from "vitest";
import { Sheet as FitSheet, ThemeProvider as KitThemeProvider, Text as KitText } from "../src";
import { NavBar, PhoneBottomProvider, Sheet, Text, ThemeProvider } from "../src/v2";

const THEMES = ["light", "dark"] as const;
const win = Dimensions.get("window");
const was = { ...win };
/** The phone's text size and width. */
const phone = (width: number, fontScale: number) => Object.assign(win, { width, fontScale });
afterEach(() => {
  cleanup();
  Object.assign(win, was);
});

describe.each(THEMES)("a sheet's last line stays above the phone's own buttons (%s)", (theme) => {
  const kits = [
    ["the kit's sheet", () => <ThemeProvider theme={theme}><Sheet open title="Report" onClose={() => undefined}><Text>Send report</Text></Sheet></ThemeProvider>],
    ["the sheet as tall as its content", () => <KitThemeProvider theme={theme} fonts="system"><FitSheet open title="Report" onClose={() => undefined}><KitText>Send report</KitText></FitSheet></KitThemeProvider>],
  ] as const;
  it.each(kits)("%s", (_name, sheet) => {
    const bottom = (inset: number) => {
      render(<PhoneBottomProvider value={inset}>{sheet()}</PhoneBottomProvider>);
      const panel = screen.getByTestId("sheet");
      // Outside the part that scrolls, so it holds scrolled to the end too.
      expect(screen.getByTestId("sheet-scroll").contains(screen.getByText("Send report"))).toBe(true);
      const room = panel.style.paddingBottom;
      cleanup();
      return room;
    };
    expect(bottom(48)).toBe("56px"); // three buttons
    expect(bottom(24)).toBe("32px"); // the thin line
    expect(bottom(0)).toBe("24px"); // nothing there: as it was
  });
});

describe.each(THEMES)("the title bar shows the whole title (%s)", (theme) => {
  it.each([[320, 1], [320, 1.5], [320, 2], [390, 1], [390, 1.5], [390, 2]])("%i wide, text at %s", (width, scale) => {
    phone(width, scale);
    render(<ThemeProvider theme={theme}><NavBar title="Privacy and consents" onBack={() => undefined} /></ThemeProvider>);
    const title = screen.getByRole("heading", { name: "Privacy and consents" });
    expect(title.style.textOverflow).not.toBe("ellipsis");
    expect(title.style.whiteSpace).not.toBe("nowrap");
    // In the bar's own flow, so a second line makes the bar higher and does not lie over the page.
    let el: HTMLElement | null = title.parentElement;
    while (el && el !== document.body) {
      expect(el.style.position).not.toBe("absolute");
      expect(el.style.height).toBe("");
      el = el.parentElement;
    }
  });
});
