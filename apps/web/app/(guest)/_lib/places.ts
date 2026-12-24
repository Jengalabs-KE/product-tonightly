import { ageLabel, cardChecked, cardPrice } from "@tonightly/contracts";
import type { ArtKind } from "@tonightly/ui-web";
import { pitchedThingPrice } from "@/src/consumer/lib/things";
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

/** 0 or 1: by position in a list when there is one (neighbours always differ), else steady per name. */
export function artVariant(name: string, index?: number): number {
  if (index !== undefined) return index % 2;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h) % 2;
}

/**
 * The scene for one place, the same on every screen: food places spread over the dinner, grill and
 * cafe scenes by a hash of their id, so a list of food places does not repeat one picture.
 */
export function artForPlace(category: string | null | undefined, key: string): { kind: ArtKind; variant: number } {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  h = Math.abs(h);
  const kind = artFor(category);
  return { kind: kind === "dinner" ? (["dinner", "grill", "cafe"] as const)[h % 3]! : kind, variant: Math.floor(h / 3) % 2 };
}

const BANDS = ["", "KSh", "KSh KSh", "KSh KSh KSh", "KSh KSh KSh KSh"];

/** "Food · about KSh 2,400 a head", or the price band when there is no price. */
export function placeMeta(p: {
  category: string;
  pricePerHeadMinor: number | null;
  currency: string | null;
  priceBand: number | null;
}): string {
  const price = formatMoney(p.pricePerHeadMinor, p.currency);
  const band = p.priceBand ? BANDS[p.priceBand] : null;
  return [humanise(p.category.split("/")[0]!), cardPrice(p.pricePerHeadMinor, price, false) ?? band].filter(Boolean).join(" · ");
}

/** Directions in the phone's map app. Coordinates only: no name or address goes in the link. */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** A pitch's meta line: the place line, or for an event its day and time first. */
export function pitchMeta(t: { category: string; pricePerHeadMinor: number | null; priceMaxMinor?: number | null; currency: string | null; priceBand: number | null; startsAt: string | null; ageLimit?: number | null; checkedAt?: string | null }): string {
  // Only a thing to do sends the top of its price.
  const price = t.priceMaxMinor !== undefined
    ? pitchedThingPrice(t.pricePerHeadMinor, t.priceMaxMinor, t.currency)
    : cardPrice(t.pricePerHeadMinor, formatMoney(t.pricePerHeadMinor, t.currency), !!t.startsAt) ?? (t.priceBand ? BANDS[t.priceBand] : null);
  const base = [humanise(t.category.split("/")[0]!), price, ageLabel(t.ageLimit), t.priceMaxMinor === undefined ? cardChecked(t.checkedAt, new Date()) : null].filter(Boolean).join(" · ");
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
