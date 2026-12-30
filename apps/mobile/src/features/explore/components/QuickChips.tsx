/**
 * Explore's quick filters (pt26, plan/17 T26): Open now, Within 2 km, Under KSh 2,500, Rated 4+ and the four vibe
 * tags. "Open now" is the last chip of the kinds row; the others are in the filters sheet (F9). They combine with each
 * other. The server does the filtering (GET /search), over every place, not just the first page.
 */
import { VIBE_TAGS } from "@tonightly/contracts";
import type { Filters } from "../hub/feeds";

export const NEAR_KM = 2;
export const PRICE_MAX_MINOR = 250_000; // KSh 2,500 a head, as the sheet's middle price chip
export const MIN_RATING = 4;

export type QuickKey = "open" | "near" | "price" | "rated";
export const QUICK: ReadonlyArray<{ key: QuickKey; label: string }> = [
  { key: "open", label: "Open now" },
  { key: "near", label: "Within 2 km" },
  { key: "price", label: "Under KSh 2,500" },
  { key: "rated", label: "Rated 4+" },
];

export function isOn(f: Filters, key: QuickKey | { vibe: string }): boolean {
  if (typeof key !== "string") return !!f.vibes?.includes(key.vibe);
  if (key === "open") return !!f.openNow;
  if (key === "near") return f.radiusKm === NEAR_KM;
  if (key === "price") return f.maxPriceMinor === PRICE_MAX_MINOR;
  return f.minRating === MIN_RATING;
}

/** The filters after one tap on a chip. Vibes keep the list's order. */
export function toggleQuick(f: Filters, key: QuickKey | { vibe: string }): Filters {
  const on = isOn(f, key);
  if (typeof key !== "string") {
    const next = on ? (f.vibes ?? []).filter((v) => v !== key.vibe) : [...(f.vibes ?? []), key.vibe];
    const vibes = VIBE_TAGS.map((v) => v.slug as string).filter((s) => next.includes(s));
    return { ...f, vibes: vibes.length ? vibes : undefined };
  }
  if (key === "open") return { ...f, openNow: on ? undefined : true };
  if (key === "near") return { ...f, radiusKm: on ? undefined : NEAR_KM };
  if (key === "price") return { ...f, maxPriceMinor: on ? undefined : PRICE_MAX_MINOR };
  return { ...f, minRating: on ? undefined : MIN_RATING };
}

/** Takes every quick chip off, and leaves the rest of the filters (kind of night, area, food rules). */
export function clearQuick(f: Filters): Filters {
  const next = { ...f };
  if (isOn(f, "open")) next.openNow = undefined;
  if (isOn(f, "near")) next.radiusKm = undefined;
  if (isOn(f, "price")) next.maxPriceMinor = undefined;
  if (isOn(f, "rated")) next.minRating = undefined;
  next.vibes = undefined;
  return next;
}

export const anyQuick = (f: Filters) => QUICK.some((q) => isOn(f, q.key)) || !!f.vibes?.length;
