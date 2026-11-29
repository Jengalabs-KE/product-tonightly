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
const CONTAINER_ROLES = /role="(tablist|radiogroup|group|list|dialog|alert)"/;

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

/** The JSX between an `accessible` View's opening tag and its matching close. */
function accessibleBodies(src: string): string[] {
  const out: string[] = [];
  const re = /<(View|Animated\.View)\b(?:[^>]|=>)*?\baccessible\b(?:[^>]|=>)*?>/gs;
  for (const m of src.matchAll(re)) {
    if (m[0].endsWith("/>") || /accessible=\{typeof children === "string"\}/.test(m[0])) continue;
    const tag = m[1]!;
    let depth = 1;
    let i = m.index! + m[0].length;
    // Whole opening tags (attributes may hold "=>"), so self-closing ones can be skipped.
    const open = new RegExp(`<${tag.replace(".", "\\.")}\\b(?:[^>]|=>)*?>`, "gs");
    const close = `</${tag}>`;
    while (depth > 0 && i < src.length) {
      const nextClose = src.indexOf(close, i);
      if (nextClose < 0) break;
      open.lastIndex = i;
      const o = open.exec(src);
      if (o && o.index < nextClose) { if (!o[0].endsWith("/>")) depth++; i = o.index + o[0].length; } else { depth--; i = nextClose + close.length; }
    }
    out.push(src.slice(m.index!, i));
  }
  return out;
}

describe("an accessible view never wraps controls (iOS hides them inside it)", () => {
  for (const [file, src] of files) {
    it(file, () => {
      for (const body of accessibleBodies(src)) {
        // Children rendered straight into a Text are words, not controls.
        const code = body.replace(/>\{children\}<\/Text>/g, ">");
        expect(code, `${file}: ${body.slice(0, 120)}`).not.toMatch(/<(Pressable|Button|IconButton|Chip|TextInput|SourceLine)\b|\{children\}|\{footer\}/);
      }
    });
  }
});
