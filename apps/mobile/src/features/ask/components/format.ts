import type { AskOption } from "../model/contract";
import { whenLabel } from "../model/time";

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
