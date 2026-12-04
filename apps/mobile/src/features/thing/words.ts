/**
 * The words of the thing-to-do page, as plain functions of the row (docs/product/20 part 1). Nothing here
 * reads the clock: the caller passes `now`. Times and dates are city time, never the phone's.
 */
import { MONTH_SHORT, cityParts } from "../explore/hub/time";
import { brandWords, humanise, money } from "../explore/hub/words";
import type { DayPart, FactField, Thing, ThingSourceLink } from "./types";

/** Where a thing-to-do card opens. */
export function thingHref(activityId: string): string {
  return `/thing/${activityId}`;
}

const DAY_PART_WORD: Record<DayPart, string> = { morning: "Morning", afternoon: "Afternoon", sundowner: "Sundowner", evening: "Evening", late: "Late" };
const DAY_ORDER: readonly DayPart[] = ["morning", "afternoon", "sundowner", "evening", "late"];

/** "Morning and afternoon", "Morning, afternoon and evening". In the order of the day, whatever order they came in. */
export function dayPartWords(parts: readonly DayPart[]): string | null {
  const known = DAY_ORDER.filter((p) => parts.includes(p)).map((p) => DAY_PART_WORD[p]);
  if (known.length === 0) return null;
  if (known.length === 1) return known[0]!;
  // "Morning, evening and late": only the first word keeps its capital.
  const lower = known.map((w, i) => (i === 0 ? w : w.toLowerCase()));
  return `${lower.slice(0, -1).join(", ")} and ${lower[lower.length - 1]}`;
}

/** "Best at sunset", "Best at sunrise", or null. */
export function bestAtWords(bestAt: Thing["bestAt"]): string | null {
  return bestAt === "sunset" ? "Best at sunset" : bestAt === "sunrise" ? "Best at sunrise" : null;
}

function span(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const h = minutes / 60;
  if (Number.isInteger(h)) return h === 1 ? "1 hour" : `${h} hours`;
  if (minutes % 30 === 0) return `${h} hours`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** "About 2 hours", "1 to 2 hours", "30 to 45 minutes". Null when no length is known. */
export function durationWords(d: Thing["durationMinutes"]): string | null {
  if (!d) return null;
  const lo = d.min ?? d.max;
  const hi = d.max ?? d.min;
  if (lo === null || hi === null) return null;
  if (lo === hi) return `About ${span(lo)}`;
  // "30 to 45 minutes" and "1 to 2 hours" share the unit; "45 minutes to 2 hours" does not.
  if (lo < 60 && hi < 60) return `${lo} to ${hi} minutes`;
  if (lo >= 60 && hi >= 60 && lo % 30 === 0) return `${lo / 60} to ${span(hi)}`;
  return `${span(lo)} to ${span(hi)}`;
}

/** "Free" only when the source page says so (0 and 0). No price is "Price not stated", never free. */
export function priceWords(p: Thing["price"]): string {
  if (!p) return "Price not stated";
  if (p.minMinor === 0 && p.maxMinor === 0) return "Free";
  const hi = money(p.maxMinor, p.currency);
  if (p.minMinor === p.maxMinor || p.minMinor === 0) return `${p.minMinor === 0 ? "Under " : ""}${hi} a head`;
  return `${money(p.minMinor, p.currency)} to ${hi} a head`;
}

export function kidsWords(k: Thing["goodWithKids"]): string {
  return k === true ? "Yes, good with kids" : k === false ? "Not one for kids" : "Not known";
}

export function settingWords(s: Thing["setting"], weatherMatters: boolean | null): string | null {
  if (!s) return null;
  const base = s === "indoor" ? "Indoors" : s === "outdoor" ? "Outdoors" : "Indoors and outdoors";
  return weatherMatters ? `${base}. Rain can spoil it` : base;
}

export function groupWords(g: Thing["group"]): string | null {
  if (!g) return null;
  if (g.min && g.max) return g.min === g.max ? `Groups of ${g.min}` : `Groups of ${g.min} to ${g.max}`;
  if (g.max) return `Groups of up to ${g.max}`;
  if (g.min) return `Groups of ${g.min} or more`;
  return null;
}

export function ageWords(age: number | null): string | null {
  return age && age > 0 ? `${age}+ only` : null;
}

export interface BookingLook {
  /** The row's value: "Just turn up". */
  text: string;
  /** The page to open, http or https only. */
  href: string | null;
  /** The button's words, when there is a page to open. */
  action: string | null;
}

/** How to book. Walk-in is "Just turn up". We invent no phone number or link: a call points to the place page. */
export function bookingLook(b: Thing["booking"], hasPlace: boolean): BookingLook {
  if (!b) return { text: "Not stated. Check with the venue", href: null, action: null };
  const href = safeHref(b.url ?? undefined) ?? null;
  switch (b.method) {
    case "walk_in": return { text: "Just turn up", href: null, action: null };
    case "link": return { text: "Book on their website", href, action: href ? "Book" : null };
    case "partner": return { text: "Book through a partner site", href, action: href ? "Book" : null };
    case "call": return { text: hasPlace ? "Book by phone. The number is on the place page" : "Book by phone", href: null, action: null };
    default: return { text: humanise(String(b.method)), href: null, action: null };
  }
}

/** A link out is only ever http or https. Anything else gives no link. */
export function safeHref(href: string | null | undefined): string | undefined {
  if (!href) return undefined;
  return /^https?:\/\/[^\s]+$/i.test(href.trim()) ? href.trim() : undefined;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** "Checked 3 hours ago" inside a day, else "Checked 4 Nov" (city date). Null time: "Not checked yet". */
export function checkedWords(iso: string | null | undefined, now: Date): string {
  if (!iso) return "Not checked yet";
  const at = new Date(iso);
  const age = now.getTime() - at.getTime();
  if (!Number.isFinite(age)) return "Not checked yet";
  if (age < 2 * 60_000) return "Checked just now";
  if (age < HOUR) return `Checked ${Math.round(age / 60_000)} minutes ago`;
  if (age < DAY) {
    const h = Math.round(age / HOUR);
    return `Checked ${h} ${h === 1 ? "hour" : "hours"} ago`;
  }
  const p = cityParts(at);
  return `Checked ${p.day} ${MONTH_SHORT[p.month - 1]}`;
}

/** A thing to do is re-checked every 90 days (spec 20, Freshness). Older than that, or never: not fresh. */
export function isStale(iso: string | null | undefined, now: Date): boolean {
  if (!iso) return true;
  const age = now.getTime() - new Date(iso).getTime();
  return !(age <= 90 * DAY);
}

/** The line under a fact row: the sources behind that fact, or an honest "Source not recorded". */
export function factSourceLine(thing: Pick<Thing, "sources" | "factSources">, field: FactField): string {
  const ids = thing.factSources[field] ?? [];
  const names = ids.map((id) => thing.sources.find((s) => s.id === id)?.name).filter((n): n is string => !!n);
  const unique = [...new Set(names.map(brandWords))];
  return unique.length ? `Source: ${unique.join(", ")}` : "Source not recorded";
}

/** "Karura Forest walk": kind, area and price on one line. */
export function metaLine(t: Pick<Thing, "kindLabel" | "area" | "price">): string {
  return [t.kindLabel, t.area, t.price ? priceWords(t.price) : null].filter(Boolean).join(" · ");
}

/** The source rows: a name, the page if there is one, and the check time. */
export function sourceRows(t: Pick<Thing, "sources">, now: Date): Array<{ id: string; name: string; href: string | null; checked: string }> {
  return t.sources.map((s: ThingSourceLink) => ({ id: s.id, name: brandWords(s.name), href: safeHref(s.href) ?? null, checked: checkedWords(s.checkedAt, now) }));
}
