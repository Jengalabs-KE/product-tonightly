// react-native-web honours aria-* on any element, so DOM-based tests cannot catch what iOS and Android drop.
// This test reads the component source and checks the props a real device needs.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const dir = resolve(__dirname, "../src/components");
const files = readdirSync(dir).filter((f) => f.endsWith(".tsx")).map((f) => [f, readFileSync(resolve(dir, f), "utf8")] as const);

/** Opening tags of View-like elements, with their attributes (multi-line). */
function viewTags(src: string): string[] {
  return [...src.matchAll(/<(View|Animated\.View)\b([^>]|=>)*?>/gs)].map((m) => m[0]);
}

// Containers announce a name but must stay non-accessible so their children (buttons, radios, tabs) stay reachable.
const CONTAINER_ROLES = /role="(tablist|radiogroup|group|list|dialog)"/;

describe("labelled native views are exposed to screen readers", () => {
  for (const [file, src] of files) {
    it(file, () => {
      for (const tag of viewTags(src)) {
        const labelled = /\brole=|aria-label=|accessibilityActions=|accessibilityValue=|\{\.\.\.a11y\b/.test(tag);
        if (!labelled || CONTAINER_ROLES.test(tag) || /aria-hidden/.test(tag)) continue;
        // A spread helper ({...a11y}) counts when the file's helper sets accessible: true for labelled cases.
        const viaHelper = /\{\.\.\.a11y\b/.test(tag) && /accessible: true, role: "img"/.test(src);
        expect(/\baccessible\b/.test(tag) || viaHelper, `${file}: ${tag.slice(0, 140)}`).toBe(true);
      }
    });
  }
});

describe("only props React Native supports on device", () => {
  for (const [file, src] of files) {
    it(file, () => {
      expect(src, `${file} uses aria-pressed (not in RN; use aria-selected or aria-checked)`).not.toMatch(/aria-pressed/);
      expect(src, `${file} uses aria-invalid (not in RN)`).not.toMatch(/aria-invalid/);
      expect(src, `${file} puts aria-live on the kit Text (not forwarded)`).not.toMatch(/<Text[^>]*aria-live/);
    });
  }
});
