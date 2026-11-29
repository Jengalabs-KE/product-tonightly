import { describe, expect, it } from "vitest";
import { estimateMinutes } from "../src/estimate.js";
import { BAND, TRIPS } from "./trips.js";

const results = TRIPS.map((t) => {
  const got = estimateMinutes(t.from, t.to, new Date(t.at));
  return { ...t, got, rel: (got - t.expected) / t.expected };
});

describe("30 reference Nairobi trips", () => {
  it("has 30 trips", () => {
    expect(TRIPS).toHaveLength(30);
  });

  it.each(results.map((r) => [r.name, r] as const))("%s", (_name, r) => {
    const allowed = Math.max(BAND.absoluteMinutes, BAND.relative * r.expected);
    expect(Math.abs(r.got - r.expected), `estimated ${r.got} min, judged ${r.expected} min`).toBeLessThanOrEqual(allowed);
  });

  it(`median error is at most ${BAND.medianRelative * 100}%`, () => {
    const abs = results.map((r) => Math.abs(r.rel)).sort((a, b) => a - b);
    const median = (abs[14]! + abs[15]!) / 2;
    expect(median).toBeLessThanOrEqual(BAND.medianRelative);
  });

  it(`mean bias is within ±${BAND.meanBias * 100}%`, () => {
    const bias = results.reduce((s, r) => s + r.rel, 0) / results.length;
    expect(Math.abs(bias)).toBeLessThanOrEqual(BAND.meanBias);
  });
});
