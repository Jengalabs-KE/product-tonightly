import type { PlaceCategory, PlacePin } from "@tonightly/core";

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export function countByCategory(pins: PlacePin[]): Partial<Record<PlaceCategory, number>> {
  const out: Partial<Record<PlaceCategory, number>> = {};
  for (const p of pins) out[p.category] = (out[p.category] ?? 0) + 1;
  return out;
}

export function filterPins(
  pins: PlacePin[],
  categories: ReadonlySet<PlaceCategory>,
  query = "",
): PlacePin[] {
  const q = query.trim().toLowerCase();
  return pins.filter(
    (p) => categories.has(p.category) && (q === "" || p.name.toLowerCase().includes(q)),
  );
}

export function inBounds(pins: PlacePin[], b: Bounds): PlacePin[] {
  return pins.filter(
    (p) =>
      p.location.lng >= b.west &&
      p.location.lng <= b.east &&
      p.location.lat >= b.south &&
      p.location.lat <= b.north,
  );
}

export interface PinFeature {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: { id: string; name: string; category: PlaceCategory; subcategory: string | null };
}

export function toFeatureCollection(pins: PlacePin[]) {
  return {
    type: "FeatureCollection" as const,
    features: pins.map(
      (p): PinFeature => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [p.location.lng, p.location.lat] },
        properties: { id: p.id, name: p.name, category: p.category, subcategory: p.subcategory },
      }),
    ),
  };
}

/** "italian_restaurant" -> "Italian restaurant" */
export function humanise(sub: string | null): string {
  if (!sub) return "";
  const s = sub.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
