import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("../../design/prototype-v2/screens-discover.js", import.meta.url), "utf8");

describe("prototype discover screens", () => {
  it("filters: the can't-confirm row is on, locked, and says why", () => {
    const row = src.split("\n").find((l) => l.includes("title: 'Hide places that can’t confirm'")) ?? "";
    expect(row).toContain("On because Peanuts is set to Severe · change in Tune Tilly");
    expect(row).toContain("toggle(true, { disabled: true })");
    expect(row).not.toContain("sw: false");
  });

  it("menu: Severe allergy hides every unconfirmed dish, and the two counts agree", () => {
    const banner = /(\d+) of (\d+) dishes confirmed\. The other (\d+) are hidden for you/.exec(src);
    const hidden = /(\d+) dishes hidden: (\d+) with peanuts or shellfish, (\d+) not confirmed \(Peanuts is set to Severe\)/.exec(src);
    expect(banner).not.toBeNull();
    expect(hidden).not.toBeNull();
    const [, conf, total, unconfBanner] = banner!.map(Number);
    const [, hiddenAll, allergen, unconfHidden] = hidden!.map(Number);
    expect(total! - conf!).toBe(unconfBanner);
    expect(unconfHidden).toBe(unconfBanner); // all unconfirmed are hidden, none shown
    expect(hiddenAll).toBe(allergen! + unconfHidden!);
    expect(src).not.toContain("Chicken malai kebab");
  });
});
