import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isDrinksOffer } from "../src/nightlife";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("bars, clubs and drinks offers", () => {
  it("follows the same rule as the feeds", () => {
    const copy = read("../src/nightlife.ts").split("\n").slice(2).join("\n");
    expect(copy).toBe(read("../../../packages/ranking/src/engine/nightlife.ts"));
  });

  it("knows an offer on alcohol from an offer on food", () => {
    expect(isDrinksOffer({ category: "food", title: "2-for-1 cocktails" })).toBe(true);
    expect(isDrinksOffer({ category: "drinks", title: "Half-price wings" })).toBe(true);
    expect(isDrinksOffer({ category: "food", title: "Free soft drink with lunch" })).toBe(false);
  });
});
