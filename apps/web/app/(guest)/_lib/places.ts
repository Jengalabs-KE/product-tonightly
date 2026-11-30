import type { ArtKind } from "@tonightly/ui-web";
import { formatDay, formatMoney, formatTime, humanise } from "./format";

/** Brand illustrations stand in for photos until venues have them (design/DESIGN-NOTES.md). */
const ART: Record<string, ArtKind> = {
  food: "dinner",
  drinks: "rooftop",
  nightlife: "music",
  hospitality: "pool",
  family: "brunch",
  culture: "comedy",
  events: "expo",
  business: "expo",
  wellness: "cafe",
  getaways: "pool",
  cafe: "cafe",
  coffee: "cafe",
  brunch: "brunch",
};

export function artFor(category: string | null | undefined): ArtKind {
  return (category && ART[category.split("/")[0]!]) || "dinner";
}

/** 0 or 1, steady per name, so two cards in a row do not look the same. */
export function artVariant(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h) % 2;
}

const BANDS = ["", "KSh", "KSh KSh", "KSh KSh KSh", "KSh KSh KSh KSh"];

/** "Food · KSh 2,400 a head", or the price band when there is no price. */
export function placeMeta(p: {
  category: string;
  pricePerHeadMinor: number | null;
  currency: string | null;
  priceBand: number | null;
}): string {
  const price = formatMoney(p.pricePerHeadMinor, p.currency);
  const band = p.priceBand ? BANDS[p.priceBand] : null;
  return [humanise(p.category.split("/")[0]!), price ? `${price} a head` : band].filter(Boolean).join(" · ");
}

/** Directions in the phone's map app. Coordinates only: no name or address goes in the link. */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** A pitch's meta line: the place line, or for an event its day and time first. */
export function pitchMeta(t: { category: string; pricePerHeadMinor: number | null; currency: string | null; priceBand: number | null; startsAt: string | null }): string {
  const base = placeMeta(t);
  return t.startsAt ? `${formatDay(t.startsAt)}, ${formatTime(t.startsAt)} · ${base}` : base;
}

/** Only plain web links leave the page (ticket links come from listings). */
export function safeHttpUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}
