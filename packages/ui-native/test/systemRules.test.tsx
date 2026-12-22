// pdes01 system rules in the phone kit: one tag, Cobalt fill in light and dark, glow = primary,
// disabled has no press feedback, the spinner waits 300 ms, nothing loops, Reduce Motion is a fade.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { Animated } from "react-native";
import { Button as V1Button, ThemeProvider as V1Theme, themeColors as v1Colors } from "../src/index";
import { Button, MOTION, ReduceMotionProvider, TAG_ORDER, Tag, ThemeProvider, pickTag, pickTags, themeColors, tokens, useAppear, useReducedMotion, useRoll } from "../src/v2";
import { useReducedMotion as tableHook } from "../src/v2/motion";

const COBALT = "rgb(36, 87, 245)";
const WHITE = "rgb(255, 255, 255)";

describe("pickTag: one tag per card, row or photo", () => {
  it("picks by the winner order: problems, then your plans, then news", () => {
    expect(pickTag(["new", "booked", "sold-out"])?.label).toBe("Sold out");
    expect(pickTag(["tillys-pick", "youre-in"])?.label).toBe("You're in");
    expect(pickTag(["tillys-pick", "new"])?.label).toBe("New");
    expect(pickTag(["unconfirmed", "booked"])).toEqual({ fact: "unconfirmed", label: "Unconfirmed", kind: "warning" });
  });
  it("gives none for an unknown kind or no facts", () => {
    expect(pickTag(["trending", "hot", "", undefined, false])).toBeNull();
    expect(pickTag([])).toBeNull();
  });
  it("a page header gets at most three, in order", () => {
    expect(pickTags(TAG_ORDER.map((t) => t.fact)).map((t) => t.label)).toEqual(["Sold out", "Cancelled", "Postponed"]);
    expect(pickTags(["new", "booked"], 5).map((t) => t.label)).toEqual(["Booked", "New"]);
  });
});

describe("motion values", () => {
  it("use the scale: press 120, state 180, move 240, reduced 150", () => {
    expect([MOTION.press, MOTION.state, MOTION.move, MOTION.reduced]).toEqual([120, 180, 240, 150]);
    expect(MOTION.spring.gentle).toMatchObject({ mass: 1, stiffness: 440, damping: 42 });
    expect(MOTION.spring.pop).toMatchObject({ mass: 1, stiffness: 440, damping: 31 });
    expect([MOTION.slow, MOTION.celebrate]).toEqual([300, 350]);
  });
  it("has the snappy and smooth springs, plain configs a spring can take as they are", () => {
    expect(Object.keys(MOTION.spring)).toEqual(["snappy", "smooth", "gentle", "pop"]);
    expect(MOTION.spring.snappy).toEqual({ mass: 1, stiffness: 900, damping: 54 });
    expect(MOTION.spring.smooth).toEqual({ mass: 1, stiffness: 380, damping: 39 });
  });
  it("one Reduce Motion rule: nothing moves, a 150 ms fade", () => {
    expect(MOTION.rule(false, MOTION.move)).toEqual({ moves: true, duration: 240 });
    for (const d of [MOTION.press, MOTION.move, MOTION.celebrate]) expect(MOTION.rule(true, d)).toEqual({ moves: false, duration: 150 });
  });
  it("useReducedMotion from the motion table is the kit's one hook, and obeys the app's own switch", () => {
    expect(tableHook).toBe(useReducedMotion);
    function Probe() {
      return <span data-testid="p">{String(tableHook())}</span>;
    }
    const app = render(<ReduceMotionProvider on><Probe /></ReduceMotionProvider>);
    expect(app.getByTestId("p").textContent).toBe("true");
  });
  it("useAppear and useRoll rise when motion is on and only fade under Reduce Motion", () => {
    function Probe({ reduce }: { reduce: boolean }) {
      const a = useAppear(true, { reduceMotion: reduce });
      const r = useRoll(1, { reduceMotion: reduce });
      return <><Animated.View testID="a" style={a} /><Animated.View testID="r" style={r} /></>;
    }
    const on = render(<Probe reduce={false} />);
    expect(on.getByTestId("a").getAttribute("style")).toMatch(/translateY/);
    expect(on.getByTestId("r").getAttribute("style")).toMatch(/translateY/);
    on.unmount();
    const off = render(<Probe reduce />);
    expect(off.getByTestId("a").getAttribute("style") ?? "").not.toMatch(/transform/);
    expect(off.getByTestId("r").getAttribute("style") ?? "").not.toMatch(/transform/);
  });
});

describe("the filled button is Cobalt with white text in light AND dark", () => {
  it("the resolved fill roles are Cobalt and white in both themes, both kits", () => {
    for (const th of ["light", "dark"] as const) {
      expect(themeColors[th]["primary-fill"]).toBe("#2457F5");
      expect(themeColors[th]["on-primary-fill"]).toBe("#FFFFFF");
      expect(v1Colors[th]["primary-fill"]).toBe("#2457F5");
      expect(v1Colors[th]["on-primary-fill"]).toBe("#FFFFFF");
    }
    expect(tokens.color.brand.cobalt).toBe("#2457F5");
  });
  for (const th of ["light", "dark"] as const) {
    it(`v2 Button draws Cobalt and white (${th})`, () => {
      const { container } = render(<ThemeProvider theme={th}><Button>Book it</Button></ThemeProvider>);
      const html = container.innerHTML;
      expect(html).toContain(`background-color: ${COBALT}`);
      expect(html).toMatch(new RegExp(`color: ${WHITE.replace(/[()]/g, "\\$&")}`));
    });
    it(`v1 Button primary and glow draw Cobalt and white, identically (${th})`, () => {
      const p = render(<V1Theme theme={th}><V1Button>Start a plan</V1Button></V1Theme>);
      const pHtml = p.container.innerHTML;
      p.unmount();
      const g = render(<V1Theme theme={th}><V1Button variant="glow">Start a plan</V1Button></V1Theme>);
      expect(g.container.innerHTML).toBe(pHtml);
      expect(pHtml).toContain(`background-color: ${COBALT}`);
      expect(pHtml).not.toMatch(/gradient|box-shadow/);
    });
    it(`v1 ink button keeps a visible fill (${th})`, () => {
      const { container } = render(<V1Theme theme={th}><V1Button variant="dark">I'll book myself</V1Button></V1Theme>);
      const bg = th === "dark" ? "rgb(42, 44, 50)" : "rgb(23, 24, 28)";
      expect(container.innerHTML).toContain(`background-color: ${bg}`);
    });
  }
});

describe("disabled and loading", () => {
  afterEach(() => vi.useRealTimers());
  it("a disabled button is grey with a muted label, never faded, and has no press feedback", () => {
    const onPress = vi.fn();
    const v2 = render(<ThemeProvider theme="light"><Button disabled onPress={onPress}>Lock my votes</Button></ThemeProvider>);
    const btn = screen.getByRole("button", { name: "Lock my votes" });
    expect(btn.getAttribute("aria-disabled")).toBe("true");
    expect(v2.container.innerHTML).toContain("background-color: rgb(236, 237, 241)");
    expect(v2.container.innerHTML).not.toMatch(/opacity|scale\(/);
    btn.click();
    expect(onPress).not.toHaveBeenCalled();
    v2.unmount();
    const v1 = render(<V1Theme theme="dark"><V1Button disabled>Lock my votes</V1Button></V1Theme>);
    expect(v1.container.innerHTML).toContain("background-color: rgb(42, 44, 50)");
    expect(v1.container.innerHTML).not.toMatch(/opacity: 0\.45/);
  });
  it("the spinner shows only after 300 ms (v2 and v1)", () => {
    vi.useFakeTimers();
    const v2 = render(<ThemeProvider theme="light"><Button loading>Sending</Button></ThemeProvider>);
    const v1 = render(<V1Theme theme="light"><V1Button loading>Sending</V1Button></V1Theme>);
    const count = () => v2.container.querySelectorAll('[role="progressbar"]').length + v1.container.querySelectorAll('[role="progressbar"]').length;
    expect(count()).toBe(0);
    act(() => { vi.advanceTimersByTime(299); });
    expect(count()).toBe(0);
    act(() => { vi.advanceTimersByTime(1); });
    expect(count()).toBe(2);
    // Loading keeps its colour: still Cobalt, not grey and not faded.
    expect(v1.container.innerHTML).toContain(`background-color: ${COBALT}`);
  });
});

describe("nothing loops", () => {
  const src = resolve(__dirname, "../src");
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(f) ? [p] : [];
  });
  it("no Animated.loop, withRepeat or CSS infinite anywhere in the kit", () => {
    const hits = files(src).filter((f) => /Animated\.loop|withRepeat|\binfinite\b/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
  it("the only spinner (ActivityIndicator) is inside a Button", () => {
    const hits = files(src).filter((f) => /<ActivityIndicator/.test(readFileSync(f, "utf8"))).map((f) => f.slice(src.length + 1));
    expect(hits.sort()).toEqual(["components/Button.tsx", "v2/base.tsx"]);
  });
});

describe("a Tag takes one tone and no icon (rule 6)", () => {
  it("an icon is never drawn; only the live dot is", () => {
    const html = (el: React.ReactElement) => render(<ThemeProvider theme="light">{el}</ThemeProvider>).container.innerHTML;
    expect(html(<Tag kind="glass" icon="fire">Big</Tag>)).toBe(html(<Tag kind="glass">Big</Tag>));
    expect(html(<Tag kind="warning" {...{ icon: "warning" }}>Unconfirmed</Tag>)).toBe(html(<Tag kind="warning">Unconfirmed</Tag>));
  });
  it("the kit's own tags draw no icon", () => {
    for (const f of ["v2/playParts.tsx", "v2/stories.tsx"]) expect(readFileSync(resolve(__dirname, "../src", f), "utf8"), f).not.toMatch(/<Tag[^>]*\sicon=/);
  });
});
