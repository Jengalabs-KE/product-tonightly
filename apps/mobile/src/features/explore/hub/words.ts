/**
 * Plain words for what the API sends: money, flags, sources, freshness, categories and the
 * illustration that stands in for a photo. Pure functions, so they are tested without a screen.
 */
import type { ArtKind, BadgeTone, IconName } from "@tonightly/ui-native";
import { STALE_LIMITS, ageLabel, priceAge } from "@tonightly/contracts";
import { agoText } from "./time";

const NBSP = " ";

/** Screens say Plansy. Server text written before the rename still says the old name. */
export function brandWords(s: string): string {
  return s.replace(/\bTonightly\b/g, "Plansy");
}

/** "KSh 2,750". Minor units (cents) in, whole shillings out; a non-breaking space keeps it on one line. */
export function money(minor: number | null | undefined, currency: string | null | undefined = "KES"): string | null {
  if (minor === null || minor === undefined || !Number.isFinite(minor)) return null;
  const whole = Math.round(minor / 100);
  const n = whole.toLocaleString("en-US");
  const cur = !currency || currency === "KES" ? "KSh" : currency;
  return `${cur}${NBSP}${n}`;
}

export function priceText(p: { pricePerHeadMinor?: number | null; priceBand?: number | null; currency?: string | null; lastVerified?: string | null }, now: Date = new Date()): string | null {
  const m = money(p.pricePerHeadMinor, p.currency);
  if (m) return `${m} a head${priceAge(p.lastVerified, now)}`;
  if (p.priceBand) return ["Budget", "Mid-range", "Upmarket", "Splurge"][Math.min(3, Math.max(0, p.priceBand - 1))]!;
  return null;
}

export function eventPrice(minor: number | null | undefined, currency?: string | null): string {
  if (minor === 0) return "Free entry";
  const m = money(minor, currency);
  return m ? `From ${m}` : "Price not listed";
}

const CATEGORY: Record<string, string> = {
  food: "Food",
  drinks: "Drinks",
  nightlife: "Nightlife",
  events: "Events",
  hospitality: "Hotels and day passes",
  business: "Business",
  family: "Family",
  culture: "Culture",
  wellness: "Wellness",
  getaways: "Getaways",
  other: "Everyday",
  music: "Music",
  comedy: "Comedy",
};

export function categoryWord(category: string | null | undefined, subcategory?: string | null): string {
  if (subcategory) return humanise(subcategory);
  return category ? (CATEGORY[category] ?? humanise(category)) : "Place";
}

/** "cocktail-bar" → "Cocktail bar". */
export function humanise(slug: string): string {
  const s = slug.replace(/[-_]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The brand illustration that stands in for a photo (no photo rights yet; plan/03 data rules). */
export function artFor(category: string | null | undefined, sub?: string | null): ArtKind {
  const s = `${sub ?? ""} ${category ?? ""}`.toLowerCase();
  if (/rooftop|terrace|sky/.test(s)) return "rooftop";
  if (/comedy|laugh|open mic/.test(s)) return "comedy";
  if (/music|jazz|dj|live|club|concert|nightlife|amapiano/.test(s)) return "music";
  if (/brunch|breakfast|market|family/.test(s)) return "brunch";
  if (/pool|day-pass|hotel|hospitality|getaway|spa|wellness/.test(s)) return "pool";
  if (/expo|business|cowork|conference|summit|tech/.test(s)) return "expo";
  if (/grill|nyama|bbq|steak|street/.test(s)) return "grill";
  if (/cafe|coffee|bakery|tea/.test(s)) return "cafe";
  return "dinner";
}

/** A stable 0-2 variant so neighbouring cards don't all look the same. */
export function artVariant(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 3;
}

export type BadgeSpec = { text: string; tone: BadgeTone; icon?: IconName };

const ALLERGEN: Record<string, string> = { peanut: "peanut", peanuts: "peanut", tree_nut: "tree nut", tree_nuts: "tree nut", gluten: "gluten", dairy: "dairy", milk: "dairy", egg: "egg", eggs: "egg", shellfish: "shellfish", fish: "fish", soy: "soy", sesame: "sesame" };

/**
 * One flag in words, with how loud to show it. `null` for flags that are not shown as a badge
 * (they are said elsewhere on the card).
 */
export function flagBadge(flag: string): BadgeSpec | null {
  const [head, kind, what] = flag.split(":");
  if (head === "unconfirmed" && kind && what) {
    const w = humanise(what).toLowerCase();
    // Short enough to fit a card without losing the word that matters.
    if (kind === "allergy") return { text: `${humanise(ALLERGEN[what] ?? w)} allergy: not confirmed`, tone: "warning", icon: "warning" };
    if (kind === "diet") return { text: `${humanise(what)}: not confirmed`, tone: "warning", icon: "warning" };
    if (kind === "intolerance") return { text: `${humanise(ALLERGEN[what] ?? what)}-free: not confirmed`, tone: "warning", icon: "warning" };
    return { text: `${humanise(what)}: not confirmed`, tone: "warning", icon: "warning" };
  }
  // The age limit is information: the venue checks at the door.
  if (head === "age_limit") {
    const age = ageLabel(Number(kind));
    return age ? { text: age, tone: "dusk" } : null;
  }
  switch (flag) {
    case "adults_only": return { text: ageLabel(18)!, tone: "dusk" };
    case "price_unknown": return { text: "Price not known", tone: "promo" };
    case "capacity_unknown": return { text: "Group size not confirmed", tone: "promo" };
    case "closed_temporarily": return { text: "Closed for now", tone: "error" };
    case "closed_permanently": return { text: "Closed for good", tone: "error" };
    case "cancelled": return { text: "Cancelled", tone: "error" };
    case "opening_soon": return { text: "Opening soon", tone: "new" };
    case "hours_unknown": return { text: "Hours not checked yet", tone: "warning", icon: "clock" };
    case "sold_out": return { text: "Sold out", tone: "error" };
    case "postponed": return { text: "Postponed", tone: "warning", icon: "warning" };
    case "moved": return { text: "Moved", tone: "warning", icon: "warning" };
    case "expected": return { text: "Date not confirmed", tone: "warning", icon: "warning" };
    case "not_rechecked": return { text: "Not re-checked in 2 days", tone: "warning", icon: "clock" };
    case "date_may_change": return { text: "Date may change", tone: "warning" };
    case "offer": return { text: "Offer", tone: "glow", icon: "sparkle" };
    case "on_today": return { text: "On today", tone: "success" };
    case "outside_area": return { text: "Just outside that area", tone: "promo" };
    // Said in the card's own line ("No live space info yet") or by the trust label.
    case "no_live_info":
    case "unconfirmed":
      return null;
    default:
      return { text: humanise(flag), tone: "promo" };
  }
}

export function flagBadges(flags: readonly string[]): BadgeSpec[] {
  const out: BadgeSpec[] = [];
  for (const f of flags) {
    const b = flagBadge(f);
    if (b && !out.some((x) => x.text === b.text)) out.push(b);
  }
  return out;
}

/** How long a "checked" date stays fresh before the badge turns amber (DESIGN-NOTES, freshness badge). */
export const FRESH_FOR_DAYS = { place: STALE_LIMITS.placeMs / 86_400_000, event: 2, deal: 7 } as const;

/** `neutral`: not a check at all (a collection, a Take's date): plain text, no green or amber dot. */
export type Checked = { text: string; stale: boolean; neutral?: boolean };

export function checked(iso: string | null | undefined, kind: keyof typeof FRESH_FOR_DAYS, now: Date): Checked {
  if (!iso) return { text: "Not checked yet", stale: true };
  const age = now.getTime() - new Date(iso).getTime();
  return { text: agoText(iso, now), stale: !(age <= FRESH_FOR_DAYS[kind] * 86_400_000) };
}

/** "Plansy checks", "Venue", "Open map data"... in words a person reads. Not known: nothing, so the line leaves it out. */
export function sourceWords(label: string | null | undefined): string {
  return label ? brandWords(label) : "";
}

/** "about 4 min walk", "about 12 min drive", "3.2 km": minutes are our estimate, measured from where (device, plan area, home, city centre). */
export function travelText(d: { travel_min?: unknown; distance_km?: unknown; from?: unknown }): string | null {
  const min = typeof d.travel_min === "number" ? d.travel_min : null;
  const km = typeof d.distance_km === "number" ? d.distance_km : null;
  const from = d.from === "city" ? " from the city centre" : d.from === "home" ? " from your area" : d.from === "plan_area" ? " from the plan's area" : "";
  if (km !== null && km < 1.2 && min !== null) return `about ${Math.max(1, Math.round(km * 12.5))} min walk${from}`;
  if (min !== null) return `about ${min} min drive${from}`;
  if (km !== null) return `${km.toFixed(1)} km${from}`;
  return null;
}

export function distanceText(m: number | null | undefined): string | null {
  if (m === null || m === undefined) return null;
  if (m < 1200) return `about ${Math.max(1, Math.round(m / 80))} min walk`;
  return `${(m / 1000).toFixed(1)} km`;
}

export function bookingWords(method: string | null | undefined): string | null {
  switch (method) {
    case "whatsapp": return "Books by WhatsApp";
    case "call": return "Books by phone";
    case "walk_in": return "Walk-in only";
    case "partner": return "Books through a partner site";
    case "tickets": return "Tickets from the organiser";
    case "website": return "Books on their website";
    case "none": return "No bookings";
    default: return method ? humanise(method) : null;
  }
}

/** 4.6 → "4.6". */
export function ratingText(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1);
}
