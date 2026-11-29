import { describe, expect, it } from "vitest";
import { estimateMinutes, estimateTrip } from "../src/estimate.js";
import { haversineKm } from "../src/distance.js";
import { P } from "./trips.js";

const WED_RUSH = new Date("2026-12-02T18:00:00+03:00");
const WED_NOON = new Date("2026-12-02T12:00:00+03:00");
const SAT_LATE = new Date("2026-12-05T23:30:00+03:00");

describe("haversineKm", () => {
  it("matches a known distance (CBD to Westlands, about 3.87 km)", () => {
    expect(haversineKm(P.kicc, P.sarit)).toBeCloseTo(3.87, 1);
  });
  it("is symmetric and zero for the same point", () => {
    expect(haversineKm(P.yaya, P.sarit)).toBeCloseTo(haversineKm(P.sarit, P.yaya), 10);
    expect(haversineKm(P.yaya, P.yaya)).toBe(0);
  });
});

describe("estimateMinutes", () => {
  it("returns whole minutes, at least 1", () => {
    const m = estimateMinutes(P.sarit, P.sarit, WED_NOON);
    expect(m).toBe(1);
    expect(Number.isInteger(estimateMinutes(P.sarit, P.kicc, WED_NOON))).toBe(true);
  });

  it("is slower in rush hour than at noon, and fastest late at night", () => {
    const rush = estimateMinutes(P.yaya, P.sarit, WED_RUSH);
    const noon = estimateMinutes(P.yaya, P.sarit, WED_NOON);
    const late = estimateMinutes(P.yaya, P.sarit, SAT_LATE);
    expect(rush).toBeGreaterThan(noon);
    expect(noon).toBeGreaterThan(late);
  });

  it("grows with distance", () => {
    const near = estimateMinutes(P.yaya, P.othayaRd, WED_NOON);
    const mid = estimateMinutes(P.yaya, P.sarit, WED_NOON);
    const far = estimateMinutes(P.yaya, P.hubKaren, WED_NOON);
    expect(near).toBeLessThan(mid);
    expect(mid).toBeLessThan(far);
  });

  it("makes Friday evening rush the slowest", () => {
    const wed = estimateMinutes(P.hubKaren, P.sarit, WED_RUSH);
    const fri = estimateMinutes(P.hubKaren, P.sarit, new Date("2026-12-04T18:00:00+03:00"));
    expect(fri).toBeGreaterThan(wed);
  });

  it("slows rush-hour trips that start or end in the CBD", () => {
    // Same straight-line distance class, one end in the core.
    const core = estimateTrip(P.kicc, P.sarit, WED_RUSH);
    const plain = estimateTrip(P.yaya, P.sarit, WED_RUSH);
    expect(core.minutes / core.roadKm).toBeGreaterThan(plain.minutes / plain.roadKm);
  });

  it("gives the same answer both ways (no one-way roads in the model)", () => {
    expect(estimateMinutes(P.southB, P.sarit, WED_RUSH)).toBe(estimateMinutes(P.sarit, P.southB, WED_RUSH));
  });

  it("can walk", () => {
    const t = estimateTrip(P.sarit, P.westgate, WED_RUSH, { mode: "walk" });
    expect(t.mode).toBe("walk");
    expect(t.minutes).toBeGreaterThan(3);
    expect(t.minutes).toBeLessThan(10);
  });

  it("returns a range around the best guess, wider in rush hour", () => {
    const r = estimateTrip(P.hubKaren, P.sarit, WED_RUSH);
    const n = estimateTrip(P.hubKaren, P.sarit, WED_NOON);
    expect(r.low).toBeLessThan(r.minutes);
    expect(r.high).toBeGreaterThan(r.minutes);
    expect((r.high - r.low) / r.minutes).toBeGreaterThan((n.high - n.low) / n.minutes);
    expect(r.source).toBe("estimate");
  });

  it("refuses bad input", () => {
    expect(() => estimateMinutes({ lat: Number.NaN, lng: 0 }, P.sarit, WED_NOON)).toThrow(RangeError);
    expect(() => estimateMinutes(P.sarit, P.kicc, new Date("bad"))).toThrow(RangeError);
  });

  it("takes factor overrides", () => {
    const slow = estimateMinutes(P.yaya, P.sarit, WED_NOON, { factors: { speedKmh: { day: 10 } as never } });
    expect(slow).toBeGreaterThan(estimateMinutes(P.yaya, P.sarit, WED_NOON));
  });
});
