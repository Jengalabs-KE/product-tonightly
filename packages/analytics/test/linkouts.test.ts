import { describe, expect, it } from "vitest";
import { addDays, linkoutDay, linkoutTotals, MemoryLinkoutStore } from "../src/linkouts";

const place = { kind: "place" as const, id: "p1" };

describe("link-out counts", () => {
  it("days are kept in the listing's time zone", () => {
    expect(linkoutDay(new Date("2026-12-02T20:59:00Z"))).toBe("2026-12-02");
    expect(linkoutDay(new Date("2026-12-02T21:00:00Z"))).toBe("2026-12-03");
    expect(linkoutDay(new Date("2026-12-02T21:00:00Z"), "UTC")).toBe("2026-12-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts a visitor once per target per day; null keys count every tap", async () => {
    const s = new MemoryLinkoutStore();
    expect(await s.record({ subject: place, target: "ticket", day: "2026-12-02", visitorKey: "k1" })).toBe(true);
    expect(await s.record({ subject: place, target: "ticket", day: "2026-12-02", visitorKey: "k1" })).toBe(false);
    expect(await s.record({ subject: place, target: "directions", day: "2026-12-02", visitorKey: "k1" })).toBe(true);
    expect(await s.record({ subject: { kind: "event", id: "p1" }, target: "ticket", day: "2026-12-02", visitorKey: "k1" })).toBe(true);
    expect(await s.record({ subject: place, target: "ticket", day: "2026-12-02", visitorKey: null })).toBe(true);
    expect(await s.record({ subject: place, target: "ticket", day: "2026-12-02", visitorKey: null })).toBe(true);
    const rows = await s.daily(place, "2026-12-01", "2026-12-02");
    expect(rows).toEqual([
      { day: "2026-12-02", target: "directions", clicks: 1 },
      { day: "2026-12-02", target: "ticket", clicks: 3 },
    ]);
    expect(linkoutTotals(rows)).toEqual({ ticket: 3, venue_site: 0, directions: 1, ride: 0 });
  });

  it("drops visitor keys after two days but keeps the counts", async () => {
    const s = new MemoryLinkoutStore();
    await s.record({ subject: place, target: "ticket", day: "2026-12-01", visitorKey: "k1" });
    await s.record({ subject: place, target: "ticket", day: "2026-12-04", visitorKey: "k2" });
    expect(s.dump().seen.map(([d]) => d)).toEqual(["2026-12-04"]);
    expect(linkoutTotals(await s.daily(place, "2026-12-01", "2026-12-04")).ticket).toBe(2);
  });
});
