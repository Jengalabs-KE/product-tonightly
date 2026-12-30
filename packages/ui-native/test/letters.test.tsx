// F21, F22, F25: one way of writing in both kits (no letter spacing, no all-capitals, 12 the smallest), hints that can be
// read, and votes in the brand's colours.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HuddleVote, ThemeProvider, tokens as v1 } from "../src";
import { makeTheme, typeStyle } from "../src/theme";
import { PlanCard, ThemeProvider as V2Theme, themeColors, tokens as v2 } from "../src/v2";
import { makeTheme as makeV2, typeStyle as typeV2 } from "../src/v2/theme";

afterEach(cleanup);

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
/** A see-through colour (#RRGGBBAA) laid on a solid one. */
const over = (top: string, under: string) => {
  const a = parseInt(top.slice(7, 9) || "ff", 16) / 255;
  return `#${[1, 3, 5].map((i) => Math.round(parseInt(top.slice(i, i + 2), 16) * a + parseInt(under.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, "0")).join("")}`;
};

describe("letters (F21)", () => {
  it("no style in either kit spaces its letters, shouts, or is under 12", () => {
    const styles = [
      ...Object.keys(v1.typography).map((k) => typeStyle(makeTheme("light", "system"), k as never)),
      ...Object.keys(v2.typography).map((k) => typeV2(makeV2("light"), k as never)),
    ];
    for (const s of styles) {
      expect(s.letterSpacing).toBe(0);
      expect(s.textTransform).toBeUndefined();
      expect(s.fontSize).toBeGreaterThanOrEqual(12);
    }
  });
  it("only the display styles use the brand letter, at the one weight its file holds", () => {
    const t = makeV2("light", "Figtree_800ExtraBold");
    expect(typeV2(t, "display-xl")).toMatchObject({ fontFamily: "Figtree_800ExtraBold", fontWeight: "normal" });
    expect(typeV2(t, "title-1").fontFamily).toBeUndefined();
  });
});

describe.each(["light", "dark"] as const)("a field's hint, %s (F22)", (theme) => {
  it("reads at 4.5 or more on the field, on the page and on a card", () => {
    const c = themeColors[theme];
    for (const under of [c.bg, c.surface]) expect(contrast(c["text-2"], over(c.fill, under))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("votes (F25)", () => {
  const drawn = (v: "in" | "maybe" | "pass", name: string) => {
    cleanup();
    render(<ThemeProvider theme="light" fonts="system"><HuddleVote value={v} placeName="Made-up Bar" /></ThemeProvider>);
    return getComputedStyle(screen.getByRole("radio", { name })).backgroundColor;
  };
  it("In is the brand's green, Maybe a light purple, Pass a grey", () => {
    expect(drawn("in", "In")).toBe("rgb(26, 127, 70)");
    expect(contrast("#1A7F46", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(drawn("maybe", "Maybe")).toBe("rgb(245, 234, 252)");
    expect(drawn("pass", "Pass")).toBe("rgb(71, 74, 81)");
  });
});

describe("large letters", () => {
  it("the plan card may grow past its height, so its own name is never cut", () => {
    render(<V2Theme><PlanCard plan={{ title: "Board dinner", context: "Tomorrow", count: "5 in this plan", people: [] }} height={280} action="Open" /></V2Theme>);
    let el: HTMLElement | null = screen.getByRole("heading", { name: "Board dinner" });
    while (el && getComputedStyle(el).overflow !== "hidden" && !el.style.minHeight) el = el.parentElement;
    expect(el!.style.minHeight).toBe("280px");
    expect(el!.style.height).toBe("auto");
  });
});
