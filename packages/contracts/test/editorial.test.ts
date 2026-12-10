import { describe, expect, it } from "vitest";
import { EditorialQuery, EditorialResponse, editorialMonth, routes } from "../src";

/** The editorial lane's contract (ps29). Ids are made up. */
const AREA = "00000000-0000-4000-8000-0000000ea001";
const PLACE = "00000000-0000-4000-8000-0000000eb001";

describe("GET /editorial", () => {
  it("is a public read that takes an area id and nothing else", () => {
    expect(routes.getEditorial).toMatchObject({ method: "GET", path: "/editorial", access: "public", limit: "read", status: 200 });
    expect(EditorialQuery.safeParse({ areaId: AREA }).success).toBe(true);
    expect(EditorialQuery.safeParse({}).success).toBe(false);
    expect(EditorialQuery.safeParse({ areaId: "nairobi" }).success).toBe(false);
    expect(EditorialQuery.safeParse({ areaId: AREA, month: "2026-11-01" }).success).toBe(false);
  });

  it("answers the month, then the picks with their reason and place card", () => {
    const card = {
      id: PLACE, name: "Fixture Place", category: "food", subcategory: null, location: { lat: -1.27, lng: 36.8 }, areaId: AREA,
      priceBand: 2, pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: false, distanceM: null,
    };
    expect(EditorialResponse.safeParse({ areaId: AREA, month: "2026-12-01", items: [] }).success).toBe(true);
    expect(EditorialResponse.safeParse({ areaId: AREA, month: "2026-12-01", items: [{ position: 1, reason: "A good reason", place: card }] }).success).toBe(true);
    expect(EditorialResponse.safeParse({ areaId: AREA, month: "2026-12-15", items: [] }).success).toBe(false);
    expect(EditorialResponse.safeParse({ areaId: AREA, month: "2026-12-01", items: [{ position: 0, reason: "x", place: card }] }).success).toBe(false);
  });

  it("the month turns at midnight Nairobi time, not UTC", () => {
    expect(editorialMonth(new Date("2026-12-31T20:59:59Z"))).toBe("2026-12-01");
    expect(editorialMonth(new Date("2026-12-31T21:00:00Z"))).toBe("2027-01-01");
    expect(editorialMonth(new Date("2026-12-31T21:00:00Z"), "UTC")).toBe("2026-12-01");
  });
});
