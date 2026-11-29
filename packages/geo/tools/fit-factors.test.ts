/* eslint-disable @typescript-eslint/no-explicit-any -- dev-only factor-fitting tool */
/**
 * Re-fits the estimator factors to the reference trips (coordinate descent on
 * squared log error, plus a penalty per trip outside the band). Prints the
 * result; it does not write it. Run: npm run fit. Round the output by hand.
 */
import { test } from "vitest";
import { DEFAULT_FACTORS, estimateTrip, type EstimatorFactors } from "../src/estimate.js";
import { TRIPS } from "../test/trips.js";
const clone = (f: EstimatorFactors): EstimatorFactors => JSON.parse(JSON.stringify(f));
function loss(f: EstimatorFactors): number {
  let s = 0;
  for (const t of TRIPS) {
    const raw = estimateTrip(t.from, t.to, new Date(t.at), { factors: f }).minutes;
    const e = Math.log(raw / t.expected);
    s += e * e;
    if (Math.abs(raw - t.expected) > Math.max(6, 0.35 * t.expected)) s += 0.5;
  }
  return s;
}
test("fit", () => {
  let f = clone(DEFAULT_FACTORS);
  const knobs: [string[], number][] = [
    ...Object.keys(f.speedKmh).map((k) => [["speedKmh", k], 1] as [string[], number]),
    [["rushDistanceExponent"], 0.05], [["offPeakDistanceExponent"], 0.05], [["coreRushFactor"], 0.05],
    [["overheadMinutes"], 0.5], [["detourShort"], 0.05], [["detourLong"], 0.05], [["fridayEveningFactor"], 0.05],
    [["hotspotWeekendNightMinutes"], 0.5],
  ];
  const get = (o: any, p: string[]) => p.reduce((a, k) => a[k], o);
  const set = (o: any, p: string[], v: number) => { const last = p[p.length - 1]!; p.slice(0, -1).reduce((a, k) => a[k], o)[last] = v; };
  let best = loss(f);
  for (let it = 0; it < 40; it++) {
    let improved = false;
    for (const [p, step] of knobs) for (const d of [step, -step]) {
      const g = clone(f); const v = get(g, p) + d;
      if (v <= 0) continue;
      if (p[0] === "coreRushFactor" && v > 1) continue;
      if (p[0] === "fridayEveningFactor" && v > 1) continue;
      if (p[0] === "detourShort" && (v < 1.2 || v > 1.8)) continue;
      if (p[0] === "detourLong" && (v < 1.2 || v > 1.5)) continue;
      if (p[0] === "overheadMinutes" && v > 5) continue;
      set(g, p, +v.toFixed(3));
      const l = loss(g);
      if (l < best - 1e-9) { best = l; f = g; improved = true; }
    }
    if (!improved) break;
  }
  console.log("LOSS", best.toFixed(3));
  console.log("FIT", JSON.stringify(f));
});
