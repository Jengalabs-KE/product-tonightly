import { describe, expect, it } from "vitest";
import { quickTagSlugs, tagLabelOf, toggle, MAX_TAGS, VIBE_SLUGS } from "../model";

/** The shared tag list as GET /tags gives it (a cut of the seed). */
const GROUPS = [
  { group: "time", tags: [{ slug: "dinner" }] },
  { group: "company", tags: [{ slug: "with-friends" }, { slug: "with-family" }, { slug: "good-for-dates" }, { slug: "big-groups" }] },
  { group: "taste", tags: [{ slug: "tasty" }, { slug: "delicious" }] },
  { group: "vibe", tags: [{ slug: "chill" }, { slug: "casual" }, { slug: "fine-dining" }] },
  { group: "music", tags: [{ slug: "nice-music" }] },
  { group: "meal", tags: [{ slug: "quick-bite" }] },
  { group: "service", tags: [{ slug: "great-service" }] },
];

describe("the composer's tag row (pt26)", () => {
  it("offers the four vibe tags first, in order", () => {
    const row = quickTagSlugs(GROUPS, []);
    expect(row.slice(0, 4)).toEqual(["good-for-dates", "chill", "with-friends", "quick-bite"]);
    expect(row).toHaveLength(8);
    expect(new Set(row).size).toBe(row.length);
  });

  it("keeps the vibes in place when picked, and adds other picks after them", () => {
    const picked = toggle(toggle([], "chill", MAX_TAGS), "rooftop", MAX_TAGS);
    const row = quickTagSlugs(GROUPS, picked);
    expect(row.slice(0, 5)).toEqual(["good-for-dates", "chill", "with-friends", "quick-bite", "rooftop"]);
  });

  it("does not offer a vibe tag the shared list does not have", () => {
    const row = quickTagSlugs(GROUPS.filter((g) => g.group !== "meal"), []);
    expect(row).not.toContain("quick-bite");
    expect(row.slice(0, 3)).toEqual(["good-for-dates", "chill", "with-friends"]);
  });

  it("with no tag list yet, shows only what is picked", () => {
    expect(quickTagSlugs([], ["chill"])).toEqual(["chill"]);
  });

  it("names the vibe tags as Explore does", () => {
    expect(VIBE_SLUGS.map((s) => tagLabelOf(s, "x"))).toEqual(["Date night", "Chill", "With friends", "Quick bite"]);
    expect(tagLabelOf("tasty", "Tasty")).toBe("Tasty");
    expect(tagLabelOf("tasty")).toBe("tasty");
  });
});
