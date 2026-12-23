/** Screen claim U55: an old opinion never looks new. */
import { describe, expect, it } from "vitest";
import { pastDay } from "../lib/format";

describe("the date on a Take", () => {
  const now = new Date("2026-12-10T09:00:00Z");
  it("is a day and month, with the year when it is not this year", () => {
    expect(pastDay("2026-03-05T09:00:00Z", now)).toBe("5 Mar");
    expect(pastDay("2025-03-05T09:00:00Z", now)).toBe("5 Mar 2025");
  });
});
