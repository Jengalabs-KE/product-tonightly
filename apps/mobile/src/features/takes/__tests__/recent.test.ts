/** One Take per place per 30 days (#28), checked before writing: the rule as the composer reads it. */
import { describe, expect, it } from "vitest";
import { take } from "../../me/__tests__/b17Fake";
import { recentTakeOn } from "../model";

const PLACE = "8aae4e99-d26a-5382-8c56-7474b0ac7af4";
const OTHER = "8aae4e99-d26a-5382-8c56-000000000009";
const EVENT = "55555555-5555-4555-8555-555555555555";
const NOW = Date.parse("2026-12-13T18:00:00.000Z");
const DAY = 86_400_000;
const mine = (target: Parameters<typeof take>[0]["target"], daysAgo: number) =>
  take({ id: `00000000-0000-4000-8000-${String(daysAgo).padStart(12, "0")}`, mine: true, target, createdAt: new Date(NOW - daysAgo * DAY).toISOString() });

describe("recentTakeOn", () => {
  it("finds your Take on this place from the last 30 days, and the day a new one opens", () => {
    const r = recentTakeOn([mine({ kind: "place", placeId: PLACE }, 3)], { kind: "place", id: PLACE }, NOW);
    expect(r).toMatchObject({ on: "10 Dec", nextFrom: "9 Jan" });
  });

  it("takes the newest when there are two", () => {
    const r = recentTakeOn([mine({ kind: "place", placeId: PLACE }, 20), mine({ kind: "place", placeId: PLACE }, 2)], { kind: "place", id: PLACE }, NOW);
    expect(r?.on).toBe("11 Dec");
  });

  it("not for older Takes, other places, or an event at the venue (it counts on its own)", () => {
    expect(recentTakeOn([mine({ kind: "place", placeId: PLACE }, 31)], { kind: "place", id: PLACE }, NOW)).toBeNull();
    expect(recentTakeOn([mine({ kind: "place", placeId: OTHER }, 1)], { kind: "place", id: PLACE }, NOW)).toBeNull();
    expect(recentTakeOn([mine({ kind: "place", placeId: PLACE }, 1)], { kind: "event", id: EVENT }, NOW)).toBeNull();
    expect(recentTakeOn([mine({ kind: "event", eventId: EVENT }, 1)], { kind: "event", id: EVENT }, NOW)).not.toBeNull();
  });
});
