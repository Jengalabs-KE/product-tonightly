import type { LinkoutSubject, LinkoutTarget } from "../../../../../packages/analytics/src/linkouts";

/**
 * Where a link-out may go, worked out from the place or event record only. The caller never
 * supplies a destination of its own: an optional `to` link is accepted only when it is on the same
 * site as the link the record holds (no open redirect).
 */

/** What the API knows about a live place or event, read as a signed-out visitor. */
export interface LinkoutRecord {
  subject: LinkoutSubject;
  /** The venue's own site (the place's, or the event's place's). */
  website: string | null;
  /** The event's ticket page. Places have none. */
  ticketUrl: string | null;
  /** Where the map points: the place, or the event's place. */
  location: { lat: number; lng: number } | null;
  /** The day counts are kept in (the event's time zone; places: the launch city's). */
  timeZone: string;
}

/** Map sites we build directions links for. Fixed here; nothing from a request reaches the host. */
export const MAP_PROVIDERS = {
  google: (p: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`,
  apple: (p: { lat: number; lng: number }) => `https://maps.apple.com/?daddr=${p.lat},${p.lng}`,
  osm: (p: { lat: number; lng: number }) => `https://www.openstreetmap.org/directions?to=${p.lat}%2C${p.lng}`,
} as const;
export type MapProvider = keyof typeof MAP_PROVIDERS;

/** Ride apps we build ride links for (the ride referral income line). Fixed here, like the maps. */
export const RIDE_PROVIDERS = {
  uber: (p: { lat: number; lng: number }) =>
    `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${p.lat}&dropoff[longitude]=${p.lng}`,
} as const;
export type RideProvider = keyof typeof RIDE_PROVIDERS;

/** A stored link we are willing to send people to: http or https, no user name or password in it. */
export function safeStoredUrl(raw: string | null): URL | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || !u.hostname) return null;
  return u;
}

const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, "");

export type Resolved = { ok: true; url: string } | { ok: false; reason: "no_link" | "off_record" };

/**
 * The link for one target. `to` (optional) must be on the same host as the record's link for that
 * target (a "www." difference is allowed) and use https, or http only if the record's link does.
 * Directions and rides never take a `to`: the map link is built from the record's location.
 */
export function resolveLinkout(rec: LinkoutRecord, target: LinkoutTarget, opts: { to?: string; map?: MapProvider; ride?: RideProvider } = {}): Resolved {
  if (target === "directions") {
    if (opts.to !== undefined) return { ok: false, reason: "off_record" };
    if (!rec.location) return { ok: false, reason: "no_link" };
    return { ok: true, url: MAP_PROVIDERS[opts.map ?? "google"](rec.location) };
  }
  if (target === "ride") {
    if (opts.to !== undefined) return { ok: false, reason: "off_record" };
    if (!rec.location) return { ok: false, reason: "no_link" };
    return { ok: true, url: RIDE_PROVIDERS[opts.ride ?? "uber"](rec.location) };
  }
  const base = safeStoredUrl(target === "ticket" ? rec.ticketUrl : rec.website);
  if (!base) return { ok: false, reason: "no_link" };
  if (opts.to === undefined) return { ok: true, url: base.href };
  const to = safeStoredUrl(opts.to);
  if (!to) return { ok: false, reason: "off_record" };
  if (to.port !== base.port) return { ok: false, reason: "off_record" };
  if (to.protocol === "http:" && base.protocol !== "http:") return { ok: false, reason: "off_record" };
  if (bareHost(to.hostname) !== bareHost(base.hostname)) return { ok: false, reason: "off_record" };
  return { ok: true, url: to.href };
}
