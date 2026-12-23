/** The guest pages' motion rules (design/MOTION.md), read from the style files. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(new URL(`../_styles/${name}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const v2 = read("guest-v2.css");
const v1 = read("guest.css");

/** Splits a style file into the bodies of its `@media (prefers-reduced-motion: <which>)` blocks, and everything else. */
function motionBlocks(css: string, which: "reduce" | "no-preference"): { inside: string; outside: string } {
  const open = `@media (prefers-reduced-motion: ${which}) {`;
  let inside = "";
  let outside = "";
  let from = 0;
  for (let at = css.indexOf(open); at >= 0; at = css.indexOf(open, from)) {
    let depth = 1;
    let i = at + open.length;
    for (; i < css.length && depth; i++) depth += css[i] === "{" ? 1 : css[i] === "}" ? -1 : 0;
    outside += css.slice(from, at);
    inside += css.slice(at + open.length, i - 1);
    from = i;
  }
  return { inside, outside: outside + css.slice(from) };
}

describe("press", () => {
  it("no hand-written time or curve is left in either style file's transitions", () => {
    for (const css of [v1, v2]) {
      for (const t of css.match(/transition[^;}]*[;}]/g) ?? []) expect(t).not.toMatch(/\d+m?s\b|cubic-bezier|linear\(/);
    }
  });

  it("the plan page's buttons and votes dim always, and scale only when motion is allowed", () => {
    expect(v2).toMatch(/\.pg :is\(\.pg-btn, \.pg-vote, \.pg-x, \.pg-link\):active:not\(:disabled\) \{ opacity: 0\.85/);
    expect(motionBlocks(v2, "no-preference").inside).toContain("scale(0.97)");
    expect(motionBlocks(v2, "no-preference").outside).not.toContain("scale(0.97)");
  });

  it("chips, switch rows and tick boxes answer a press, on /party/new too", () => {
    expect(v1).toMatch(/:is\(\.g-root, \.g-host\) :is\(\.tn-chip, \.g-link, \.g-check, \.tn-toggle-wrap[^)]*\):active:not\(:disabled\)/);
    expect(motionBlocks(v1, "no-preference").inside).toContain(".tn-chip:active:not(:disabled) { transform: scale(0.97); }");
    expect(motionBlocks(v1, "reduce").inside).toContain(".tn-btn:active:not([disabled]):not(.tn-btn-busy) { transform: none; }");
  });
});

describe("the tick and the moon", () => {
  it("each moves once on a kit spring, only when motion is allowed, and fades under Reduce Motion", () => {
    expect(motionBlocks(v2, "no-preference").inside).toContain("animation: pg-pop var(--motion-spring-pop-duration) var(--motion-spring-pop) both;");
    // The page's body is .tn-root, where the kit turns animation off: the fade must outrank that to be seen.
    expect(motionBlocks(v2, "reduce").inside).toMatch(/\.pg \.pg-tick \{ animation: pg-fade var\(--motion-duration-reduced\)[^}]*!important/);
    expect(motionBlocks(v1, "no-preference").inside).toContain("animation: g-rise var(--motion-spring-smooth-duration) var(--motion-spring-smooth) both;");
    expect(motionBlocks(v1, "reduce").inside).toContain("animation: g-fade var(--motion-duration-reduced)");
    // No hand-written time, no bounce curve, and nothing loops.
    for (const css of [v1, v2]) for (const a of css.match(/animation:[^;}]*[;}]/g) ?? []) expect(a).not.toMatch(/\d+m?s\b|cubic-bezier|bounce|infinite/);
  });

  it("a page or card that arrives still fades under Reduce Motion", () => {
    expect(motionBlocks(v1, "reduce").inside).toContain(".tn-root .g-arrive { animation: g-fade var(--motion-duration-reduced) var(--motion-easing-standard) both !important; }");
  });
});
