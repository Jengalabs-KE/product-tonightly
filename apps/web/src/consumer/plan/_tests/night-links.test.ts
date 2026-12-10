// A plan's cards open the night screen on the night, and the plan page the rest of the time.
import { afterEach, describe, expect, it, vi } from "vitest";
import { onTheNight, planHref } from "../words";
import { draw } from "./views";
import { NOW } from "./world";

// 8pm in Nairobi on 5 December.
const EVENING = new Date("2026-12-05T17:00:00Z");
const plan = { id: "p1", status: "locked" as const, planDate: "2026-12-05" };

describe("the way to the night screen", () => {
  it("all of the plan's date, and until 6am the next morning", () => {
    for (const at of ["2026-12-04T21:00:00Z", "2026-12-05T17:00:00Z", "2026-12-06T02:59:00Z"]) expect(onTheNight(plan, new Date(at)), at).toBe(true);
    for (const at of ["2026-12-04T20:59:00Z", "2026-12-06T03:00:00Z", "2026-12-06T17:00:00Z"]) expect(onTheNight(plan, new Date(at)), at).toBe(false);
  });
  it("only once the plan is decided and has a date", () => {
    for (const status of ["booking", "booked", "happened"] as const) expect(onTheNight({ ...plan, status }, EVENING)).toBe(true);
    for (const status of ["draft", "gathering", "voting", "cancelled", "expired"] as const) expect(onTheNight({ ...plan, status }, EVENING)).toBe(false);
    expect(onTheNight({ ...plan, planDate: null }, EVENING)).toBe(false);
  });
  it("sends the card to the night, else to the plan", () => {
    expect(planHref({ ...plan, planDate: "1999-01-01" })).toBe("/plans/p1");
    expect(planHref({ ...plan, planDate: null })).toBe("/plans/p1");
  });
});

describe("the plan page", () => {
  afterEach(() => vi.setSystemTime(new Date(NOW)));
  const night = 'href="/night/44444444-4444-4444-8444-444444444444"';
  it("links to the night screen on the night only", () => {
    expect(draw("plan-itson")).not.toContain(night);
    vi.setSystemTime(EVENING);
    const html = draw("plan-itson");
    expect(html).toContain(night);
    expect(html).toContain("Open the night");
  });
});
