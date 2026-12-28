/** Dates, money and small text helpers. Times are shown in Nairobi time, where the venues are. */
import { normalisePhone } from "@tonightly/contracts";

export const CITY_TZ = "Africa/Nairobi";

/** YYYY-MM-DD for a moment, in Nairobi. */
export function cityDate(d: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: CITY_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return p; // en-CA gives YYYY-MM-DD
}

/** "Fri 5 Dec · 8:00pm". */
export function slotText(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: CITY_TZ, weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: CITY_TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(" ", "").toLowerCase();
  return `${day.replace(",", "")} · ${time}`;
}

/** "5 Dec 2026". */
export function dayText(isoOrDate: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate) ? new Date(`${isoOrDate}T12:00:00+03:00`) : new Date(isoOrDate);
  return new Intl.DateTimeFormat("en-GB", { timeZone: CITY_TZ, day: "numeric", month: "short", year: "numeric" }).format(d);
}

/** "Thursday 31 December, 3:06". */
export function untilText(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: CITY_TZ, weekday: "long", day: "numeric", month: "long" }).format(d).replace(",", "");
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: CITY_TZ, hour: "numeric", minute: "2-digit" }).format(d).replace(/^0/, "");
  return `${day}, ${time}`;
}

/** "just now", "5 minutes ago", "2 days ago", "3 months ago". */
export function ago(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} day${d === 1 ? "" : "s"} ago`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo} month${mo === 1 ? "" : "s"} ago`;
  const y = Math.round(d / 365);
  return `${y} year${y === 1 ? "" : "s"} ago`;
}

/** "in 23 hours", "in 40 minutes", "overdue". */
export function dueIn(iso: string, now: number = Date.now()): string {
  const m = Math.round((Date.parse(iso) - now) / 60_000);
  if (m <= 0) return "overdue";
  if (m < 60) return `in ${m} minute${m === 1 ? "" : "s"}`;
  const h = Math.floor(m / 60);
  return `in ${h} hour${h === 1 ? "" : "s"}`;
}

/** KSh 1,800 from minor units (cents). */
export function money(minor: number | null | undefined, currency = "KES"): string {
  if (minor === null || minor === undefined) return "";
  const v = Math.round(minor / 100);
  return `${currency === "KES" ? "KSh" : currency} ${v.toLocaleString("en-KE")}`;
}

/** Whole shillings typed in a field → minor units; null when blank; NaN when not a number. */
export function parseShillings(s: string): number | null {
  const t = s.replace(/[,\s]/g, "").replace(/^ksh/i, "");
  if (!t) return null;
  if (!/^\d{1,7}$/.test(t)) return Number.NaN;
  return Number(t) * 100;
}

export const minorToShillings = (minor: number | null | undefined) => (minor === null || minor === undefined ? "" : String(Math.round(minor / 100)));

/** A number the one phone reader can read (Kenyan, pasted forms or international). */
export function looksLikePhone(s: string): boolean {
  return normalisePhone(s) !== null;
}

/** What the web sends to the API: the plain E.164 number, or the trimmed text when it is not a number. */
export function phoneForApi(s: string): string {
  return normalisePhone(s) ?? s.trim();
}

/** "+254 712 345 214": a business number shown in full (it is public on the listing). */
export function phoneText(s: string): string {
  const d = s.replace(/\D/g, "");
  if (d.startsWith("254") && d.length === 12) return `+254 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  return s.trim();
}

/** "Street food" from a slug like "street-food". */
export const words = (slug: string) => slug.replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Tags whose name is not just the slug in words. */
const TAG_NAMES: Record<string, string> = {
  "m-pesa-accepted": "M-Pesa accepted",
  "lgbtq-friendly": "LGBTQ friendly",
  "step-free": "Step-free",
  "gluten-free": "Gluten-free",
  "gluten-free-options": "Gluten-free options",
  "kid-friendly": "Kid-friendly",
  "self-serve": "Self-serve",
  "alcohol-free": "Alcohol-free",
  "well-lit-entrance": "Well-lit entrance",
};

/** A tag's name. A label the API wrote itself is kept; one that is only the slug in words is mended. */
export const tagLabel = (slug: string, label = words(slug)) => (label === words(slug) ? TAG_NAMES[slug] ?? label : label);

/** "+254 7•• •• 3214": enough to recognise a number without showing it. */
export function maskPhone(s: string): string {
  const d = s.replace(/\D/g, "");
  if (d.length < 6) return "•••";
  if (d.startsWith("0") && d.length === 10) return `0${d[1]}•• ••• ${d.slice(-3)}`;
  return `+${d.slice(0, 3)} ${d[3]}•• •• ${d.slice(-4)}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-KE")} ${n === 1 ? one : many}`;

export const CATEGORY_LABEL: Record<string, string> = {
  food: "Restaurant",
  drinks: "Bar",
  nightlife: "Nightlife",
  hospitality: "Hotel",
  family: "Family",
  culture: "Culture",
  events: "Events venue",
  business: "Business venue",
  wellness: "Wellness",
  getaways: "Getaway",
};
