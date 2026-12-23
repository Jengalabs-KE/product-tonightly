// The claim's progress is on phones too, not only beside a wide screen.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../_styles/venue.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

describe("claim progress", () => {
  it("is never hidden as a whole", () => {
    expect(css).not.toMatch(/\.v-claim-steps\s*\{[^}]*display:\s*none/);
  });
  it("on a phone shows the four steps without the small print under each", () => {
    expect(css).toMatch(/@media \(max-width: 1023\.98px\) \{[^@]*\.v-claim-steps \.tn-step-label \+ span \{ display: none !important; \}/);
  });
});
