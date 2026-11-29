import { describe, expect, it } from "vitest";
import {
  AREAS,
  AREAS_GEOJSON,
  AREA_ATTRIBUTION,
  LAUNCH_AREAS,
  areaById,
  findArea,
  matchAreaName,
  nearestArea,
  snapToArea,
} from "../src/areas.js";
import { P } from "./trips.js";

describe("area data", () => {
  it("has the nine launch areas, in launch order", () => {
    expect(LAUNCH_AREAS.map((a) => a.id)).toEqual([
      "cbd",
      "westlands",
      "parklands",
      "gigiri",
      "lavington",
      "kileleshwa",
      "kilimani",
      "karen",
      "south-b-c",
    ]);
    for (const a of LAUNCH_AREAS) expect(a.status).toBe("draft");
  });

  it("covers the rest of Nairobi with wards and has unique ids", () => {
    expect(AREAS.length).toBeGreaterThan(80);
    expect(new Set(AREAS.map((a) => a.id)).size).toBe(AREAS.length);
  });

  it("records the licence and attribution", () => {
    expect(AREAS_GEOJSON.licence).toMatch(/CC BY 4\.0/);
    expect(AREA_ATTRIBUTION).toMatch(/geoBoundaries/);
  });

  it("puts each area's centre inside its own area", () => {
    for (const a of AREAS) expect(findArea(a.centre)?.id, a.id).toBe(a.id);
  });

  it("adds up to about Nairobi County's 696 km²", () => {
    const total = AREAS.reduce((s, a) => s + a.areaKm2, 0);
    expect(total).toBeGreaterThan(640);
    expect(total).toBeLessThan(740);
  });
});

describe("findArea", () => {
  const cases: [keyof typeof P, string][] = [
    ["sarit", "westlands"],
    ["westgate", "westlands"],
    ["abcPlace", "westlands"],
    ["kicc", "cbd"],
    ["yaya", "kilimani"],
    ["prestige", "kilimani"],
    ["hurlingham", "kilimani"],
    ["othayaRd", "kileleshwa"],
    ["riverside", "kileleshwa"],
    ["lavingtonMall", "lavington"],
    ["hubKaren", "karen"],
    ["villageMarket", "gigiri"],
    ["unGigiri", "gigiri"],
    ["agaKhan", "parklands"],
    ["southB", "south-b-c"],
  ];
  it.each(cases)("%s is in %s", (place, id) => {
    expect(findArea(P[place])?.id).toBe(id);
  });

  it("known limit: ward names do not follow everyday names (Upper Hill sits in Woodley ward)", () => {
    expect(findArea(P.upperHill)?.id).toBe("woodley-kenyatta-golf");
  });

  it("returns null outside Nairobi County", () => {
    expect(findArea({ lat: -4.0435, lng: 39.6682 })).toBeNull(); // Mombasa
    expect(findArea({ lat: 51.5, lng: -0.12 })).toBeNull();
  });

  it("rejects bad input instead of guessing", () => {
    expect(() => findArea({ lat: Number.NaN, lng: 36.8 })).toThrow(RangeError);
    expect(() => findArea({ lat: 95, lng: 36.8 })).toThrow(RangeError);
  });
});

describe("nearestArea", () => {
  it("returns distance 0 inside an area", () => {
    expect(nearestArea(P.sarit)).toEqual({ area: areaById("westlands"), distanceKm: 0 });
  });

  it("finds the closest area just outside the county line", () => {
    const hit = nearestArea(P.twoRivers, 3);
    expect(hit).not.toBeNull();
    expect(hit!.distanceKm).toBeGreaterThanOrEqual(0);
    expect(hit!.distanceKm).toBeLessThan(3);
  });

  it("gives up beyond maxKm", () => {
    expect(nearestArea({ lat: -0.3031, lng: 36.08 }, 3)).toBeNull(); // Nakuru
  });
});

describe("matchAreaName", () => {
  it.each([
    ["Westlands", "westlands"],
    ["kili", "kilimani"],
    ["  South C ", "south-b-c"],
    ["town", "cbd"],
    ["Milimani", "milimani"],
    ["Parklands/Highridge", null],
    ["Mombasa", null],
  ])("%s → %s", (text, id) => {
    expect(matchAreaName(text)?.id ?? null).toBe(id);
  });
});

describe("snapToArea", () => {
  it("replaces a private point with its area's centre", () => {
    const snapped = snapToArea(P.yaya);
    expect(snapped?.area.id).toBe("kilimani");
    expect(snapped?.point).toEqual(areaById("kilimani")!.centre);
  });
});
