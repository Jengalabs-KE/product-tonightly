import { z } from "zod";
import { IsoTime } from "./common";
import { webLink } from "./listings";
import { DATA_TIME_ZONE, HOUR, MINUTE, DAY, MONTHS, STALE_LIMITS, WEEKDAYS_LONG, parts, toDate, nairobiDayKey, dayMonth, weekdayDayMonth, isPlaceStale } from "./data-dates";
export { DATA_TIME_ZONE, STALE_LIMITS, nairobiDayKey, dayMonth, weekdayDayMonth, isPlaceStale };

/**
 * pu1: the shared data rules for every full-data screen (briefs/pu1-full-data.md, section 2).
 * One place decides "checked", stale, "usually open", rounded counts, credits and paused sources,
 * so no screen keeps its own copy of the 7-day, 1-day or 2-hour limits.
 *
 * Every date and time here is shown in Nairobi time, whatever zone the device is in.
 * Counts from social sources are rounded down; Takes are our own and exact.
 * Nothing here carries a poster's name, handle or photo: the record shapes are strict, so such a
 * field fails to parse.
 */


/** A public trend needs this many public posts this week (live sources only) to show. */
export const TREND_THRESHOLD = 20;
/** "Rising": this week's public count is at least this times last week's (brief Question 5, recommended). */
export const RISING_RATIO = 1.5;
/** Events show from now to this many Nairobi days ahead, today included. */
export const EVENT_WINDOW_DAYS = 14;
/** "Tonight" runs until this hour the next morning, Nairobi time. */
const NIGHT_ENDS_HOUR = 5;

// ---------------------------------------------------------------------------------------------------
// Sources

export const DataSourceId = z.enum([
  "overture",
  "openstreetmap",
  "foursquare_open",
  "venue_claim",
  "venue_site",
  "gmaps_public",
  "tiktok_cc",
  "instagram_public",
  "ticket_seller",
  "takes",
]);
export type DataSourceId = z.infer<typeof DataSourceId>;

/** One row of the source registry: what the `sources` screen lists and what every paused state reads. */
export const DataSource = z.strictObject({
  id: DataSourceId,
  /** The name on the sources screen. */
  label: z.string().min(1).max(80),
  /** What it gives, in plain words. */
  gives: z.string().min(1).max(160),
  /** Rows with the same group show as one line on the sources screen. */
  group: z.string().min(1).max(80),
  cadence: z.enum(["hourly", "daily", "weekly"]),
  /** The per-source kill switch (decision 46). */
  state: z.enum(["on", "paused"]),
  lastOkAt: IsoTime.nullable(),
});
export type DataSource = z.infer<typeof DataSource>;
export const DataSourceList = z.array(DataSource);

/** How a source is named in a credit line ("From <name> · checked 8 Dec"). */
export const SOURCE_CREDIT_NAME: Record<DataSourceId, string> = {
  overture: "Overture",
  openstreetmap: "OpenStreetMap",
  foursquare_open: "Foursquare open places",
  venue_claim: "the venue (claimed page)",
  venue_site: "the venue's own site",
  gmaps_public: "Google Maps public page",
  tiktok_cc: "TikTok Creative Center",
  instagram_public: "Instagram public counts",
  ticket_seller: "the ticket seller's page",
  takes: "Plansy Takes",
};

/** A source is live only when the registry lists it and it is on. Unknown means not live. */
export function isLive(registry: readonly DataSource[], id: DataSourceId): boolean {
  return registry.some((s) => s.id === id && s.state === "on");
}

/** Drops every item whose source is not live: a paused source's values never reach a screen. */
export function dropPaused<T extends { source: DataSourceId }>(items: readonly T[], registry: readonly DataSource[]): T[] {
  return items.filter((i) => isLive(registry, i.source));
}

// ---------------------------------------------------------------------------------------------------
// The sources screen (U1 `sources`), shared by web and phone

const CADENCE = { hourly: "Hourly", daily: "Daily", weekly: "Weekly" } as const;

export type SourceGroup = { name: string; rows: DataSource[] };

/** Rows with the same group show as one line, in registry order. */
export function groupSources(registry: readonly DataSource[]): SourceGroup[] {
  const groups = new Map<string, SourceGroup>();
  for (const s of registry) {
    const g = groups.get(s.group) ?? { name: s.group, rows: [] };
    g.rows.push(s);
    groups.set(s.group, g);
  }
  return [...groups.values()];
}

/** "Weekly", "Paused", or "Weekly · Claimed pages paused" when only part of a group is off. */
export function groupState(g: SourceGroup): { text: string; paused: boolean } {
  const on = g.rows.filter((s) => s.state === "on");
  if (!on.length) return { text: "Paused", paused: true };
  const off = g.rows.filter((s) => s.state !== "on");
  return { text: [CADENCE[on[0]!.cadence], off.length ? `${off.map((s) => s.label).join(", ")} paused` : null].filter(Boolean).join(" · "), paused: false };
}

// ---------------------------------------------------------------------------------------------------
// Time and dates, always in Nairobi time

/** "4pm", "5:40pm", "midnight", "noon". */
export function clock(at: string | Date): string {
  const { h, min } = parts(toDate(at));
  if (min === 0 && h === 0) return "midnight";
  if (min === 0 && h === 12) return "noon";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${min ? `:${String(min).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}
/** The instant a Nairobi calendar day ("2026-12-08") starts, plus `hours`. Nairobi is UTC+3 all year. */
function nairobiDayStart(key: string, hours = 0): Date {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, hours - 3));
}
function addDays(key: string, n: number): string {
  return nairobiDayKey(new Date(nairobiDayStart(key, 12).getTime() + n * DAY));
}
/** "today", "yesterday" or "8 Dec". */
function relativeDay(at: string, now: Date): string {
  const k = nairobiDayKey(at);
  const today = nairobiDayKey(now);
  if (k === today) return "today";
  if (k === addDays(today, -1)) return "yesterday";
  return dayMonth(at);
}
/** "5pm", "yesterday at 5pm", "8 Dec at 5pm": a time of day, with its day when it is not today's. */
export function atWords(at: string, now: Date): string {
  const day = relativeDay(at, now);
  return day === "today" ? clock(at) : `${day} at ${clock(at)}`;
}

/** "Saved at 9:10am", "Saved yesterday at 9pm", "Saved 9 Dec at 9:10am". */
function savedWords(savedAt: string, now: Date): string {
  const words = atWords(savedAt, now);
  return words === clock(savedAt) ? `Saved at ${words}` : `Saved ${words}`;
}

// ---------------------------------------------------------------------------------------------------
// Stale rules

export function isTrendStale(lastRunAt: string | null, now: Date): boolean {
  return lastRunAt === null || now.getTime() - Date.parse(lastRunAt) > STALE_LIMITS.trendMs;
}
/**
 * U47: what follows a place's price a head. A price on a place checked in the last 7 days stands alone; an older one
 * says how old the check is; one never checked says so. Nothing is added when the server sent no date.
 */
export function priceAge(lastVerified: string | null | undefined, now: Date): string {
  if (lastVerified === undefined) return "";
  if (lastVerified === null) return ", not checked";
  if (!isPlaceStale(lastVerified, now)) return "";
  const p = parts(toDate(lastVerified));
  return `, as of ${MONTHS[p.m - 1]} ${p.y}`;
}

/**
 * U38: the price on a plan's card. An event's figure is its lowest ticket, a place's is what people spend a
 * head, and 0 is free. `money` is the amount as the screen writes it ("KSh 2,200"); null with no price.
 */
export function cardPrice(minor: number | null, money: string | null, isEvent: boolean): string | null {
  if (minor === 0) return "Free";
  if (!money) return null;
  return isEvent ? `from ${money}` : `about ${money} a head`;
}
/** When the card's place or event was last checked. Nothing is said when the server sent no answer. */
export function cardChecked(checkedAt: string | null | undefined, now: Date): string | null {
  if (checkedAt === undefined) return null;
  if (checkedAt === null) return "not checked yet";
  const year = parts(toDate(checkedAt)).y;
  return `checked ${dayMonth(checkedAt)}${year === parts(now).y ? "" : ` ${year}`}`;
}

/**
 * What a Trending list says about its counts: the hour they were counted and the 7 days each covers. Past the
 * 2-hour limit the list is not called "now". With no hour sent (nothing listed) no time is claimed.
 */
export function trendingHead(countedAt: string | null | undefined, now: Date): { title: string; line: string | null } {
  if (!countedAt) return { title: "Trending now", line: null };
  const at = atWords(countedAt, now);
  if (isTrendStale(countedAt, now)) return { title: "Trending", line: `Old counts, from ${at}. Each covers the 7 days before.` };
  return { title: "Trending now", line: `Counted ${at === clock(countedAt) ? "today at " : ""}${at}, from the last 7 days.` };
}
export function isEventsStale(runFinishedAt: string | null, now: Date): boolean {
  return runFinishedAt === null || nairobiDayKey(runFinishedAt) !== nairobiDayKey(now);
}

// ---------------------------------------------------------------------------------------------------
// Checked lines

/** "Checked 8 Dec", amber (stale) after 7 days. */
export function checkedPlace(lastCheckedAt: string | null, now: Date): { text: string; stale: boolean } {
  if (lastCheckedAt === null) return { text: "Not checked yet", stale: true };
  return { text: `Checked ${dayMonth(lastCheckedAt)}`, stale: isPlaceStale(lastCheckedAt, now) };
}
/** "Checked today 4pm" or "Checked 10 Dec 6am". */
export function checkedEvent(checkedAt: string, now: Date): string {
  return `Checked ${relativeDay(checkedAt, now)} ${clock(checkedAt)}`;
}
/** "Updated 20 min ago" for a trend run. */
export function updatedAgo(lastRunAt: string | null, now: Date): string {
  if (lastRunAt === null) return "Not updated yet";
  const ago = now.getTime() - Date.parse(lastRunAt);
  if (ago < MINUTE) return "Updated just now";
  if (ago < HOUR) return `Updated ${Math.floor(ago / MINUTE)} min ago`;
  if (ago < DAY) return `Updated ${Math.floor(ago / HOUR)} hr ago`;
  return `Updated ${dayMonth(lastRunAt)}`;
}
/** A saved row offline: "Saved at 5:12pm · checked 8 Dec", and never an open status. */
export function savedLine(savedAt: string, lastCheckedAt: string | null): string {
  return `Saved at ${clock(savedAt)} · ${lastCheckedAt ? `checked ${dayMonth(lastCheckedAt)}` : "not checked yet"}`;
}

export type OpenStatus = { state: "open" | "opens" | "closed" | "unknown"; time: string | null };

/** The open line. Stale never claims open ("Usually open till …"); offline shows nothing. */
export function openStatusLine(status: OpenStatus | null, ctx: { stale: boolean; offline: boolean }): string | null {
  if (ctx.offline) return null;
  if (!status || status.state === "unknown" || (status.state !== "closed" && !status.time)) return "Hours not known";
  const usually = ctx.stale ? "Usually " : "";
  if (status.state === "open") return `${usually}${ctx.stale ? "open" : "Open"} till ${status.time}`;
  if (status.state === "opens") return `${usually}${ctx.stale ? "opens" : "Opens"} ${status.time}`;
  return ctx.stale ? "Hours may have changed" : "Closed now";
}

// ---------------------------------------------------------------------------------------------------
// Counts and credits

const grouped = (n: number) => n.toLocaleString("en-GB");

/**
 * A social count, rounded down (brief Question 4, recommended): under 10 exact, 10 to 999 down to the
 * nearest 10, 1,000 and over down to the nearest 100. Rounded counts end with "+".
 */
export function roundDownCount(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`not a count: ${n}`);
  if (n < 10) return String(n);
  const step = n < 1000 ? 10 : 100;
  return `${grouped(Math.floor(n / step) * step)}+`;
}
/** Our own count (Takes): exact. */
export function exactCount(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`not a count: ${n}`);
  return grouped(n);
}

/** "From Google Maps public page · checked 8 Dec". */
export function creditLine(source: DataSourceId, checkedAt: string): string {
  return `From ${SOURCE_CREDIT_NAME[source]} · checked ${dayMonth(checkedAt)}`;
}
/** Photos come from the venue's own site or its claimed page only; never a social post. */
export type PhotoSource = "venue_site" | "venue_claim";
export function photoCredit(source: PhotoSource): string {
  return `Photo: ${SOURCE_CREDIT_NAME[source]}`;
}
export const NO_PHOTO_TAG = "Drawn art, no photo yet";
export const NO_SOURCE_YET = "No source has it yet";

// ---------------------------------------------------------------------------------------------------
// Place facts

export const PlaceFactField = z.enum(["name", "kind", "address", "hours", "photos", "rating", "menu", "events", "phone"]);
export type PlaceFactField = z.infer<typeof PlaceFactField>;
export const PlaceFact = z.strictObject({ field: PlaceFactField, sources: z.array(DataSourceId), checkedAt: IsoTime.nullable() });
export type PlaceFact = z.infer<typeof PlaceFact>;

const FACT_LABEL: Record<PlaceFactField, string> = {
  name: "Name", kind: "Kind", address: "Address", hours: "Hours", photos: "Photos", rating: "Rating", menu: "Menu and prices", events: "Events", phone: "Phone",
};
const sentenceStart = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Where this comes from": each fact with its live sources and date; a fact with none says so. */
export function livePlaceFacts(facts: readonly PlaceFact[], registry: readonly DataSource[]): Array<{ field: PlaceFactField; label: string; line: string; missing: boolean }> {
  return facts.map((f) => {
    const live = f.sources.filter((s) => isLive(registry, s));
    if (!live.length || !f.checkedAt) return { field: f.field, label: FACT_LABEL[f.field], line: NO_SOURCE_YET, missing: true };
    const names = sentenceStart(live.map((s) => SOURCE_CREDIT_NAME[s]).join(", "));
    return { field: f.field, label: FACT_LABEL[f.field], line: `${names} · checked ${dayMonth(f.checkedAt)}`, missing: false };
  });
}

// ---------------------------------------------------------------------------------------------------
// Trends

const PUBLIC_TREND_SOURCES = ["tiktok_cc", "instagram_public"] as const;
type PublicTrendSource = (typeof PUBLIC_TREND_SOURCES)[number];
const TREND_SHORT: Record<PublicTrendSource, string> = { tiktok_cc: "TikTok", instagram_public: "Instagram" };
const TREND_WHY_LABEL: Record<PublicTrendSource | "takes", string> = {
  tiktok_cc: "TikTok (Creative Center public trend page)",
  instagram_public: "Instagram (public post counts)",
  takes: "Takes on Plansy",
};

const Count = z.number().int().nonnegative();
const PublicCount = z.strictObject({ week: Count, lastWeek: Count, daily: z.array(Count).length(7) });

/** One place's trend counts for the week. Counts only: never who posted. */
export const TrendRecord = z.strictObject({
  placeId: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  kind: z.string().min(1).max(60),
  area: z.string().min(1).max(60),
  counts: z.strictObject({ tiktok_cc: PublicCount.optional(), instagram_public: PublicCount.optional(), takes: z.strictObject({ week: Count }).optional() }),
  /** First week on the feed. */
  newOnFeed: z.boolean(),
});
export type TrendRecord = z.infer<typeof TrendRecord>;

export type TrendRow = { rank: number; placeId: string; name: string; kind: string; area: string; countLine: string; sourcesLine: string; badge: "Rising" | "New" | null };
export type TrendFeed =
  | { state: "paused" }
  | { state: "none"; title: string; body: string }
  | { state: "ready"; rows: TrendRow[]; headLine: string; stale: boolean; staleLine: string | null; pausedNote: string | null; fewerLine: string | null };

function liveTrendSources(registry: readonly DataSource[]): PublicTrendSource[] {
  return PUBLIC_TREND_SOURCES.filter((s) => isLive(registry, s));
}

export function buildTrendFeed(input: {
  trends: readonly TrendRecord[];
  registry: readonly DataSource[];
  lastRunAt: string | null;
  /** null: all of the city. */
  area: string | null;
  now: Date;
  /** Offline: when the list was saved. No "Updated" claim then. */
  savedAt?: string;
}): TrendFeed {
  const live = liveTrendSources(input.registry);
  if (!live.length) return { state: "paused" };
  const paused = PUBLIC_TREND_SOURCES.filter((s) => !live.includes(s));

  const scored = input.trends
    .filter((t) => input.area === null || t.area === input.area)
    .map((t) => {
      const has = live.filter((s) => t.counts[s] !== undefined);
      const week = has.reduce((n, s) => n + t.counts[s]!.week, 0);
      const lastWeek = has.reduce((n, s) => n + t.counts[s]!.lastWeek, 0);
      return { t, has, week, lastWeek };
    })
    .filter((x) => x.week >= TREND_THRESHOLD)
    .sort((a, b) => b.week - a.week || a.t.name.localeCompare(b.t.name));

  const stale = input.savedAt === undefined && isTrendStale(input.lastRunAt, input.now);
  // "Nothing trending" is a claim about this week: never make it from stale counts.
  if (!scored.length && !paused.length && !stale) {
    const where = input.area ?? "Nairobi";
    return { state: "none", title: `Nothing trending in ${where}`, body: `A place needs ${TREND_THRESHOLD}+ public posts this week to show here. No source is paused.` };
  }

  const rows: TrendRow[] = scored.map((x, i) => ({
    rank: i + 1,
    placeId: x.t.placeId,
    name: x.t.name,
    kind: x.t.kind,
    area: x.t.area,
    countLine: `${roundDownCount(x.week)} posts this week`,
    sourcesLine: x.has.map((s) => TREND_SHORT[s]).join(", "),
    badge: x.t.newOnFeed ? "New" : x.lastWeek > 0 && x.week >= RISING_RATIO * x.lastWeek ? "Rising" : null,
  }));
  const pausedNote = paused.length
    ? `${paused.map((s) => TREND_SHORT[s]).join(" and ")} counts are paused for now. These use ${live.map((s) => SOURCE_CREDIT_NAME[s]).join(" and ")} only.`
    : null;
  return {
    state: "ready",
    rows,
    headLine: `${input.savedAt !== undefined ? savedWords(input.savedAt, input.now) : updatedAgo(input.lastRunAt, input.now)} · Counts this week`,
    stale,
    staleLine: !stale
      ? null
      : input.lastRunAt
        ? `These counts are from ${relativeDay(input.lastRunAt, input.now) === "today" ? "" : `${relativeDay(input.lastRunAt, input.now)} at `}${clock(input.lastRunAt)}. Trends normally refresh every hour.`
        : "Trend counts have not been updated yet.",
    pausedNote,
    fewerLine: paused.length ? "Fewer places than usual have counts this week." : null,
  };
}

/** Why a place is trending: counts by live source, Takes exact, and the last 7 days from live public sources. */
export function trendWhy(trend: TrendRecord, registry: readonly DataSource[], checkedAt: string, now: Date): {
  rows: Array<{ source: PublicTrendSource | "takes"; label: string; count: string }>;
  foot: string;
  daily: Array<{ label: string; count: number }>;
} {
  const live = liveTrendSources(registry).filter((s) => trend.counts[s] !== undefined);
  const rows: Array<{ source: PublicTrendSource | "takes"; label: string; count: string }> = live.map((s) => ({ source: s, label: TREND_WHY_LABEL[s], count: roundDownCount(trend.counts[s]!.week) }));
  if (trend.counts.takes && isLive(registry, "takes")) rows.push({ source: "takes", label: TREND_WHY_LABEL.takes, count: exactCount(trend.counts.takes.week) });
  const today = nairobiDayKey(now);
  const daily = Array.from({ length: 7 }, (_, i) => ({
    label: parts(nairobiDayStart(addDays(today, i - 6), 12)).wd,
    count: live.reduce((n, s) => n + trend.counts[s]!.daily[i]!, 0),
  }));
  return { rows, foot: `Checked ${clock(checkedAt)}. Numbers are rounded down.`, daily };
}

export type TrendWhyView =
  | { state: "paused" }
  | { state: "missing"; name: string | null; title: string; body: string }
  | {
      state: "ready";
      placeId: string;
      name: string;
      kindLine: string;
      rows: Array<{ source: PublicTrendSource | "takes"; label: string; count: string }>;
      /** When the counts were checked, with the day when it is not today. */
      checkedLine: string;
      stale: boolean;
      staleLine: string | null;
      pausedNote: string | null;
      daily: Array<{ label: string; count: number }>;
      /** The chart in words, for screen readers. */
      chartLabel: string;
    };

/**
 * "Why it's trending" for one place (U1 `trending-why`). Shown only from counts that have a live source and
 * a check time: with no run time, no record or no live count, it says so and shows no number. Old counts
 * stay, marked with their day and time; the seven days end on the day of the run, not on today.
 */
export function buildTrendWhy(input: {
  trends: readonly TrendRecord[];
  registry: readonly DataSource[];
  lastRunAt: string | null;
  placeId: string;
  now: Date;
  /** Offline: when the counts were saved. No stale claim then. */
  savedAt?: string;
}): TrendWhyView {
  const live = liveTrendSources(input.registry);
  if (!live.length) return { state: "paused" };
  const trend = input.trends.find((t) => t.placeId === input.placeId);
  const counted = trend ? live.filter((s) => trend.counts[s] !== undefined) : [];
  if (!trend || !counted.length) {
    return {
      state: "missing",
      name: trend?.name ?? null,
      title: "No trend counts for this place",
      body: "No live source has counted public posts naming it this week.",
    };
  }
  if (input.lastRunAt === null) {
    return { state: "missing", name: trend.name, title: "Trend counts have no check time", body: "We only show counts with the time they were checked." };
  }
  const paused = PUBLIC_TREND_SOURCES.filter((s) => !live.includes(s));
  const pausedNote = paused.length ? `${paused.map((s) => TREND_SHORT[s]).join(" and ")} counts are paused for now and are not shown.` : null;
  const at = atWords(input.lastRunAt, input.now);
  if (counted.reduce((n, s) => n + trend.counts[s]!.week, 0) < TREND_THRESHOLD) {
    return {
      state: "missing",
      name: trend.name,
      // "Not trending this week" is a claim about this week: never make it from old counts.
      title: input.savedAt === undefined && isTrendStale(input.lastRunAt, input.now) ? "No fresh trend counts for this place" : "Not trending this week",
      body: `A place needs ${TREND_THRESHOLD}+ public posts in a week to trend. Counted ${at}.${pausedNote ? ` ${pausedNote}` : ""}`,
    };
  }
  const why = trendWhy(trend, input.registry, input.lastRunAt, new Date(input.lastRunAt));
  const stale = input.savedAt === undefined && isTrendStale(input.lastRunAt, input.now);
  return {
    state: "ready",
    placeId: trend.placeId,
    name: trend.name,
    kindLine: `${trend.kind} · ${trend.area}`,
    rows: why.rows,
    checkedLine: `${input.savedAt !== undefined ? `${savedWords(input.savedAt, input.now)}. ` : ""}Checked ${at}. Numbers are rounded down.`,
    stale,
    staleLine: stale ? `These counts are from ${at}. Trends normally refresh every hour.` : null,
    pausedNote,
    daily: why.daily,
    chartLabel: `Public posts by day, rounded down: ${why.daily.map((d) => `${d.label} ${roundDownCount(d.count)}`).join(", ")}`,
  };
}

// ---------------------------------------------------------------------------------------------------
// Events

export const EventRecord = z.strictObject({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(160),
  placeId: z.string().min(1).max(64).nullable(),
  venueName: z.string().min(1).max(120),
  startsAt: IsoTime,
  endsAt: IsoTime.nullable(),
  /** Minor units; null means free. */
  priceMinor: z.number().int().nonnegative().nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  ticketState: z.enum(["on_sale", "few_left", "sold_out"]).nullable(),
  source: z.enum(["ticket_seller", "venue_site"]),
  /** The organiser's or seller's own page, when we hold one. */
  ticketUrl: z.string().max(2000).nullable().optional(),
  checkedAt: IsoTime,
  tags: z.array(z.enum(["live_music"])),
});
export type EventRecord = z.infer<typeof EventRecord>;

export type EventChip = "next14" | "tonight" | "tickets" | "weekend" | "free" | "live_music";
export const EVENT_CHIPS: Record<EventChip, string> = {
  next14: "Next 14 days", tonight: "Tonight", tickets: "Tickets", weekend: "This weekend", free: "Free", live_music: "Live music",
};

export type EventRow = { id: string; name: string; venueName: string; placeId: string | null; time: string; price: string; source: string; tag: "Few left" | "Sold out" | null; checked: string };
export type EventDay = { key: string; label: string; rows: EventRow[] };
export type EventsList =
  | { state: "ready"; days: EventDay[]; headLine: string; staleLine: string | null; pausedNote: string | null }
  | { state: "empty"; title: string; body: string; action: "next14" | null }
  | { state: "source-off"; body: string; days: EventDay[]; headLine: string; staleLine: string | null };

const EMPTY_TITLE: Record<EventChip, string> = {
  next14: "Nothing listed yet",
  tonight: "Nothing listed for tonight",
  tickets: "No ticketed events listed",
  weekend: "Nothing listed for this weekend",
  free: "No free events listed",
  live_music: "No live music listed",
};

const SOURCE_SHORT: Record<EventRecord["source"], string> = { ticket_seller: "ticket seller", venue_site: "venue site" };

function price(e: EventRecord): string {
  if (e.priceMinor === null || e.priceMinor === 0) return "Free";
  return `${e.currency} ${grouped(Math.floor(e.priceMinor / 100))}`;
}

export function buildEventsList(input: {
  events: readonly EventRecord[];
  registry: readonly DataSource[];
  runFinishedAt: string | null;
  now: Date;
  chip: EventChip;
  /** T25 is open: drop an event at its start (today's rule) or keep it until its end. */
  dropAt?: "start" | "end";
  /** Offline: when the list was saved. No "Updated" claim and no stale banner then. */
  savedAt?: string;
}): EventsList {
  const { now } = input;
  const today = nairobiDayKey(now);
  const windowEnd = nairobiDayStart(addDays(today, EVENT_WINDOW_DAYS)).getTime();
  const goneAt = (e: EventRecord) => Date.parse(input.dropAt === "end" && e.endsAt ? e.endsAt : e.startsAt);
  const ticketsLive = isLive(input.registry, "ticket_seller");

  const upcoming = input.events
    .filter((e) => goneAt(e) > now.getTime() && Date.parse(e.startsAt) < windowEnd)
    .filter((e) => isLive(input.registry, e.source))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.name.localeCompare(b.name));

  // Before 5am it is still last night: tonight ends at 5am this morning, not tomorrow.
  const nightEnd = nairobiDayStart(parts(now).h < NIGHT_ENDS_HOUR ? today : addDays(today, 1), NIGHT_ENDS_HOUR).getTime();
  // This weekend: Friday to Sunday night of the current week (to 5am Monday); on a weekend day, from now.
  const wdIndex = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts(now).wd);
  const weekendStart = nairobiDayStart(addDays(today, Math.max(0, 4 - wdIndex))).getTime();
  const weekendEnd = nairobiDayStart(addDays(today, 7 - wdIndex), NIGHT_ENDS_HOUR).getTime();
  const inChip = (e: EventRecord): boolean => {
    const s = Date.parse(e.startsAt);
    switch (input.chip) {
      case "next14": return true;
      case "tonight": return s < nightEnd;
      case "tickets": return !!e.priceMinor && e.source === "ticket_seller";
      case "weekend": return s >= weekendStart && s < weekendEnd;
      case "free": return e.priceMinor === null || e.priceMinor === 0;
      case "live_music": return e.tags.includes("live_music");
    }
  };

  const stale = input.savedAt === undefined && isEventsStale(input.runFinishedAt, now);
  const staleLine = stale ? eventsStaleLine(input.runFinishedAt, now) : null;
  const last = addDays(today, EVENT_WINDOW_DAYS - 1);
  const firstLabel = parts(nairobiDayStart(today, 12));
  const lastLabel = parts(nairobiDayStart(last, 12));
  const span = firstLabel.m === lastLabel.m ? `${firstLabel.wd} ${firstLabel.d}` : weekdayDayMonth(nairobiDayStart(today, 12));
  const headLine = `${input.savedAt !== undefined ? savedWords(input.savedAt, now) : input.runFinishedAt ? `Updated ${relativeDay(input.runFinishedAt, now)} ${clock(input.runFinishedAt)}` : "Not updated yet"} · ${span} to ${weekdayDayMonth(nairobiDayStart(last, 12))}`;

  const group = (list: EventRecord[]): EventDay[] => {
    const days = new Map<string, EventDay>();
    for (const e of list) {
      const key = nairobiDayKey(e.startsAt);
      const day = days.get(key) ?? { key, label: weekdayDayMonth(e.startsAt), rows: [] };
      day.rows.push({
        id: e.id, name: e.name, venueName: e.venueName, placeId: e.placeId, time: clock(e.startsAt), price: price(e), source: SOURCE_SHORT[e.source],
        tag: e.ticketState === "few_left" ? "Few left" : e.ticketState === "sold_out" ? "Sold out" : null, checked: checkedEvent(e.checkedAt, now),
      });
      days.set(key, day);
    }
    return [...days.values()];
  };

  if (input.chip === "tickets" && !ticketsLive) {
    return {
      state: "source-off",
      body: "Ticket seller pages are paused for now, so ticketed events are not shown. Free events from venue sites are below.",
      days: group(upcoming.filter((e) => !e.priceMinor && e.source === "venue_site")),
      headLine,
      staleLine,
    };
  }

  const shown = upcoming.filter(inChip);
  if (!shown.length) {
    if (input.chip === "tonight") {
      const next = upcoming.find((e) => Date.parse(e.startsAt) >= nightEnd);
      if (next) {
        const within = Date.parse(next.startsAt) - now.getTime() < 6 * DAY;
        const when = within ? WEEKDAYS_LONG[parts(toDate(next.startsAt)).wd] : weekdayDayMonth(next.startsAt);
        return { state: "empty", title: "Nothing listed for tonight", body: `The next events are on ${when}.`, action: "next14" };
      }
    }
    return {
      state: "empty",
      title: EMPTY_TITLE[input.chip],
      body: input.chip === "next14" ? "Nothing is listed for the next 14 days. Check back tomorrow." : "Try the next 14 days.",
      action: input.chip === "next14" ? null : "next14",
    };
  }
  return {
    state: "ready",
    days: group(shown),
    headLine,
    staleLine,
    pausedNote: ticketsLive ? null : "Ticket seller pages are paused for now, so ticketed events are not shown.",
  };
}

function eventsStaleLine(runFinishedAt: string | null, now: Date): string {
  return runFinishedAt
    ? `Events were last updated ${relativeDay(runFinishedAt, now)} at ${clock(runFinishedAt)}. Times and prices may have changed.`
    : "Events have not been updated yet. Times and prices may have changed.";
}

/** The event page (U1 `event`). Null when its source is paused or it has gone (same rule as the list). */
export function buildEventView(e: EventRecord, registry: readonly DataSource[], now: Date, dropAt: "start" | "end" = "start", runFinishedAt?: string | null): {
  staleLine: string | null;
  name: string; when: string; venueName: string; placeId: string | null; tag: EventRow["tag"]; checked: string; price: string; source: string; tickets: boolean;
  /** Set only when tickets are on sale and we hold a real link (pf22). */
  ticketUrl: string | null;
} | null {
  if (!isLive(registry, e.source)) return null;
  if (Date.parse(dropAt === "end" && e.endsAt ? e.endsAt : e.startsAt) <= now.getTime()) return null;
  const tickets = e.source === "ticket_seller" && !!e.priceMinor && e.ticketState !== "sold_out";
  return {
    staleLine: runFinishedAt !== undefined && isEventsStale(runFinishedAt, now) ? eventsStaleLine(runFinishedAt, now) : null,
    name: e.name,
    when: `${weekdayDayMonth(e.startsAt)} · ${clock(e.startsAt)} · ${e.venueName}`,
    venueName: e.venueName,
    placeId: e.placeId,
    tag: e.ticketState === "few_left" ? "Few left" : e.ticketState === "sold_out" ? "Sold out" : null,
    checked: checkedEvent(e.checkedAt, now),
    price: price(e),
    source: creditLine(e.source, e.checkedAt),
    tickets,
    ticketUrl: tickets ? webLink(e.ticketUrl) : null,
  };
}

// ---------------------------------------------------------------------------------------------------
// The place page (U1 `place`, `place-sources`, `place-photos`, `place-bare`, `place-stale`)

const Weekday = z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);

/** One place as the place page needs it. Strict: no review text, no people, photos from venues only. */
export const PlaceRecord = z.strictObject({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  kind: z.string().min(1).max(60),
  area: z.string().min(1).max(60),
  /** Only after location consent; otherwise null and the area shows alone. */
  distanceM: z.number().int().nonnegative().nullable(),
  openStatus: z.strictObject({ state: z.enum(["open", "opens", "closed", "unknown"]), time: z.string().max(20).nullable() }).nullable(),
  hours: z.strictObject({ days: z.array(z.strictObject({ day: Weekday, range: z.string().min(1).max(60) })), source: DataSourceId, checkedAt: IsoTime }).nullable(),
  /** From Google Maps public pages only: the number and how many, never review text (decisions 24, 47). */
  rating: z.strictObject({ value: z.number().min(0).max(5), count: Count, source: z.literal("gmaps_public"), checkedAt: IsoTime }).nullable(),
  photos: z.array(z.strictObject({ url: z.url(), source: z.enum(["venue_site", "venue_claim"]), alt: z.string().min(1).max(160) })),
  menu: z.strictObject({
    items: z.array(z.strictObject({ item: z.string().min(1).max(120), priceMinor: Count })),
    avgPerPersonMinor: Count.nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    source: DataSourceId,
    checkedAt: IsoTime,
  }).nullable(),
  eventIds: z.array(z.string().min(1).max(64)),
  facts: z.array(PlaceFact),
  lastCheckedAt: IsoTime.nullable(),
  /** Decision 50: "Tell me if a table frees up" shows only on places that take Plansy bookings. */
  takesPlansyBookings: z.boolean(),
});
export type PlaceRecord = z.infer<typeof PlaceRecord>;

const money = (currency: string, minor: number) => `${currency} ${grouped(Math.floor(minor / 100))}`;
const distance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(Math.round(m / 100) / 10).toString()} km`);

export type PlaceView = {
  name: string;
  kindLine: string;
  checked: { text: string; stale: boolean };
  openLine: string | null;
  staleBanner: string | null;
  hero: { kind: "photo"; url: string; alt: string; count: string; credit: string } | { kind: "art"; tag: string };
  photos: Array<{ url: string; alt: string; credit: string }>;
  rating: { value: string; count: string; credit: string } | null;
  hours: { rows: Array<{ day: string; range: string; today: boolean }>; foot: string } | null;
  menu: { items: Array<{ item: string; price: string }>; avg: string | null; foot: string; note: string } | null;
  eventIds: string[];
  bareNote: string | null;
  actions: Array<"Add to plan" | "Book with Tilly" | "Directions">;
  tableAlert: boolean;
  facts: ReturnType<typeof livePlaceFacts>;
};

export function buildPlaceView(p: PlaceRecord, registry: readonly DataSource[], now: Date, ctx: { offline: boolean; events?: readonly EventRecord[] }): PlaceView {
  const checked = checkedPlace(p.lastCheckedAt, now);
  const stale = checked.stale;
  const photos = p.photos.filter((ph) => isLive(registry, ph.source)).map((ph) => ({ url: ph.url, alt: ph.alt, credit: photoCredit(ph.source) }));
  const rating = p.rating && isLive(registry, p.rating.source)
    ? { value: (Math.floor(p.rating.value * 10) / 10).toFixed(1), count: `${roundDownCount(p.rating.count)} ratings`, credit: creditLine(p.rating.source, p.rating.checkedAt) }
    : null;
  const todayWd = parts(now).wd;
  const mayHaveChanged = stale ? " · may have changed" : "";
  const hours = p.hours && isLive(registry, p.hours.source)
    ? { rows: p.hours.days.map((d) => ({ day: d.day, range: d.range, today: d.day === todayWd })), foot: `${creditLine(p.hours.source, p.hours.checkedAt)}${mayHaveChanged}` }
    : null;
  const menu = p.menu && isLive(registry, p.menu.source) && p.menu.items.length
    ? {
        items: p.menu.items.map((i) => ({ item: i.item, price: money(p.menu!.currency, i.priceMinor) })),
        avg: p.menu.avgPerPersonMinor !== null ? `About ${money(p.menu.currency, p.menu.avgPerPersonMinor)} a person` : null,
        foot: `${creditLine(p.menu.source, p.menu.checkedAt)}${mayHaveChanged}`,
        note: "Prices can change",
      }
    : null;
  // With the events at hand, only those still listed and from live sources count; without, by source state.
  const eventIds = ctx.events
    ? p.eventIds.filter((id) => ctx.events!.some((e) => e.id === id && buildEventView(e, registry, now) !== null))
    : isLive(registry, "ticket_seller") || isLive(registry, "venue_site") ? p.eventIds : [];
  const bare = !photos.length && !rating && !menu && !eventIds.length;
  const days = p.lastCheckedAt ? Math.floor((now.getTime() - Date.parse(p.lastCheckedAt)) / DAY) : null;
  const staleBanner = !stale
    ? null
    : days === null
      ? "We haven't checked this place yet. Hours and prices may be wrong."
      : `We haven't checked this place for ${days >= 14 ? `${Math.floor(days / 7)} weeks` : "over a week"}. Hours and prices may have changed.`;
  return {
    name: p.name,
    kindLine: [p.kind, p.area, p.distanceM !== null ? distance(p.distanceM) : null].filter(Boolean).join(" · "),
    checked,
    // The open status comes from the hours: with their source paused, no open claim.
    openLine: openStatusLine(p.hours && !hours ? null : p.openStatus, { stale, offline: ctx.offline }),
    staleBanner,
    hero: photos.length ? { kind: "photo", url: photos[0]!.url, alt: photos[0]!.alt, count: `1 of ${photos.length}`, credit: photos[0]!.credit } : { kind: "art", tag: NO_PHOTO_TAG },
    photos,
    rating,
    hours,
    menu,
    eventIds,
    bareNote: bare ? "We know little about this place yet. Going? Leave a Take and help others." : null,
    actions: bare ? ["Add to plan", "Directions"] : ["Add to plan", "Book with Tilly"],
    tableAlert: p.takesPlansyBookings,
    facts: livePlaceFacts(p.facts, registry),
  };
}

// ---------------------------------------------------------------------------------------------------
// Low data (U1 `low-data`): one switch on the phone (settings/lowData); this is what it does.

export const LOW_DATA_BANNER = "Low data is on. Photos load when you tap them.";
/** A photo loads when low data is off, or when the person tapped it. Drawn art always shows. */
export function showPhoto(lowData: boolean, tapped: boolean): boolean {
  return !lowData || tapped;
}
