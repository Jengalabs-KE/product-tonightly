// Trending and good-for rules (docs/product/21-trending-and-good-for.md, plan section 4c, build-plan row pbp54).
// Plain words and plain functions, no screen code. This file is the same, byte for byte, in packages/ui-native
// and packages/ui-web. Change both. The kit draws what it is given: counts and sentences come from stored rows
// (the app passes them in). Nothing here counts, rounds up or makes up a number.
import { MAX_CARD_REASONS, shownReasons, type ExploreReason } from "../explore/model";
import { cardTag, type ExploreCardBuzz, type ExploreCardWarning } from "./exploreCard";

/* ---------------- the three Trending windows (doc 21, part 1) ---------------- */

export type TrendWindow = "now" | "tonight" | "weekend";

/** The window switch, in order. `words` is how a sentence says it: "Trending this weekend". */
export const TREND_WINDOWS: ReadonlyArray<{ value: TrendWindow; label: string; words: string }> = [
  { value: "now", label: "Now", words: "now" },
  { value: "tonight", label: "Tonight", words: "tonight" },
  { value: "weekend", label: "Weekend", words: "this weekend" },
];

/** How a sentence says a window, or null for anything that is not one of the three (fail closed). */
export function trendWindowWords(window: unknown): string | null {
  return TREND_WINDOWS.find((w) => w.value === window)?.words ?? null;
}

/** The sentence of reason code `trend.on_list`: "Trending now", "Trending tonight", "Trending this weekend". */
export function trendOnListText(window: unknown): string | null {
  const words = trendWindowWords(window);
  return words === null ? null : `Trending ${words}`;
}

/** The footer of the "Why it's trending" sheet (plan section 4c). */
export const TREND_WHY_FOOTER = "Counted from real saves, plans, bookings and public posts in the last 7 days. Venues cannot pay for this.";

/** The footer of the "Why good for…" sheet (doc 21, part 4). */
export const GOOD_FOR_WHY_FOOTER = "Counted from Takes, plans and public facts. Venues cannot pay for this.";

/* ---------------- the ten good-for tags (decision 20, doc 21 part 5) ---------------- */

export type GoodForTagKey =
  | "date_night" | "big_groups" | "birthdays" | "work_drinks" | "families"
  | "cheap_eats" | "live_music" | "late_night" | "quiet_talk" | "outdoor";

/** The ten tags, in the order the picker shows them. */
export const GOOD_FOR_TAGS: ReadonlyArray<{ key: GoodForTagKey; label: string }> = [
  { key: "date_night", label: "Date night" },
  { key: "big_groups", label: "Big groups" },
  { key: "birthdays", label: "Birthdays" },
  { key: "work_drinks", label: "Work drinks" },
  { key: "families", label: "Families" },
  { key: "cheap_eats", label: "Cheap eats" },
  { key: "live_music", label: "Live music" },
  { key: "late_night", label: "Late night" },
  { key: "quiet_talk", label: "Quiet talk" },
  { key: "outdoor", label: "Outdoor" },
];

/** The most tags a person can pick at once. */
export const GOOD_FOR_MAX = 2;

const isTagKey = (k: unknown): k is GoodForTagKey => GOOD_FOR_TAGS.some((t) => t.key === k);

/** The label of a tag, or null for a key that is not one of the ten. */
export function goodForLabel(key: unknown): string | null {
  return GOOD_FOR_TAGS.find((t) => t.key === key)?.label ?? null;
}

/** A picked list made safe: only the ten keys, each once, in the order given, at most GOOD_FOR_MAX. */
export function cleanPicks(value: unknown): GoodForTagKey[] {
  if (!Array.isArray(value)) return [];
  const out: GoodForTagKey[] = [];
  for (const k of value) {
    if (isTagKey(k) && !out.includes(k)) out.push(k);
    if (out.length === GOOD_FOR_MAX) break;
  }
  return out;
}

/**
 * What a tap on a tag does: a chosen tag comes off; a free tag goes on at the end if there is room; with
 * GOOD_FOR_MAX already chosen, a free tag changes nothing (the same list comes back). Unknown keys change nothing.
 */
export function togglePick(value: readonly GoodForTagKey[], key: GoodForTagKey): GoodForTagKey[] {
  const now = cleanPicks(value);
  if (!isTagKey(key)) return now;
  if (now.includes(key)) return now.filter((k) => k !== key);
  return now.length >= GOOD_FOR_MAX ? now : [...now, key];
}

/** A whole number from 0 up, or null. A count that is not a stored whole number is never printed. */
export function wholeCount(n: unknown): number | null {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

/** "12", "1,240": digits with commas, no rounding up. */
export function countDigits(n: number): string {
  return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** "1 match", "12 matches"; null when there is no whole count. */
export function matchText(n: unknown): string | null {
  const c = wholeCount(n);
  return c === null ? null : `${countDigits(c)} ${c === 1 ? "match" : "matches"}`;
}

/* ---------------- the one-tag rule (plan section 4c) ---------------- */

export type OnePillSource = "warning" | "selling-fast" | "good-for" | "trend" | "buzz";

/** The ONE pill a card or row draws. `spoken` is what a screen reader says for it. */
export type OnePill = { source: OnePillSource; text: string; spoken: string };

export type OnePillInput = {
  /** A warning flag of the card (Sold out, Cancelled, Not re-checked yet, Hours may be out of date). */
  warning?: ExploreCardWarning;
  unconfirmed?: boolean;
  /** The buzz label in the shape ranking.buzzText() gives. "Selling fast" is read from its words. */
  buzz?: ExploreCardBuzz | null;
  /** The good-for chip that matches the request's filter. Pass it only when the filter names it. */
  goodFor?: { text: string; spoken?: string } | null;
  /** The window of the list the item is on, if any. */
  trend?: TrendWindow | null;
};

const SELLING_FAST = "selling fast";

/**
 * The ONE pill to draw, or null. First that applies wins, and only one is ever returned:
 * a warning (or Unconfirmed) · Selling fast · the good-for chip that matches the filter · the trend pill · the buzz pill.
 * A card with a warning shows no other pill, even a warning this build has no words for.
 * `skipTrend` is for the Trending tab, where the list already says it.
 */
export function onePill(input: OnePillInput, opts: { skipTrend?: boolean } = {}): OnePill | null {
  const { warning, unconfirmed, buzz, goodFor, trend } = input;
  if (warning || unconfirmed) {
    const w = cardTag({ warning, unconfirmed });
    return w ? { source: "warning", text: w.text, spoken: w.spoken } : null;
  }
  const buzzText = buzz && typeof buzz.pill === "string" ? buzz.pill.trim() : "";
  const buzzSpoken = buzzText && typeof buzz?.spoken === "string" && buzz.spoken.trim() ? buzz.spoken.trim() : buzzText;
  if (buzzText.toLowerCase() === SELLING_FAST) return { source: "selling-fast", text: buzzText, spoken: buzzSpoken };
  const chip = goodFor && typeof goodFor.text === "string" ? goodFor.text.trim() : "";
  if (chip) {
    const said = typeof goodFor?.spoken === "string" && goodFor.spoken.trim() ? goodFor.spoken.trim() : `Good for ${chip.toLowerCase()}`;
    return { source: "good-for", text: chip, spoken: said };
  }
  const onList = opts.skipTrend ? null : trendOnListText(trend);
  if (onList) return { source: "trend", text: onList, spoken: onList };
  if (buzzText) return { source: "buzz", text: buzzText, spoken: buzzSpoken };
  return null;
}

/** What a screen reader says: the parts as short sentences, in reading order. A "·" becomes a comma. */
export function spokenLine(parts: ReadonlyArray<string | null | undefined | false>): string {
  return parts
    .map((p) => (typeof p === "string" ? p.replace(/\s*·\s*/g, ", ").trim() : ""))
    .filter(Boolean)
    .map((t) => (/[.!?]$/.test(t) ? t : `${t}.`))
    .join(" ");
}

/* ---------------- the why-line and the sheets' reasons ---------------- */

/** The reason codes anyone may see on a card, a row or a sheet (doc 21, part 4: "Personal?" is No). */
export const TREND_PUBLIC_CODES: ReadonlySet<string> = new Set([
  "trend.on_list", "trend.booked_out", "trend.sold_out_last", "trend.booked", "trend.going", "trend.saved", "trend.social", "trend.press", "trend.rising",
  "goodfor.tag",
]);

/**
 * Reasons that belong on an item's own page only (doc 21, part 4): "May suit {tag}" and "The venue says: {fact}".
 * They are never a card reason, a row reason or a line of these sheets, whoever is looking.
 */
export const PAGE_ONLY_CODES: ReadonlySet<string> = new Set(["goodfor.may_suit", "goodfor.venue_says"]);

const codeOf = (r: ExploreReason) => (typeof r.code === "string" ? r.code.trim().toLowerCase() : "");

export type ReasonAudience = { shared?: boolean; personalised?: boolean; locationOn?: boolean };

/**
 * May this reason be drawn for this audience? The trend codes and "Good for {tag}" are public. Page-only codes are
 * never drawn here. Every other code follows shownReasons() (explore/model.ts), which fails closed: friends, taste,
 * distance and any unknown code need a screen that is not shared and personalisation on. A reason flagged personal
 * or sensitive never gets the public pass.
 */
function reasonAllowed(r: ExploreReason, audience: ReasonAudience): boolean {
  if (!r || typeof r.text !== "string" || r.text.trim() === "" || r.sensitive) return false;
  if (PAGE_ONLY_CODES.has(codeOf(r))) return false;
  if (!r.personal && typeof r.code === "string" && TREND_PUBLIC_CODES.has(r.code)) return true;
  return shownReasons([r], audience).length === 1;
}

const wordsOf = (s: string) => s.trim().toLowerCase().replace(/^(good for|may suit)\s+/, "").replace(/[.!?]+$/, "").trim();

/** Is this reason the pill said again? A pill is never repeated in the why-line. */
function saysThePill(r: ExploreReason, pill: OnePill | null | undefined): boolean {
  if (!pill) return false;
  if ((pill.source === "buzz" || pill.source === "selling-fast") && r.code === "buzz.label") return true;
  if (pill.source === "trend" && r.code === "trend.on_list") return true;
  if (pill.source === "good-for" && r.code === "goodfor.tag" && wordsOf(r.text) === wordsOf(pill.text)) return true;
  return r.text.trim().toLowerCase() === pill.text.trim().toLowerCase();
}

/**
 * Does this warning switch off the trend, good-for and buzz reasons? Sold out, Cancelled and Not re-checked yet do
 * (doc 21, part 4: "Warnings win"; the same three as buzzAllowedWith() in ranking). "Hours may be out of date" is a
 * pill but does not. A warning this build has no words for counts as one that does: it fails closed.
 */
export function warnsOffReasons(warning: unknown): boolean {
  return !!warning && warning !== "hours-stale";
}

const isTrendFamily = (r: ExploreReason) => {
  const code = codeOf(r);
  return code.startsWith("trend.") || code.startsWith("goodfor.") || code === "buzz.label";
};

/**
 * The group of each reason code (doc 20, part 4, "Rules": one reason per group on a card; doc 21, part 4 adds the
 * Trend group, and `goodfor.tag` is the first code of the Fit group). A code that is not here is its own group.
 */
const GROUP_PREFIX: ReadonlyArray<readonly [string, string]> = [
  ["trend.", "trend"], ["time.", "time"], ["friends.", "friends"], ["taste.", "taste"], ["price.", "price"],
  ["weather.", "weather"], ["fresh.", "fresh"], ["new.", "new"], ["buzz.", "buzz"], ["goodfor.", "fit"],
];
const GROUP_CODE: Readonly<Record<string, string>> = {
  "distance.minutes": "distance", "distance.area": "area", "group.fits": "fit", "kids.ok": "fit",
};

/** The group a reason belongs to. An unknown code is its own group (the code itself, or the text when there is no code). */
export function reasonGroup(r: ExploreReason): string {
  const code = codeOf(r);
  if (!code) return `text:${typeof r.text === "string" ? r.text : ""}`;
  if (GROUP_CODE[code]) return GROUP_CODE[code]!;
  const hit = GROUP_PREFIX.find(([p]) => code.startsWith(p));
  return hit ? hit[1] : `code:${code}`;
}

/**
 * The why-line: at most MAX_CARD_REASONS reasons, one per group (doc 20, part 4), in the order given. Drops a
 * reason the audience may not see, the reason the pill already says, and, on a warned card, every trend, good-for
 * and buzz reason. A second reason from a group shows only when no other group has one.
 * `trendTab` is for a row of the Trending tab, where the list already says "Trending {window}": `trend.on_list` is not used.
 */
export function lineReasons(
  reasons: readonly ExploreReason[] | undefined,
  opts: ReasonAudience & { warned?: boolean; pill?: OnePill | null; trendTab?: boolean } = {},
): ExploreReason[] {
  const { warned, pill, trendTab, ...audience } = opts;
  const allowed = (reasons ?? [])
    .filter((r) => reasonAllowed(r, audience) && !(warned && isTrendFamily(r)) && !(trendTab && codeOf(r) === "trend.on_list") && !saysThePill(r, pill));
  const seen = new Set<string>();
  const firsts = allowed.filter((r) => {
    const g = reasonGroup(r);
    if (seen.has(g)) return false;
    seen.add(g);
    return true;
  }).slice(0, MAX_CARD_REASONS);
  if (firsts.length >= MAX_CARD_REASONS) return firsts;
  // No other group has one: a second reason of the same group may fill the line, in the order given.
  const extra = allowed.filter((r) => !firsts.includes(r));
  return allowed.filter((r) => firsts.includes(r) || extra.slice(0, MAX_CARD_REASONS - firsts.length).includes(r));
}

/**
 * Every reason a sheet lists, in the order given (the app sorts: doc 21, part 4, the trending order). The same
 * audience rule as the why-line, with no limit of two. Extra fields on a reason (source, link, time) come back too.
 */
export function sheetReasons<T extends ExploreReason>(reasons: readonly T[] | undefined, audience: ReasonAudience = {}): T[] {
  return (reasons ?? []).filter((r) => reasonAllowed(r, audience));
}
