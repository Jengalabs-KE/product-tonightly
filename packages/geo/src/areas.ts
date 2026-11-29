import { AREA_COLLECTION } from "./generated/areas.js";
import { assertLatLng, pointToSegmentKm } from "./distance.js";
import type { Area, AreaCollection, AreaFeature, LatLng, Position } from "./types.js";

/** The area GeoJSON (launch areas and the remaining Nairobi wards). Attribution is required: see `AREA_ATTRIBUTION`. */
export const AREAS_GEOJSON: AreaCollection = AREA_COLLECTION;

/** Show this wherever area shapes are drawn or shipped (CC BY 4.0). */
export const AREA_ATTRIBUTION = AREA_COLLECTION.attribution;

const toArea = (f: AreaFeature): Area => ({
  id: f.properties.id,
  name: f.properties.name,
  kind: f.properties.kind,
  aliases: f.properties.aliases,
  status: f.properties.status,
  areaKm2: f.properties.areaKm2,
  centre: { lng: f.properties.label[0], lat: f.properties.label[1] },
});

interface Indexed {
  area: Area;
  feature: AreaFeature;
  bbox: [number, number, number, number];
}

const INDEX: Indexed[] = AREA_COLLECTION.features.map((f) => {
  const [w, s, e, n] = f.properties.bbox as [number, number, number, number];
  return { area: toArea(f), feature: f, bbox: [w, s, e, n] };
});
const BY_ID = new Map(INDEX.map((i) => [i.area.id, i]));

/** Every area, launch areas first. */
export const AREAS: readonly Area[] = INDEX.map((i) => i.area);

/** The nine launch areas. */
export const LAUNCH_AREAS: readonly Area[] = AREAS.filter((a) => a.kind === "launch");

export function areaById(id: string): Area | undefined {
  return BY_ID.get(id)?.area;
}

function inRing(x: number, y: number, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function contains(f: AreaFeature, p: LatLng): boolean {
  return f.geometry.coordinates.some(
    (poly) => inRing(p.lng, p.lat, poly[0]!) && !poly.slice(1).some((hole) => inRing(p.lng, p.lat, hole)),
  );
}

/**
 * The area a point falls in, or null outside Nairobi County.
 * Launch areas are checked first; areas do not overlap, so order only matters on shared edges.
 */
export function findArea(p: LatLng): Area | null {
  assertLatLng(p);
  for (const i of INDEX) {
    const [w, s, e, n] = i.bbox;
    if (p.lng < w || p.lng > e || p.lat < s || p.lat > n) continue;
    if (contains(i.feature, p)) return i.area;
  }
  return null;
}

/** Distance in km from a point to the edge of an area (0 inside it). */
export function distanceToAreaKm(p: LatLng, areaId: string): number {
  const i = BY_ID.get(areaId);
  if (!i) throw new RangeError(`Unknown area: ${areaId}`);
  if (contains(i.feature, p)) return 0;
  let best = Infinity;
  for (const poly of i.feature.geometry.coordinates)
    for (const ring of poly)
      for (let k = 0; k < ring.length - 1; k++) {
        const [ax, ay] = ring[k]!;
        const [bx, by] = ring[k + 1]!;
        best = Math.min(best, pointToSegmentKm(p, { lng: ax, lat: ay }, { lng: bx, lat: by }));
      }
  return best;
}

/**
 * The area a point falls in, or else the nearest one within `maxKm` (default 3 km).
 * Use for points just outside the county line (Ruaka, Rongai edge) or on a gap between shapes.
 */
export function nearestArea(p: LatLng, maxKm = 3): { area: Area; distanceKm: number } | null {
  const inside = findArea(p);
  if (inside) return { area: inside, distanceKm: 0 };
  // Cheap bbox pre-filter: ~0.01 degree is ~1.1 km at Nairobi.
  const pad = maxKm / 110;
  let best: { area: Area; distanceKm: number } | null = null;
  for (const i of INDEX) {
    const [w, s, e, n] = i.bbox;
    if (p.lng < w - pad || p.lng > e + pad || p.lat < s - pad || p.lat > n + pad) continue;
    const d = distanceToAreaKm(p, i.area.id);
    if (d <= maxKm && (!best || d < best.distanceKm)) best = { area: i.area, distanceKm: d };
  }
  return best;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const NAME_INDEX = new Map<string, Area>();
for (const a of AREAS) {
  for (const n of [a.name, a.id.replace(/-/g, " "), ...a.aliases]) {
    const k = norm(n);
    if (k && !NAME_INDEX.has(k)) NAME_INDEX.set(k, a);
  }
}

/** Match what a person typed ("Kili", "westlands", "South C") to an area. Exact name or alias only. */
export function matchAreaName(text: string): Area | null {
  return NAME_INDEX.get(norm(text)) ?? null;
}

/**
 * Snap a private location to its area's centre point, so only area-level location
 * is stored or shared (privacy rule: events carry area-level location only).
 */
export function snapToArea(p: LatLng): { area: Area; point: LatLng } | null {
  const hit = nearestArea(p);
  return hit ? { area: hit.area, point: hit.area.centre } : null;
}
