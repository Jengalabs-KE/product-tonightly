// Two look faults on a phone: chips cut at large text, and page text showing through the bottom bar.
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { TabBar, ThemeProvider, TillySheet, themeColors, type ThemeName } from "../src/v2";
import { composite, contrast } from "../src/a11y/contrast";

const THEMES: readonly ThemeName[] = ["light", "dark"];
const LONG = "Somewhere quiet for six of us on Friday, not too far from town";

/** No fixed height, so large text makes the box taller; never lower than it was. */
function grows(el: HTMLElement) {
  expect(el.style.height).toBe("");
  expect(el.style.minHeight).toBe("36px");
}

/** Every line of the words is drawn: no line limit, no ellipsis. */
function whole(el: HTMLElement) {
  expect(el.style.textOverflow).not.toBe("ellipsis");
  expect(el.style.whiteSpace).not.toBe("nowrap");
  expect(el.style.getPropertyValue("-webkit-line-clamp")).toBe("");
}

describe("Tilly's chips grow with their text", () => {
  it("suggestion chips have no fixed height and no line limit", () => {
    render(<TillySheet inline open onClose={() => undefined} prompts={[LONG]} />);
    const chip = within(screen.getByTestId("tilly-tray")).getByRole("button", { name: LONG });
    grows(chip);
    whole(within(chip).getByText(LONG));
  });

  it("the context chip does too", () => {
    render(<TillySheet inline open onClose={() => undefined} context={{ label: `About ${LONG}` }} />);
    const chip = screen.getByTestId("tilly-context");
    grows(chip);
    whole(within(chip).getByText(`About ${LONG}`));
  });
});

/** #RRGGBB and alpha of a rendered "rgb(…)" or "rgba(…)". */
function paint(css: string) {
  const [r, g, b, a] = css.replace(/^rgba?\(|\)$/g, "").split(",").map(Number);
  return { hex: `#${[r!, g!, b!].map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase(), alpha: a ?? 1 };
}

describe("the bottom bar hides what is behind it", () => {
  for (const theme of THEMES) {
    it(`${theme}: at least 97% solid, and text behind stays under 1.15:1`, () => {
      render(<ThemeProvider theme={theme}><TabBar active="me" /></ThemeProvider>);
      const { hex, alpha } = paint(screen.getByRole("tablist").style.backgroundColor);
      expect(alpha).toBeGreaterThanOrEqual(0.97);
      // Still the glass colour of the theme, only more solid.
      expect(hex).toBe(themeColors[theme].glass.slice(0, 7));
      // The worst case behind the bar: the theme's text on the theme's page.
      const solid = `${hex}${Math.round(alpha * 255).toString(16)}`;
      const behind = [themeColors[theme].text, themeColors[theme].bg].map((c) => composite(solid, c));
      expect(contrast(behind[0]!, behind[1]!)).toBeLessThan(1.15);
    });
  }
});
