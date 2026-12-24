import { describe, expect, it } from "vitest";
import { decidesAtClose, skipsConfirm } from "../src/vote-close";

const start = Date.parse("2026-12-04T17:00:00.000Z");
const before = (min: number) => new Date(start - min * 60_000).toISOString();

describe("a vote that closes near the start", () => {
  it.each([[60, false], [20, false], [19, true], [5, true], [0, true]])("%i minutes before: decided straight away is %s", (min, near) => {
    expect(decidesAtClose(before(min), new Date(start).toISOString())).toBe(near);
  });

  it("reads the API's own times, and says nothing once voting has closed or when there is no vote", () => {
    const now = start - 60 * 60_000;
    expect(skipsConfirm({ cutoff: before(10), lockAt: before(10) }, now)).toBe(true);
    expect(skipsConfirm({ cutoff: before(30), lockAt: before(15) }, now)).toBe(false);
    expect(skipsConfirm({ cutoff: before(10), lockAt: before(10) }, start - 9 * 60_000)).toBe(false);
    expect(skipsConfirm({ cutoff: null, lockAt: null }, now)).toBe(false);
    expect(skipsConfirm(null, now)).toBe(false);
  });
});
