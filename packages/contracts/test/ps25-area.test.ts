import { describe, expect, it } from "vitest";
import { AreaList, AreaListQuery, EventListQuery, FeedQuery, PlaceSearchQuery, routes } from "../src/index";

/** ps25: an optional area on places, events and feeds, and the public list of a city's areas. Made-up IDs. */
const AREA = "00000000-0000-4000-8000-0000000000a1";

describe("areaId narrows places, events and feeds (ps25)", () => {
  it("is accepted on GET /places, GET /events and the feeds", () => {
    expect(PlaceSearchQuery.parse({ areaId: AREA }).areaId).toBe(AREA);
    expect(EventListQuery.parse({ areaId: AREA }).areaId).toBe(AREA);
    expect(FeedQuery.parse({ areaId: AREA }).areaId).toBe(AREA);
  });
  it("is optional: leaving it out changes nothing", () => {
    expect(PlaceSearchQuery.parse({})).toEqual({ radiusM: 3000, limit: 20 });
    expect(EventListQuery.parse({})).toEqual({ limit: 30 });
    expect(FeedQuery.parse({}).areaId).toBeUndefined();
  });
  it("must be an ID, not a name", () => {
    expect(PlaceSearchQuery.safeParse({ areaId: "westlands" }).success).toBe(false);
    expect(EventListQuery.safeParse({ areaId: "westlands" }).success).toBe(false);
    expect(FeedQuery.safeParse({ areaId: "westlands" }).success).toBe(false);
  });
});

describe("GET /areas (ps25)", () => {
  it("is a public read route", () => {
    expect(routes.listAreas.method).toBe("GET");
    expect(routes.listAreas.path).toBe("/areas");
    expect(routes.listAreas.access).toBe("public");
  });
  it("defaults to Nairobi and takes a city by slug or ID", () => {
    expect(AreaListQuery.parse({})).toEqual({ city: "nairobi" });
    expect(AreaListQuery.parse({ cityId: AREA }).cityId).toBe(AREA);
    expect(AreaListQuery.safeParse({ city: "Nairobi City" }).success).toBe(false);
    expect(AreaListQuery.safeParse({ other: "x" }).success).toBe(false);
  });
  it("returns id, name and slug for each area (Westlands, Kilimani and Karen in Nairobi)", () => {
    const body = {
      areas: [
        { id: "00000000-0000-4000-8000-0000000000a3", name: "Karen", slug: "karen" },
        { id: "00000000-0000-4000-8000-0000000000a2", name: "Kilimani", slug: "kilimani" },
        { id: AREA, name: "Westlands", slug: "westlands" },
      ],
    };
    const parsed = AreaList.parse(body);
    expect(parsed.areas.map((a) => a.slug)).toEqual(["karen", "kilimani", "westlands"]);
    expect(AreaList.safeParse({ areas: [{ id: AREA, name: "Westlands" }] }).success).toBe(false);
  });
});
