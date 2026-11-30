// Area names from a point (server only: the area shapes are large). The API's cards carry an area
// id but no name yet; until it does (STATUS.md, route request), the name comes from B11's shapes.
import { LAUNCH_AREAS, matchAreaName, nearestArea } from "@tonightly/geo";

export function areaNameAt(p: { lat: number; lng: number } | null | undefined): string | null {
  if (!p) return null;
  try {
    return nearestArea(p, 1.5)?.area.name ?? null;
  } catch {
    return null;
  }
}

export type AreaHit = { name: string; centre: { lat: number; lng: number } };

/** "Westlands", "kilimani" → the area and its centre, for "near" searches. */
export function areaByName(text: string): AreaHit | null {
  const a = matchAreaName(text);
  return a ? { name: a.name, centre: a.centre } : null;
}

export const launchAreas = (): AreaHit[] => LAUNCH_AREAS.map((a) => ({ name: a.name, centre: a.centre }));
