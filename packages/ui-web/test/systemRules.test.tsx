// pdes01 system rules in the web kit: one tag, Cobalt fill in light and dark, glow = primary,
// disabled grey with no press feedback, the spinner waits 300 ms, nothing loops but the button spinner.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { Button as V1Button, themeColors as v1Colors } from "../src/index";
import { Button, MOTION, TAG_ORDER, Tag, pickTag, pickTags, useReducedMotion } from "../src/v2";
import { useReducedMotion as tableHook } from "../src/v2/motion";

const src = resolve(__dirname, "../src");
const read = (p: string) => readFileSync(resolve(src, p), "utf8");
const kitCss = read("styles/kit.css");
const v2Css = read("v2/v2.css");
const v2Tokens = read("v2/tokens.css");
/** The declarations of the first rule whose selector list is exactly `sel`. */
const rule = (css: string, sel: string) => {
  const i = css.indexOf(`${sel} {`);
  if (i < 0) throw new Error(`no rule ${sel}`);
  return css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i)).trim();
};

describe("pickTag: one tag per card, row or photo", () => {
  it("picks by the winner order: problems, then your plans, then news", () => {
    expect(pickTag(["new", "booked", "closed-now"])?.label).toBe("Closed now");
    expect(pickTag(["tillys-pick", "booked"])?.label).toBe("Booked");
    expect(pickTag(["tillys-pick"])).toEqual({ fact: "tillys-pick", label: "Tilly's pick", kind: "tilly" });
  });
  it("gives none for an unknown kind or no facts", () => {
    expect(pickTag(["trending", null, undefined, false])).toBeNull();
    expect(pickTag(new Set<string>())).toBeNull();
  });
  it("a page header gets at most three, in order", () => {
    expect(pickTags(TAG_ORDER.map((t) => t.fact))).toHaveLength(3);
    expect(pickTags(["new", "youre-in", "postponed"], 2).map((t) => t.label)).toEqual(["Postponed", "You're in"]);
  });
});

describe("motion values", () => {
  it("use the scale and the iOS sheet curve", () => {
    expect([MOTION.press, MOTION.state, MOTION.move, MOTION.reduced]).toEqual([120, 180, 240, 150]);
    expect(MOTION.curve).toBe("cubic-bezier(0.32, 0.72, 0, 1)");
    expect(MOTION.popCurve).toBe("cubic-bezier(0.34, 1.2, 0.64, 1)");
    expect([MOTION.slow, MOTION.celebrate]).toEqual([300, 350]);
  });
  it("has the same four springs as the phone, as linear() curves with their times", () => {
    expect(Object.keys(MOTION.spring)).toEqual(["snappy", "smooth", "gentle", "pop"]);
    for (const s of Object.values(MOTION.spring)) {
      expect(s.easing).toMatch(/^linear\(0, .*, 1\)$/);
      expect(s.duration).toBeGreaterThanOrEqual(150);
      expect(s.duration).toBeLessThanOrEqual(350);
    }
  });
  it("one Reduce Motion rule: nothing moves, a 150 ms fade", () => {
    expect(MOTION.rule(false, MOTION.move)).toEqual({ moves: true, duration: 240 });
    for (const d of [MOTION.press, MOTION.move, MOTION.celebrate]) expect(MOTION.rule(true, d)).toEqual({ moves: false, duration: 150 });
  });
  it("useReducedMotion from the motion table is the kit's one hook", () => {
    expect(tableHook).toBe(useReducedMotion);
  });
});

describe("the filled button is Cobalt with white text in light AND dark", () => {
  it("the fill roles resolve to Cobalt and white in both themes (v1 and v2 tokens)", () => {
    for (const th of ["light", "dark"] as const) {
      expect(v1Colors[th]["primary-fill"]).toBe("#2457F5");
      expect(v1Colors[th]["on-primary-fill"]).toBe("#FFFFFF");
    }
    expect(v2Tokens.match(/--primary-fill: #2457F5;/g)?.length).toBeGreaterThanOrEqual(3);
    expect(v2Tokens).not.toMatch(/--primary-fill: (?!#2457F5)/);
    expect(v2Tokens).not.toMatch(/--on-primary-fill: (?!#FFFFFF)/);
  });
  it("v2 .btn and v1 .tn-btn paint with the fill roles", () => {
    expect(v2Css).toMatch(/\.p2 \.btn \{[^}]*background: var\(--primary-fill\); color: var\(--on-primary-fill\)/);
    expect(kitCss).toMatch(/\.tn-btn \{[^}]*background: var\(--primary-fill\); color: var\(--on-primary-fill\)/);
  });
  it("v1 glow draws exactly as primary: same fill, no gradient, no shadow", () => {
    expect(rule(kitCss, ".tn-btn-glow")).toBe("background: var(--primary-fill); color: var(--on-primary-fill);");
    const { container } = render(<V1Button variant="glow">Book it, Tilly</V1Button>);
    expect(container.querySelector("button")?.className).toBe("tn-btn tn-btn-glow");
  });
  it("the v1 ink kind uses the ink-fill role, grey in dark", () => {
    expect(rule(kitCss, ".tn-btn-dark")).toBe("background: var(--ink-fill); color: var(--on-ink-fill);");
    expect(v1Colors.dark["ink-fill"]).toBe("#2A2C32");
    expect(v1Colors.light["ink-fill"]).toBe("#17181C");
  });
});

describe("disabled and loading", () => {
  afterEach(() => vi.useRealTimers());
  it("disabled is a surface-2 fill with a muted label, no fade and no press feedback", () => {
    expect(v2Css).toContain(".p2 .btn[disabled] { background: var(--surface-2); color: var(--text-muted);");
    expect(v2Css).toContain('.p2 :is(button, a):not(.scrim-btn, .li, .li3, .sw-row):active:not([disabled], [aria-disabled="true"])');
    expect(kitCss).toMatch(/\.tn-btn\[disabled\]:not\(\.tn-btn-busy\), \.tn-btn\[aria-disabled="true"\] \{ background: var\(--surface-2\); color: var\(--text-muted\);/);
    expect(kitCss).toContain('.tn-ask button):active:not([disabled], [aria-disabled="true"], .tn-btn-busy)');
    expect(kitCss).not.toMatch(/\.tn-btn\[disabled\][^{]*\{[^}]*opacity/);
  });
  it("the spinner waits 300 ms in CSS alone, so both Buttons run as server components (no hooks)", () => {
    // Next renders the v1 Button on the server, where React has no useState or useEffect.
    for (const f of ["components/Button.tsx", "v2/base.tsx"]) {
      const code = read(f);
      expect(code, f).not.toMatch(/useDelayed|useState|useEffect|useRef|useLayoutEffect/);
    }
    const { container } = render(<><Button loading>Sending</Button><V1Button loading>Sending</V1Button></>);
    // The ring is in the markup at once and hidden by CSS until 300 ms have passed.
    expect(container.querySelectorAll(".spinner, .tn-spinner").length).toBe(2);
    expect(kitCss).toMatch(/\.tn-btn \.tn-spinner \{ opacity: 0;[^}]*tn-show 0s linear 300ms forwards/);
    expect(v2Css).toMatch(/\.p2 \.btn \.spinner \{ opacity: 0; animation: p2-show 0s linear 300ms forwards; \}/);
    expect(kitCss).toContain("@keyframes tn-show");
    expect(v2Css).toContain("@keyframes p2-show");
    // Loading keeps its colour (busy, not the grey disabled look).
    expect(container.querySelector(".tn-btn")?.className).toContain("tn-btn-busy");
  });
  it("the v1 spinner is a ring wherever it sits: a span needs a display to take its size", () => {
    expect(kitCss).toMatch(/\.tn-spinner \{\s*display: inline-block; width: 1\.25rem; height: 1\.25rem;/);
  });
  it("under Reduce Motion the v1 button spinner still appears after 300 ms and does not spin", () => {
    const block = kitCss.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
    // The blanket "no animation" rule stays for everything else under .tn-root.
    expect(block).toMatch(/\.tn-root \*[^{]*\{[^}]*animation: none !important/);
    // The spinner gets its own rule that keeps only tn-show (no tn-spin), and beats .tn-root * by specificity.
    const rule = block.match(/\.tn-root \.tn-btn \.tn-spinner \{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toMatch(/animation: tn-show 0s linear 300ms forwards !important/);
    expect(rule).not.toContain("tn-spin ");
    expect(rule).not.toMatch(/tn-spin\b(?!\w)/);
  });
});

describe("everything you can tap answers a press (design/MOTION.md)", () => {
  /** The selector lists of the rules in `css` whose body holds `body`. */
  const having = (css: string, body: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[2]!.includes(body)).map((m) => m[1]!).join("\n");
  it("first kit: buttons, chips, tabs, segments, switches, votes and cards", () => {
    const press = having(kitCss, "transform: scale(0.97); opacity: 0.85; transition-duration: var(--motion-duration-press)");
    for (const c of [".tn-btn", ".tn-ibtn", ".tn-chip", ".tn-tab", ".tn-seg-opt", ".tn-toggle", ".tn-hud-opt", ".tn-round", ".tn-ask button", ".tn-card:has(.tn-stretch:active)"]) expect(press, c).toContain(c);
    // It comes after the chosen vote's own scale, so a chosen vote answers too.
    expect(kitCss.lastIndexOf("scale(0.97)")).toBeGreaterThan(kitCss.lastIndexOf("scale(1.03)"));
  });
  it("newer kit: every button and link has the press, a row its highlight, a switch row its switch", () => {
    const press = having(v2Css, "transform: scale(0.97); opacity: 0.85; transition-duration: var(--motion-duration-press)");
    expect(press).toContain(".p2 :is(button, a):not(.scrim-btn, .li, .li3, .sw-row):active");
    expect(press).toContain(".p2 .sw-row:active:not([disabled]) .sw");
    expect(having(v2Css, "background: var(--fill); transition-duration: var(--motion-duration-press)")).toContain(":is(button, a):is(.li, .li3):active");
    expect(having(v2Css, "transform: none !important")).toContain(".p2 :is(button, a):active");
  });
  it("first kit: Reduce Motion keeps the dim and drops the scale, for the same parts", () => {
    const last = kitCss.slice(kitCss.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(last).toMatch(/transform: none;/);
    expect(last).not.toContain("opacity");
    const parts = (t: string) => t.match(/:is\((\.tn-btn[^)]*)\):active/)?.[1];
    expect(parts(last)).toBe(parts(kitCss));
  });
});

describe("nothing loops", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(f) ? [p] : [];
  });
  it("the only CSS infinite is the spinner inside a button, once per kit", () => {
    const hits = files(src).flatMap((f) => readFileSync(f, "utf8").split("\n").filter((l) => /\binfinite\b|Animated\.loop|withRepeat/.test(l)).map((l) => l.trim()));
    expect(hits.sort()).toEqual([
      ".p2 .btn .spinner { animation: p2-spin 0.9s linear infinite, p2-show 0s linear 300ms forwards; }",
      ".tn-btn .tn-spinner { opacity: 0; animation: tn-spin 1s linear infinite, tn-show 0s linear 300ms forwards; }",
    ]);
  });
  it("no pulse, shine, flicker, drop or particle burst keyframes are left", () => {
    expect(kitCss + v2Css).not.toMatch(/@keyframes (tn-pulse|pl-shine|pl-flicker|pl-ring|pl-drop|pl-burst|p2-pulse)/);
  });
});

describe("a Tag takes one tone and no icon (rule 6)", () => {
  it("an icon is never drawn; only the live dot is", () => {
    const html = (el: React.ReactElement) => render(el).container.innerHTML;
    expect(html(<Tag kind="glass" icon="fire">Big</Tag>)).toBe(html(<Tag kind="glass">Big</Tag>));
    expect(html(<Tag kind="warning" {...{ icon: "warning" }}>Unconfirmed</Tag>)).toBe(html(<Tag kind="warning">Unconfirmed</Tag>));
  });
  it("the kit's own tags draw no icon", () => {
    for (const f of ["v2/playParts.tsx", "v2/stories.tsx"]) expect(read(f), f).not.toMatch(/<Tag[^>]*\sicon=/);
  });
});
