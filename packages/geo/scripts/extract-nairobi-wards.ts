/**
 * Cuts the Nairobi County wards out of the Kenya-wide geoBoundaries files.
 *
 * Input (not in git, fetched by scripts/fetch-sources.sh):
 *   data/source/raw/KEN-ADM3.geojson  wards, CC BY 4.0
 *   data/source/raw/KEN-ADM1.geojson  counties, public domain
 * Output (in git):
 *   data/source/nairobi-wards.geojson
 *   data/source/nairobi-county.geojson
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

type Ring = [number, number][];
type Poly = Ring[];
interface Feature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: { type: "Polygon"; coordinates: Poly } | { type: "MultiPolygon"; coordinates: Poly[] };
}

const raw = (name: string) => readFileSync(new URL(`../data/source/raw/${name}`, import.meta.url));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

const adm3Buf = raw("KEN-ADM3.geojson");
const adm1Buf = raw("KEN-ADM1.geojson");
const adm3 = JSON.parse(adm3Buf.toString()) as { features: Feature[] };
const adm1 = JSON.parse(adm1Buf.toString()) as { features: Feature[] };

const polys = (f: Feature): Poly[] =>
  f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;

function inRing([x, y]: [number, number], ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPolys = (p: [number, number], ps: Poly[]) =>
  ps.some((poly) => inRing(p, poly[0]!) && !poly.slice(1).some((h) => inRing(p, h)));

/** A point inside the largest ring: centroid if inside, else a scan-line midpoint. */
function interiorPoint(ps: Poly[]): [number, number] {
  const outer = ps.map((p) => p[0]!).sort((a, b) => b.length - a.length)[0]!;
  const cx = outer.reduce((s, c) => s + c[0], 0) / outer.length;
  const cy = outer.reduce((s, c) => s + c[1], 0) / outer.length;
  if (inPolys([cx, cy], ps)) return [cx, cy];
  const xs: number[] = [];
  for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) {
    const [xi, yi] = outer[i]!;
    const [xj, yj] = outer[j]!;
    if (yi > cy !== yj > cy) xs.push(((xj - xi) * (cy - yi)) / (yj - yi) + xi);
  }
  xs.sort((a, b) => a - b);
  return [(xs[0]! + xs[1]!) / 2, cy];
}

const round = (ps: Poly[]): Poly[] =>
  ps.map((poly) => poly.map((ring) => ring.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)] as [number, number])));

const nairobi = adm1.features.find((f) => f.properties.shapeName === "Nairobi");
if (!nairobi) throw new Error("Nairobi county not found in ADM1");
const county = polys(nairobi);

const wards = adm3.features
  .filter((f) => inPolys(interiorPoint(polys(f)), county))
  .map((f) => ({
    type: "Feature" as const,
    properties: { ward: String(f.properties.shapeName), shapeID: String(f.properties.shapeID) },
    geometry: { type: "MultiPolygon" as const, coordinates: round(polys(f)) },
  }))
  .sort((a, b) => a.properties.ward.localeCompare(b.properties.ward));

const wardSource = {
  name: "geoBoundaries gbOpen KEN ADM3 (wards), simplified",
  origin: "Benedict Aboki Omare and George Omare, Kenya County Assembly Boundaries (github.com/benaboki/Kenya-County-Assembly-Boundaries)",
  url: "https://github.com/wmgeolab/geoBoundaries/tree/main/releaseData/gbOpen/KEN/ADM3",
  boundaryYear: 2020,
  licence: "CC BY 4.0",
  attribution: "Ward boundaries: Omare & Omare via geoBoundaries (CC BY 4.0)",
  sha256: sha(adm3Buf),
};
const countySource = {
  name: "geoBoundaries gbOpen KEN ADM1 (counties), simplified",
  origin: "RCMRD GeoPortal, Africa GeoPortal",
  url: "https://github.com/wmgeolab/geoBoundaries/tree/main/releaseData/gbOpen/KEN/ADM1",
  boundaryYear: 2020,
  licence: "Public domain",
  sha256: sha(adm1Buf),
};

const out = (name: string, obj: unknown) =>
  writeFileSync(new URL(`../data/source/${name}`, import.meta.url), JSON.stringify(obj) + "\n");

out("nairobi-wards.geojson", { type: "FeatureCollection", source: wardSource, features: wards });
out("nairobi-county.geojson", {
  type: "FeatureCollection",
  source: countySource,
  features: [{ type: "Feature", properties: { county: "Nairobi" }, geometry: { type: "MultiPolygon", coordinates: round(county) } }],
});
console.log(`${wards.length} Nairobi wards written`);
