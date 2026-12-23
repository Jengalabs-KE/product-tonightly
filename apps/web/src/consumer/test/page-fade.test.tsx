// Page to page: a 150 ms cross-fade, none under Reduce Motion, and going back lands where you were (design/MOTION.md).
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/explore" }));
const { PageFade } = await import("../lib/PageFade");
const css = readFileSync(new URL("../../../app/globals.css", import.meta.url), "utf8");
const block = (q: string) => css.match(new RegExp(`@media \\(prefers-reduced-motion: ${q}\\) \\{\\n([\\s\\S]*?)\\n\\}`))?.[1] ?? "";

describe("page to page", () => {
  it("the mark takes no room and is hidden from screen readers", () => {
    expect(renderToStaticMarkup(<PageFade />)).toMatch(/^<span class="page-fade" style="width:1px" aria-hidden="true"[^>]*><\/span>$/);
    expect(css).toMatch(/\.page-fade \{[^}]*display: block;\s*height: 0;\s*\}/);
  });
  it("fades over the 150 ms token and lets taps through", () => {
    expect(css).toContain("animation-duration: var(--motion-duration-reduced);");
    expect(css).toMatch(/::view-transition \{\s*pointer-events: none;/);
  });
  it("Reduce Motion: no fade, no gliding, no fade for plain links", () => {
    expect(block("reduce")).toMatch(/::view-transition-new\(\*\) \{\s*animation: none !important;/);
    expect(block("no-preference")).toContain("navigation: auto;");
    expect(css.replace(block("no-preference"), "")).not.toMatch(/@view-transition|scroll-behavior/);
  });
  it("only a jump inside the page glides, so going back does not scroll from the top", () => {
    expect(css).toMatch(/html:has\(:target\) \{\s*scroll-behavior: smooth;/);
    expect(css).not.toMatch(/\n\s*html \{\s*scroll-behavior/);
  });
});
