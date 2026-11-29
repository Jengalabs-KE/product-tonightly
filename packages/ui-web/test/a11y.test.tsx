import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { stories } from "../src/gallery/stories";
import { StoryFrame } from "../src/gallery/Gallery";

/** Accessible name per the simple rules our components use. */
function nameOf(el: Element): string {
  const labelledby = el.getAttribute("aria-labelledby");
  if (labelledby) return labelledby.split(" ").map((id) => el.ownerDocument.getElementById(id)?.textContent ?? "").join(" ").trim();
  const aria = el.getAttribute("aria-label");
  if (aria) return aria.trim();
  if (el instanceof HTMLInputElement && el.id) {
    const lab = el.ownerDocument.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (lab) return lab.textContent?.trim() ?? "";
  }
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll("[aria-hidden=true]").forEach((n) => n.remove());
  return clone.textContent?.trim() ?? "";
}

describe("every control in every story has a name screen readers can read", () => {
  for (const story of stories) {
    it(story.id, () => {
      const { container } = render(<StoryFrame story={story} theme="light" />);
      const controls = container.querySelectorAll("button, a[href], input, [role=switch], [role=radio], [role=tab], [role=img], [role=dialog], [role=timer]");
      for (const el of controls) {
        expect(nameOf(el), el.outerHTML.slice(0, 160)).not.toBe("");
      }
      // Decorative SVG is hidden from screen readers.
      for (const svg of container.querySelectorAll("svg")) {
        const hidden = svg.closest("[aria-hidden=true], [role=img]") || svg.getAttribute("aria-hidden") === "true";
        expect(hidden, svg.outerHTML.slice(0, 120)).toBeTruthy();
      }
    });
  }
});

describe("tap targets and text scaling (kit.css)", () => {
  const css = readFileSync(resolve(__dirname, "../src/styles/kit.css"), "utf8");
  const rule = (sel: string) => {
    const m = new RegExp(`(^|\\n|\\})\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`).exec(css);
    if (!m) throw new Error(`No rule for ${sel}`);
    return m[2]!;
  };
  const rem = (decl: string, prop: string) => {
    const m = new RegExp(`(?:^|;|\\s)${prop}:\\s*([\\d.]+)rem`).exec(decl);
    return m ? Number(m[1]) * 16 : NaN;
  };
  it("primary buttons are 52px tall", () => expect(rem(rule(".tn-btn"), "min-height")).toBe(52));
  it("controls are at least 40px (DESIGN-NOTES), most 44px", () => {
    expect(rem(rule(".tn-ibtn"), "width")).toBeGreaterThanOrEqual(40);
    expect(rem(rule(".tn-hud-opt"), "min-height")).toBeGreaterThanOrEqual(44);
    expect(rem(rule(".tn-tab"), "min-height")).toBeGreaterThanOrEqual(44);
    expect(rem(rule(".tn-field-box"), "min-height")).toBeGreaterThanOrEqual(44);
    expect(rem(rule(".tn-toggle-wrap"), "min-height")).toBeGreaterThanOrEqual(44);
    expect(rem(rule(".tn-range-track"), "height")).toBeGreaterThanOrEqual(44);
  });
  it("small buttons and chips pad their hit area out to 44px", () => {
    // sm 38px + 2 * 6px pad = 50; xs 32 + 12 = 44; chip-sm 30 + 2 * 7 = 44
    expect(css).toMatch(/\.tn-btn-sm::after, \.tn-btn-xs::after \{ content: ""; position: absolute; inset: -0\.375rem/);
    expect(rem(rule(".tn-btn-xs"), "min-height") + 12).toBeGreaterThanOrEqual(44);
    expect(css).toMatch(/\.tn-chip-sm::after \{ inset: -0\.4375rem 0; \}/);
  });
  it("font sizes are in rem or tokens, never px, so text follows the user's setting", () => {
    const fontPx = css.match(/font(-size)?:[^;]*\d+px/g) ?? [];
    expect(fontPx).toEqual([]);
  });
  it("respects Reduce Motion", () => expect(css).toContain("prefers-reduced-motion: reduce"));
});
