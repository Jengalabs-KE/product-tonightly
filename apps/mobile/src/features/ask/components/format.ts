import type { ArtKind } from "@tonightly/ui-native";
import type { AskOption } from "../model/contract";
import { whenLabel } from "../model/time";

/** The brand illustration for a card (photos come later: DESIGN-NOTES "What is left"). */
export function artFor(o: Pick<AskOption, "category" | "subtitle" | "kind">): ArtKind {
  const sub = (o.subtitle ?? "").toLowerCase();
  if (/comedy|theatre|play/.test(sub)) return "comedy";
  if (/rooftop/.test(sub)) return "rooftop";
  if (/brunch/.test(sub)) return "brunch";
  if (/caf|bakery|coffee/.test(sub)) return "cafe";
  if (/nyama|grill|street/.test(sub)) return "grill";
  switch (o.category) {
    case "food": return "dinner";
    case "drinks": return "rooftop";
    case "nightlife": case "events": case "culture": return o.kind === "event" ? "music" : "music";
    case "business": return "expo";
    case "hospitality": case "getaways": case "wellness": return "pool";
    case "family": return "brunch";
    default: return o.kind === "event" ? "music" : "dinner";
  }
}

export const kes = (n: number) => `KSh ${n.toLocaleString("en-KE")}`;

/** "Rooftop bar · Westlands · about KSh 1,800 a head" or "Tonight · 8pm · Lantern House · KSh 800". */
export function metaLine(o: AskOption, now: number): string {
  if (o.kind === "event") {
    const price = o.priceFromKes === undefined ? null : o.priceFromKes === 0 ? "Free entry" : `From ${kes(o.priceFromKes)}`;
    return [o.startsAt ? whenLabel(o.startsAt, now) : null, o.venueName, price].filter(Boolean).join(" · ");
  }
  return [o.subtitle, o.area, o.priceFromKes !== undefined ? `about ${kes(o.priceFromKes)} a head` : null].filter(Boolean).join(" · ");
}

/** Freshness turns amber when older than about a week for places, two days for events. */
export function isStale(o: AskOption, now: number): boolean {
  const age = now - Date.parse(o.freshness.checkedAt);
  return age > (o.kind === "event" ? 2 : 8) * 86_400_000;
}

export function sentence(s: string): string {
  const t = s.trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}
