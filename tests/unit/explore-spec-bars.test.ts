import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Spec checks for docs/product/20-explore-and-things-to-do.md (pexspec fix2).
const spec = readFileSync(new URL("../../docs/product/20-explore-and-things-to-do.md", import.meta.url), "utf8");
const lines = spec.split("\n");
const line = (needle: string) => lines.find((l) => l.includes(needle)) ?? "";

describe("explore spec: bars and clubs", () => {
  it("states one rule for a place that has a live Bars and clubs thing to do", () => {
    expect(spec).toContain("One bar, one card");
    expect(spec).toContain("shown only as that thing to do in Explore");
  });

  it("says how kinds and categories treat bars", () => {
    expect(spec).toMatch(/`kinds: \[place\]`[^\n]*(no bars|never returns a bar|leaves out)/);
    expect(spec).toMatch(/`categories`[^\n]*rooftop_bar[^\n]*Bars and clubs/);
  });

  it("ranks places and things to do together on Tonight", () => {
    const row = line("| Tonight | 17:00 to 05:00");
    expect(row).toContain("then places and things to do together by score");
    expect(row).not.toContain("then places, then things to do");
  });

  it("Ask 3 and Ask 7 follow the rules", () => {
    const ask7 = lines.findIndex((l) => l.startsWith("### Ask 7"));
    const request = lines.slice(ask7, ask7 + 6).find((l) => l.startsWith("- **Request:**")) ?? "";
    expect(request).not.toContain("kinds: [place]");
    expect(request).toContain("kinds: [activity]");
    const ask3 = lines.find((l) => l.includes("Tonight in Westlands for 4, under KES 2,000 a head.")) ?? "";
    expect(ask3).toContain("Events first, then the rest by score.");
    expect(ask3).toContain("bowling at \"Strike Lanes\" (thing to do); \"Mama Grill\" (place)");
  });
});
