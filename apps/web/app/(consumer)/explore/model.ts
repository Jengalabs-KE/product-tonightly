// Explore on the web: the page address holds the whole state (the time, the kinds, list or map, the picked
// day), so every state is a link and renders on the server. This file turns that address into the one
// Explore request, and the reply's cards into what the page draws. Pure, for tests.
import { EXPLORE_KINDS, EXPLORE_WINDOWS, shownReasons, type ExploreReason, type ExploreSource, type ExploreWindow, type TrustKind } from "@tonightly/ui-web";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { categoryName, dayLabel, freshness, joinMeta } from "@/src/consumer/lib/format";
import { safeHttpUrl } from "@/src/consumer/lib/safe-url";
import { wallToIso } from "@/src/consumer/lib/time";
import { cityDay, daysAhead } from "@/src/consumer/lib/windows";
import type { CardKind, ExploreRequest, ReplyCard, ReplyReason, ReplySource, RequestWindow } from "./types";

export type View = "list" | "map";

export type ExploreState = {
  /** The time switch. "tomorrow" and "day" both ask for a picked day. */
  when: ExploreWindow;
  /** Only with `when: day`: the city date. */
  date: string | null;
  /** The chosen kind ids, in the kit's order. Empty means every kind. */
  kinds: string[];
  view: View;
};

/** The switch opens on Now, the request's own default. */
export const DEFAULT_WHEN: ExploreWindow = "now";
/** A day can be picked from today to this many days ahead. */
export const MAX_DAYS_AHEAD = 14;

type RawSP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : Array.isArray(v) ? v[0] : undefined);

/** Known kinds only, once each, in the kit's order: so one set of kinds has one address. */
export function cleanKinds(ids: readonly string[]): string[] {
  return EXPLORE_KINDS.filter((k) => ids.includes(k.id)).map((k) => k.id);
}

/** A date the page lets a person pick: a real city date, from today to 14 days ahead. */
export function pickableDate(date: string | undefined, now: Date): date is string {
  const ahead = daysAhead(date, now);
  return ahead !== null && ahead >= 0 && ahead <= MAX_DAYS_AHEAD;
}

/** The address as a state. Unknown times and kinds and odd dates are dropped, never sent on. */
export function parse(raw: RawSP, now: Date): ExploreState {
  const w = one(raw.when);
  const when = EXPLORE_WINDOWS.find((x) => x.value === w)?.value ?? DEFAULT_WHEN;
  const date = one(raw.date);
  return {
    when,
    // "Pick a day" opens on tomorrow: with no date, or one that cannot be picked.
    date: when === "day" ? (pickableDate(date, now) ? date : cityDay(now, 1)) : null,
    kinds: cleanKinds((one(raw.kinds) ?? "").split(",").map((x) => x.trim())),
    view: one(raw.view) === "map" ? "map" : "list",
  };
}

/** The address for a state (the reverse of `parse`). */
export function href(s: ExploreState, change: Partial<ExploreState> = {}): string {
  const n = { ...s, ...change };
  const qs = new URLSearchParams();
  if (n.when !== DEFAULT_WHEN) qs.set("when", n.when);
  if (n.when === "day" && n.date) qs.set("date", n.date);
  const kinds = cleanKinds(n.kinds);
  if (kinds.length) qs.set("kinds", kinds.join(","));
  if (n.view === "map") qs.set("view", "map");
  // Commas are safe in an address and read better than %2C.
  const str = qs.toString().replace(/%2C/g, ",");
  return str ? `/explore?${str}` : "/explore";
}

/** The address after a tap on the time switch. Leaving "Pick a day" drops the date. */
export function whenHref(s: ExploreState, when: ExploreWindow): string {
  return href(s, { when, date: when === "day" ? s.date : null });
}
/** The address after a tap on a kind chip: the kit sends the new list, and an empty one for "All kinds". */
export function kindsHref(s: ExploreState, kinds: string[]): string {
  return href(s, { kinds });
}
/** The address for a picked day. */
export function dateHref(s: ExploreState, date: string): string {
  return href(s, { when: "day", date });
}

/**
 * The one Explore request for a state. "Tomorrow" is not a window of the request: it is `day` with
 * tomorrow's city date. The chips are the request's `categories`; the three kinds of card are all asked for.
 */
export function toRequest(s: ExploreState, now: Date): ExploreRequest {
  const window: RequestWindow = s.when === "tomorrow" ? "day" : s.when;
  return {
    city: DEFAULT_CITY.slug,
    window,
    ...(window === "day" ? { date: s.when === "day" && s.date ? s.date : cityDay(now, 1) } : {}),
    ...(s.kinds.length ? { categories: cleanKinds(s.kinds) } : {}),
    where: "city",
    source: "web",
  };
}

/** "Sat 5 Dec" for a city date. */
export function dateLabel(date: string): string {
  return dayLabel(wallToIso(date, 12 * 60));
}

// Reasons --------------------------------------------------------------------------------------------

/** The reason codes that say nothing about the person (spec part 4, "Personal? No"). */
export const NOT_PERSONAL_CODES: ReadonlySet<string> = new Set([
  "time.starts_in", "time.starts_at", "time.on_now", "time.open_till", "time.open_all_day", "time.best_at_sunset", "time.day_part", "time.takes",
  "distance.area", "price.under_budget", "price.free", "group.fits", "kids.ok", "fresh.checked", "fresh.venue", "buzz.label",
  "weather.dry", "weather.indoors", "new.this_week",
]);

/**
 * The reply sends a code and a sentence, with no "personal" flag, so the page decides. A reason is personal
 * when its code is about taste, friends or the person's distance, when it has no code, and when the code is
 * one this page does not know: anything not on the list above is treated as personal.
 */
export function isPersonalReason(code: string | undefined | null): boolean {
  if (!code) return true;
  if (code.startsWith("taste.") || code.startsWith("friends.") || code === "distance.minutes") return true;
  return !NOT_PERSONAL_CODES.has(code);
}

/** The web Explore is not personal in this part and is never a shared plan screen. */
export const PERSONALISED = false;
export const SHARED = false;

/**
 * The reasons this page may draw, each marked for the kit. Personal reasons are dropped here, on the
 * server, so they are never sent to the browser at all; the kit drops them again.
 */
export function reasonsToDraw(reasons: readonly ReplyReason[], hasFlag = false): ExploreReason[] {
  const marked: ExploreReason[] = reasons
    .filter((r) => typeof r?.text === "string" && r.text.trim() !== "")
    // Buzz never sits beside a warning.
    .filter((r) => !(hasFlag && r.code === "buzz.label"))
    .map((r) => ({ ...(r.code ? { code: r.code } : {}), text: r.text, personal: isPersonalReason(r.code) }));
  return shownReasons(marked, { shared: SHARED, personalised: PERSONALISED });
}

// Cards ----------------------------------------------------------------------------------------------

/** One card as the page draws it, in the list and under the map. Only what may be shown is in here. */
export type CardView = {
  id: string;
  kind: CardKind;
  /** "Place", "Event" or "Thing to do". */
  kindWord: string;
  title: string;
  subtitle: string | null;
  /** The category and the area. */
  meta: string;
  timeLine: string | null;
  price: string | null;
  trust: TrustKind;
  flags: string[];
  buzz: string | null;
  reasons: ExploreReason[];
  /** Every source, with a link only when it is a plain web address, and its check time in words. */
  sources: ExploreSource[];
  /** A way to book or get tickets, when the reply gives a plain web link. */
  booking: { label: string; href: string } | null;
  lat: number | null;
  lng: number | null;
};

const KIND_WORD: Record<CardKind, string> = { place: "Place", event: "Event", activity: "Thing to do" };
const TRUST: Record<string, TrustKind> = { Verified: "verified", Found: "found", Unconfirmed: "unconfirmed" };
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** A kind of thing to do by its label, else a place or event category. */
export function categoryLabel(category: string): string {
  return EXPLORE_KINDS.find((k) => k.id === category)?.label ?? categoryName(category);
}

/** One source for the kit: the link only when it is http or https, the check time from `freshness()`. */
export function toSource(s: ReplySource, kind: CardKind, now: Date): ExploreSource {
  const link = safeHttpUrl(s.link);
  // U30: nobody checked it, so its date is the source's and is never called a check.
  if (s.seenOnly) {
    const seen = s.checkedAt ? `, seen ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" }).format(new Date(s.checkedAt))}` : "";
    return { name: `${s.name} (not checked yet${seen})`, ...(link ? { href: link } : {}) };
  }
  const fresh = s.checkedAt ? freshness(s.checkedAt, kind === "event" ? "event" : "place", now).text : null;
  // freshness() says "Checked 2h ago"; the kit's line adds its own "checked".
  const checked = fresh?.startsWith("Checked ") ? fresh.slice("Checked ".length) : undefined;
  return { name: s.name, ...(link ? { href: link } : {}), ...(checked ? { checked } : {}) };
}

/** A reply card as the page draws it, or null when it has no source: a card with none is never shown. */
export function toCard(c: ReplyCard, now: Date): CardView | null {
  const sources = (c.sources ?? []).filter((s) => typeof s?.name === "string" && s.name.trim() !== "");
  if (!sources.length) return null;
  const flags = (c.flags ?? []).filter(Boolean);
  // "18+, bring ID" is information, not a warning.
  const warned = flags.some((f) => !/^\d+\+/.test(f));
  const bookingLink = safeHttpUrl(c.booking?.link);
  return {
    id: c.id,
    kind: c.kind,
    kindWord: KIND_WORD[c.kind] ?? "Place",
    title: c.title,
    subtitle: c.subtitle || null,
    meta: joinMeta([c.category ? categoryLabel(c.category) : null, c.area]),
    timeLine: c.timeLine || null,
    price: c.price || null,
    trust: TRUST[c.trust] ?? "unconfirmed",
    flags,
    // Buzz never sits beside a warning.
    buzz: warned ? null : c.buzz || null,
    reasons: reasonsToDraw(c.reasons ?? [], warned),
    sources: sources.map((s) => toSource(s, c.kind, now)),
    booking: bookingLink ? { label: c.booking?.how === "tickets" ? "Get tickets" : "Book", href: bookingLink } : null,
    lat: num(c.location?.lat),
    lng: num(c.location?.lng),
  };
}

/** The map and the list show one set: each card is a pin, or (with no spot) marked as not on the map. */
export function pinsFor(cards: readonly CardView[]): Array<{ id: string; name: string; href: string; meta: string; lat: number; lng: number }> {
  return cards.flatMap((c) => (c.lat !== null && c.lng !== null
    ? [{ id: c.id, name: c.title, href: `#${cardAnchor(c.id)}`, meta: joinMeta([c.kindWord, c.meta, c.timeLine]), lat: c.lat, lng: c.lng }]
    : []));
}

/** Where a pin leads: the card under the map. */
export const cardAnchor = (id: string) => `explore-card-${id}`;
