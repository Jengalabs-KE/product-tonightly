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

  const rule = (start: string) => lines.find((l) => l.startsWith(start)) ?? "";
  const placeRule = rule("- `kinds: [place]`");
  const catRule = rule("- `categories`:");
  const allRule = rule("- All kinds");

  it("a bar with no live thing to do is returned by a bar category as a place, even with kinds: [place]", () => {
    expect(catRule).toContain("drinks-bars");
    expect(catRule).toContain("rooftop_bar");
    expect(catRule).not.toContain("never match the place");
    expect(catRule).toMatch(/no live[^\n]*as the place/);
    expect(placeRule).toMatch(/returns a bar that has no live/);
  });

  it("a bar with a live thing to do is returned once, as the thing to do", () => {
    expect(catRule).toMatch(/once/);
    expect(catRule).toMatch(/live `Bars and clubs` thing to do[^\n]*as the thing to do/);
    expect(allRule).toMatch(/once/);
  });

  it("kinds: [place] leaves out only bars that have a live thing to do", () => {
    expect(placeRule).toMatch(/leaves out only bars that have a live/);
    expect(placeRule).not.toContain("never returns a bar");
    expect(placeRule).not.toContain("Ask for `kinds: [activity]` to get bars and clubs");
  });

  it("rooftop_bar narrows to rooftops because the thing to do carries its place's category", () => {
    expect(catRule).toMatch(/carries its place's category/);
    expect(catRule).toMatch(/rooftop_bar[^\n]*drinks-rooftops|drinks-rooftops[^\n]*rooftop_bar/);
    expect(catRule).toMatch(/narrow[^\n]*rooftop/);
    expect(catRule).toMatch(/no place row/);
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
    expect(request).toContain("kinds: [activity, place]");
    const ask3 = lines.find((l) => l.includes("Tonight in Westlands for 4, under KES 2,000 a head.")) ?? "";
    expect(ask3).toContain("Events first, then the rest by score.");
    expect(ask3).toContain("bowling at \"Strike Lanes\" (thing to do); \"Mama Grill\" (place)");
  });
});
