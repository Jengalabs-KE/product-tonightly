/** Screen claim U55: an old opinion never looks new. */
import { describe, expect, it } from "vitest";
import { pastDay, priceLine } from "../lib/format";

describe("the date on a Take", () => {
  const now = new Date("2026-12-10T09:00:00Z");
  it("is a day and month, with the year when it is not this year", () => {
    expect(pastDay("2026-03-05T09:00:00Z", now)).toBe("5 Mar");
    expect(pastDay("2025-03-05T09:00:00Z", now)).toBe("5 Mar 2025");
  });
});

describe("a place's price says how old the check is (U47)", () => {
  const p = { pricePerHeadMinor: 180_000, currency: "KES", priceBand: 2 };
  const now = new Date("2026-12-23T12:00:00Z");
  const plain = (s: string | null) => s?.replace(/\u00a0/g, " ");
  it("is bare within 7 days, dated by month past it, and says when never checked", () => {
    expect(plain(priceLine({ ...p, lastVerified: "2026-12-20T09:00:00Z" }, now))).toBe("KSh 1,800 a head");
    expect(plain(priceLine({ ...p, lastVerified: "2026-11-02T09:00:00Z" }, now))).toBe("KSh 1,800 a head, as of Nov 2026");
    expect(plain(priceLine({ ...p, lastVerified: null }, now))).toBe("KSh 1,800 a head, not checked");
    expect(plain(priceLine(p, now))).toBe("KSh 1,800 a head");
  });
});
