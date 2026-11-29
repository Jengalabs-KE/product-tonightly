import { describe, expect, it } from "vitest";
import { BROWSE_CATEGORIES, countFor, formatCount, tonightLabel } from "../lib/tonight";

describe("tonight helpers", () => {
  it("labels the moment", () => {
    expect(tonightLabel(new Date(2026, 10, 27, 19, 0))).toBe("FRIDAY NIGHT · NAIROBI");
    expect(tonightLabel(new Date(2026, 10, 28, 1, 0))).toBe("SATURDAY LATE NIGHT · NAIROBI");
  });

  it("shows the 10 top-level categories, not the everyday catch-all", () => {
    expect(BROWSE_CATEGORIES).toHaveLength(10);
    expect(BROWSE_CATEGORIES).not.toContain("other");
  });

  it("formats counts and finds them", () => {
    expect(formatCount(57837)).toBe("57,837");
    expect(countFor(null, "food")).toBeNull();
    expect(countFor([{ category: "food", count: 3 }], "drinks")).toBe(0);
  });
});
