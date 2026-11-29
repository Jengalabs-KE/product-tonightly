import type { LatLng } from "./types.js";

const EARTH_RADIUS_KM = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle ("as the crow flies") distance in kilometres. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Throws on a point that is not a real coordinate. Bad input must not turn into a travel time. */
export function assertLatLng(p: LatLng, label = "point"): void {
  if (
    !p ||
    typeof p.lat !== "number" ||
    typeof p.lng !== "number" ||
    !Number.isFinite(p.lat) ||
    !Number.isFinite(p.lng) ||
    Math.abs(p.lat) > 90 ||
    Math.abs(p.lng) > 180
  ) {
    throw new RangeError(`${label} is not a valid lat/lng: ${JSON.stringify(p)}`);
  }
}

/**
 * Distance in km from a point to a segment, on a flat local projection.
 * Good to well under 1% over the few kilometres it is used for.
 */
export function pointToSegmentKm(p: LatLng, a: LatLng, b: LatLng): number {
  const kx = 111.32 * Math.cos(rad(p.lat));
  const ky = 110.57;
  const [ax, ay] = [(a.lng - p.lng) * kx, (a.lat - p.lat) * ky];
  const [bx, by] = [(b.lng - p.lng) * kx, (b.lat - p.lat) * ky];
  const [dx, dy] = [bx - ax, by - ay];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  return Math.hypot(ax + t * dx, ay + t * dy);
}
