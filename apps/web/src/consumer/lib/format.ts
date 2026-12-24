// Words and numbers for the consumer web. Pure functions: safe on the server and in the browser.
// Times are shown in the city's time (Nairobi first); money in the place's own currency.
import { priceAge, STALE_LIMITS } from "@tonightly/contracts";
import type { ArtKind, TrustKind } from "@tonightly/ui-web";

export const CITY_TZ = "Africa/Nairobi";

const CURRENCY_SYMBOL: Record<string, string> = { KES: "KSh", USD: "$", EUR: "€", GBP: "£" };

/** "KSh 2,400" from minor units (cents). Whole units only: prices on cards never show cents. */
export function money(minor: number | null | undefined, currency: string | null | undefined): string | null {
  if (minor === null || minor === undefined) return null;
  const code = (currency ?? "KES").trim().toUpperCase();
  const sym = CURRENCY_SYMBOL[code] ?? code;
  const whole = Math.round(minor / 100);
  const digits = Math.abs(whole).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${whole < 0 ? "-" : ""}${sym} ${digits}`;
}

/** "KSh 1,800 a head" (with its age when the place check is old), or "$$" from the band when no price is known. */
export function priceLine(p: { pricePerHeadMinor: number | null; currency: string | null; priceBand: number | null; lastVerified?: string | null }, now: Date = new Date()): string | null {
  const m = money(p.pricePerHeadMinor, p.currency);
  if (m) return `${m} a head${priceAge(p.lastVerified, now)}`;
  if (p.priceBand) return "$".repeat(Math.min(4, Math.max(1, p.priceBand)));
  return null;
}

const CATEGORY_NAME: Record<string, string> = {
  food: "Food",
  drinks: "Drinks",
  nightlife: "Nightlife",
  events: "Events",
  hospitality: "Hotels and days out",
  business: "Business",
  family: "Family",
  culture: "Culture",
  wellness: "Wellness",
  getaways: "Getaways",
  other: "Everyday",
};

export function categoryName(category: string): string {
  return CATEGORY_NAME[category] ?? sentence(category);
}

/** "street-food" → "Street food". */
export function sentence(slug: string): string {
  const s = slug.replace(/[-_]+/g, " ").trim();
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** "Street food", or the category when there is no subcategory. */
export function kindLabel(category: string, subcategory: string | null): string {
  return subcategory ? sentence(subcategory) : categoryName(category);
}

/** The brand illustration that stands in for a photo (no photos in the contract yet). */
export function artFor(category: string, subcategory?: string | null): ArtKind {
  const sub = (subcategory ?? "").toLowerCase();
  if (/rooftop|terrace/.test(sub)) return "rooftop";
  if (/cafe|coffee|bakery/.test(sub)) return "cafe";
  if (/brunch|breakfast/.test(sub)) return "brunch";
  if (/grill|street|nyama|bbq|burger/.test(sub)) return "grill";
  if (/comedy|theatre|open-mic/.test(sub)) return "comedy";
  if (/music|club|party|dj|jazz/.test(sub)) return "music";
  if (/pool|spa|day-pass|hotel|staycation/.test(sub)) return "pool";
  if (/expo|conference|meetup|network/.test(sub)) return "expo";
  switch (category) {
    case "food":
      return "dinner";
    case "drinks":
      return "rooftop";
    case "nightlife":
    case "events":
      return "music";
    case "culture":
      return "comedy";
    case "business":
      return "expo";
    case "hospitality":
    case "wellness":
    case "getaways":
      return "pool";
    case "family":
      return "brunch";
    default:
      return "cafe";
  }
}

/** A stable 0-2 colour variant per id, so the same place always looks the same. */
export function artVariant(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 3;
}

/** Calendar parts of an instant in the city's time zone. */
export function cityParts(at: Date | string | number, tz = CITY_TZ): { y: number; m: number; d: number; hh: number; mm: number; dow: number } {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
  });
  const parts = Object.fromEntries(f.formatToParts(new Date(at)).map((p) => [p.type, p.value]));
  const dows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return {
    y: Number(parts.year), m: Number(parts.month), d: Number(parts.day),
    hh: Number(parts.hour), mm: Number(parts.minute), dow: dows.indexOf(String(parts.weekday)),
  };
}

/** "8pm", "7:30pm" (brand: numbers as digits, lower-case am/pm). */
export function clock(at: Date | string | number, tz = CITY_TZ): string {
  const { hh, mm } = cityParts(at, tz);
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}${mm ? `:${String(mm).padStart(2, "0")}` : ""}${hh < 12 ? "am" : "pm"}`;
}

const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "5 Dec", with the year when it is not this year: an old opinion or check never looks new (U55). */
export function pastDay(at: Date | string | number, now: Date = new Date(), tz = CITY_TZ): string {
  const p = cityParts(at, tz);
  return `${p.d} ${MONTH[p.m - 1]}${p.y === cityParts(now, tz).y ? "" : ` ${p.y}`}`;
}

/** Days between two calendar dates in the city's time (0 = same day). */
export function dayDiff(a: Date | string | number, b: Date | string | number, tz = CITY_TZ): number {
  const pa = cityParts(a, tz);
  const pb = cityParts(b, tz);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86_400_000);
}

/** "Fri 5 Dec". */
export function dayLabel(at: Date | string | number, tz = CITY_TZ): string {
  const p = cityParts(at, tz);
  return `${DAY[p.dow]} ${p.d} ${MONTH[p.m - 1]}`;
}

/** "Tonight · 9pm", "Tomorrow · 7pm", "Sat 6 Dec · 4pm". Evening today counts as tonight. */
export function whenLabel(startsAt: string, now: Date = new Date(), tz = CITY_TZ): string {
  const t = clock(startsAt, tz);
  const hh = cityParts(startsAt, tz).hh;
  const nowHh = cityParts(now, tz).hh;
  // Nights run to 5am: compare on the night's clock, so 12:30am belongs to the evening before.
  const night = dayDiff(new Date(now.getTime() - 5 * 3600_000), new Date(Date.parse(startsAt) - 5 * 3600_000), tz);
  if (night === 0) return `${hh >= 17 || hh < 5 ? "Tonight" : "Today"} · ${t}`;
  // After midnight "tomorrow" is unclear, so the day is named.
  if (night === 1 && nowHh >= 5) return `Tomorrow · ${t}`;
  return `${dayLabel(startsAt, tz)} · ${t}`;
}

/** "2h ago", "3 days ago", "just now". */
export function ago(at: string | null | undefined, now: Date = new Date()): string | null {
  if (!at) return null;
  const s = Math.max(0, (now.getTime() - new Date(at).getTime()) / 1000);
  if (s < 90) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d} day${d === 1 ? "" : "s"} ago`;
  const w = Math.round(d / 7);
  if (w < 9) return `${w} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
}

/** Freshness line for a listing. Stale when older than its check interval (places 7 days, the shared rule; events 3). */
export function freshness(at: string | null | undefined, kind: "place" | "event", now: Date = new Date()): { text: string; stale: boolean } {
  const a = ago(at, now);
  if (!a || !at) return { text: "Not checked yet", stale: true };
  const ageDays = (now.getTime() - new Date(at).getTime()) / 86_400_000;
  return { text: `Checked ${a}`, stale: ageDays > (kind === "place" ? STALE_LIMITS.placeMs / 86_400_000 : 3) };
}

/** The trust label for a place: Verified once checked by a person or the venue, Found otherwise. */
export function placeTrust(p: { lastVerified?: string | null; isClaimed: boolean; status: string }): TrustKind {
  if (p.lastVerified) return "verified";
  if (p.status === "unverified") return "unconfirmed";
  return "found";
}

/** "1.2 km" or "400 m". */
export function distance(m: number | null | undefined): string | null {
  if (m === null || m === undefined) return null;
  return m < 950 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : `${(m / 1000).toFixed(1)} km`;
}

export function joinMeta(parts: Array<string | null | undefined | false>): string {
  return parts.filter(Boolean).join(" · ");
}

/** A short, readable piece of a URL path: "Saffron Yard" → "saffron-yard". */
export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export const placeHref = (p: { id: string; name: string }) => `/places/${p.id}/${slugify(p.name) || "place"}`;
export const eventHref = (e: { id: string; title: string }) => `/events/${e.id}/${slugify(e.title) || "event"}`;

/** "Cancelled" or "Postponed" for a called-off event, else null. A shared preview puts it first. */
export function calledOffWord(status: string): "Cancelled" | "Postponed" | null {
  return status === "cancelled" ? "Cancelled" : status === "postponed" ? "Postponed" : null;
}
