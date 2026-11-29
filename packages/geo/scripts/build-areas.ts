/**
 * Builds data/areas.geojson and src/generated/areas.ts from:
 *   data/source/nairobi-wards.geojson  (open data, CC BY 4.0)
 *   data/source/launch-areas.json      (our launch-area definitions and cuts)
 *
 * Launch areas come first, earlier ones win. Every ward piece left over
 * becomes a "ward" area, so every point in Nairobi County gets an answer.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import polygonClipping from "polygon-clipping";

type Pos = [number, number];
type MultiPoly = Pos[][][];

interface LaunchDef {
  id: string;
  name: string;
  aliases: string[];
  wards: string[];
  cut?: [number, number, number, number];
}

const here = (p: string) => new URL(`../${p}`, import.meta.url);
const wardsFc = JSON.parse(readFileSync(here("data/source/nairobi-wards.geojson"), "utf8")) as {
  source: Record<string, unknown>;
  features: { properties: { ward: string }; geometry: { coordinates: MultiPoly } }[];
};
const config = JSON.parse(readFileSync(here("data/source/launch-areas.json"), "utf8")) as {
  status: string;
  areas: LaunchDef[];
  leftoverNames: Record<string, string>;
};

const wardGeom = new Map(wardsFc.features.map((f) => [f.properties.ward, f.geometry.coordinates]));
const getWard = (name: string): MultiPoly => {
  const g = wardGeom.get(name);
  if (!g) throw new Error(`Unknown ward: ${name}`);
  return g;
};

const box = ([w, s, e, n]: [number, number, number, number]): MultiPoly => [[[[w, s], [e, s], [e, n], [w, n], [w, s]]]];

/** Approximate area in km² (equirectangular; fine at Nairobi's size). */
function areaKm2(mp: MultiPoly): number {
  const kx = 111.32 * Math.cos((1.28 * Math.PI) / 180);
  const ky = 110.57;
  const ring = (r: Pos[]) => {
    let s = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j]![0] * kx) * (r[i]![1] * ky) - (r[i]![0] * kx) * (r[j]![1] * ky);
    return Math.abs(s) / 2;
  };
  return mp.reduce((t, poly) => t + ring(poly[0]!) - poly.slice(1).reduce((h, r) => h + ring(r), 0), 0);
}

function inRing([x, y]: Pos, r: Pos[]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i]!;
    const [xj, yj] = r[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inMulti = (p: Pos, mp: MultiPoly) => mp.some((poly) => inRing(p, poly[0]!) && !poly.slice(1).some((h) => inRing(p, h)));

/** A label point inside the largest polygon: the grid point farthest from the edge (coarse pole of inaccessibility). */
function labelPoint(mp: MultiPoly): Pos {
  const largest = [...mp].sort((a, b) => areaKm2([b]) - areaKm2([a]))[0]!;
  const outer = largest[0]!;
  const xs = outer.map((c) => c[0]);
  const ys = outer.map((c) => c[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const segDist = (p: Pos, a: Pos, b: Pos) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  let best: Pos = outer[0]!;
  let bestD = -1;
  const N = 40;
  for (let i = 1; i < N; i++)
    for (let j = 1; j < N; j++) {
      const p: Pos = [x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * j) / N];
      if (!inMulti(p, [largest])) continue;
      let d = Infinity;
      for (const r of largest) for (let k = 0; k < r.length - 1; k++) d = Math.min(d, segDist(p, r[k]!, r[k + 1]!));
      if (d > bestD) [best, bestD] = [p, d];
    }
  return [+best[0].toFixed(5), +best[1].toFixed(5)];
}

const round = (mp: MultiPoly): MultiPoly =>
  mp.map((poly) => poly.map((r) => r.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)] as Pos)));
const bboxOf = (mp: MultiPoly): [number, number, number, number] => {
  const all = mp.flat(2);
  const xs = all.map((c) => c[0]);
  const ys = all.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Pieces smaller than this are clipping slivers, not places. */
const MIN_PIECE_KM2 = 0.02;
const dropSlivers = (mp: MultiPoly): MultiPoly => mp.filter((poly) => areaKm2([poly]) >= MIN_PIECE_KM2);

interface Out {
  id: string;
  name: string;
  kind: "launch" | "ward";
  aliases: string[];
  wards: string[];
  status: string;
  geom: MultiPoly;
}

const out: Out[] = [];
let taken: MultiPoly = [];
for (const def of config.areas) {
  let g: MultiPoly = polygonClipping.union(...(def.wards.map(getWard) as [MultiPoly, ...MultiPoly[]]));
  if (def.cut) g = polygonClipping.intersection(g, box(def.cut));
  if (taken.length) g = polygonClipping.difference(g, taken);
  g = dropSlivers(g);
  if (!g.length) throw new Error(`Launch area ${def.id} is empty`);
  out.push({ id: def.id, name: def.name, kind: "launch", aliases: def.aliases, wards: def.wards, status: config.status, geom: g });
  taken = polygonClipping.union(taken, g);
}

for (const f of wardsFc.features) {
  const ward = f.properties.ward;
  const g = dropSlivers(polygonClipping.difference(f.geometry.coordinates, taken));
  if (!g.length) continue;
  const name = config.leftoverNames[ward] ?? ward;
  let id = slug(name);
  if (out.some((o) => o.id === id)) id = `${id}-${slug(f.properties.ward)}`;
  // Two source wards share the name "Mwiki"; keep ids unique.
  for (let n = 2; out.some((o) => o.id === id); n++) id = `${slug(name)}-${n}`;
  out.push({ id, name, kind: "ward", aliases: [], wards: [ward], status: "open-data", geom: g });
}

const features = out.map((o) => {
  const geom = round(o.geom);
  return {
    type: "Feature" as const,
    id: o.id,
    properties: {
      id: o.id,
      name: o.name,
      kind: o.kind,
      aliases: o.aliases,
      wards: o.wards,
      status: o.status,
      areaKm2: +areaKm2(geom).toFixed(2),
      label: labelPoint(geom),
      bbox: bboxOf(geom).map((v) => +v.toFixed(5)),
    },
    geometry: { type: "MultiPolygon" as const, coordinates: geom },
  };
});

const fc = {
  type: "FeatureCollection" as const,
  attribution: String(wardsFc.source.attribution) + "; launch-area cuts: Tonightly (draft)",
  licence: "CC BY 4.0 (derived from ward boundaries by Omare & Omare via geoBoundaries)",
  generatedFrom: ["data/source/nairobi-wards.geojson", "data/source/launch-areas.json"],
  features,
};

writeFileSync(here("data/areas.geojson"), JSON.stringify(fc) + "\n");
mkdirSync(here("src/generated"), { recursive: true });
writeFileSync(
  here("src/generated/areas.ts"),
  `// Generated by scripts/build-areas.ts. Do not edit by hand.\n` +
    `import type { AreaCollection } from "../types.js";\n\n` +
    `export const AREA_COLLECTION: AreaCollection = ${JSON.stringify(fc)};\n`,
);
for (const f of features) console.log(f.properties.kind.padEnd(6), f.properties.id.padEnd(24), f.properties.areaKm2);
console.log(`${features.length} areas; ${features.filter((f) => f.properties.kind === "launch").length} launch areas`);
