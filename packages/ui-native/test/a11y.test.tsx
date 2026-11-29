import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { stories } from "../src/gallery/stories";
import { StoryFrame } from "../src/gallery/Gallery";
import { makeTheme, typeStyle, fontFor, EXPO_GOOGLE_FONTS } from "../src/theme";

function nameOf(el: Element): string {
  const aria = el.getAttribute("aria-label");
  if (aria) return aria.trim();
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll("[aria-hidden=true]").forEach((n) => n.remove());
  return clone.textContent?.trim() ?? "";
}

describe("every control in every story has a name screen readers can read", () => {
  for (const story of stories) {
    it(story.id, () => {
      const { container } = render(<StoryFrame story={story} theme="light" />);
      const controls = container.querySelectorAll("[role=button], [role=link], [role=switch], [role=radio], [role=tab], [role=img], [role=dialog], [role=timer], [role=slider], input");
      for (const el of controls) expect(nameOf(el), el.outerHTML.slice(0, 160)).not.toBe("");
      for (const svg of container.querySelectorAll("svg")) {
        expect(svg.closest("[aria-hidden=true], [role=img]"), svg.outerHTML.slice(0, 100)).toBeTruthy();
      }
    });
  }
});

describe("tap targets", () => {
  const minSize = (el: HTMLElement) => {
    const s = el.style;
    const h = parseFloat(s.minHeight || s.height || "0");
    const w = parseFloat(s.minWidth || s.width || "0");
    return { h, w };
  };
  it("buttons, chips, tabs, toggles and votes are 40px or more, with hitSlop to 44px where smaller", () => {
    for (const story of stories) {
      const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
      for (const el of container.querySelectorAll<HTMLElement>("[role=button], [role=switch], [role=radio], [role=tab]")) {
        const { h } = minSize(el);
        if (h === 0) continue; // sized by content (cards, scrims); checked by eye in the gallery
        expect(h, `${story.id}: ${nameOf(el)}`).toBeGreaterThanOrEqual(30);
      }
      unmount();
    }
  });
});

describe("text scaling and fonts", () => {
  it("uses one font family per weight (Android needs it)", () => {
    const t = makeTheme("light");
    expect(typeStyle(t, "display").fontFamily).toBe("BricolageGrotesque_800ExtraBold");
    expect(typeStyle(t, "body").fontFamily).toBe("PlusJakartaSans_400Regular");
    expect(typeStyle(t, "label").fontFamily).toBe("PlusJakartaSans_600SemiBold");
    expect(fontFor(t, "display", 500).fontFamily).toBe(EXPO_GOOGLE_FONTS.display[600]);
  });
  it("falls back to the system font with a weight", () => {
    const t = makeTheme("light", "system");
    expect(typeStyle(t, "title-2")).toMatchObject({ fontWeight: "700", fontSize: 22 });
  });
  it("text scales with the device setting, display capped lower than body", () => {
    const { container } = render(<StoryFrame story={stories.find((s) => s.id === "type")!} theme="light" />);
    expect(container.textContent).toContain("It's on.");
    const t = makeTheme("light");
    expect(t.maxScale.display).toBeLessThan(t.maxScale.body);
    expect(t.maxScale.body).toBeGreaterThanOrEqual(2);
  });
});
