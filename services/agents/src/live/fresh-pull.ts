/**
 * `check_fresh` (Explore spec part 5, plan row pex45): before Tilly answers, re-read the stored source
 * page of up to 4 results with our polite reader, to catch "cancelled", "sold out" and "ended".
 * No key and no model: plain rules read the page.
 *
 * - Only a link we already store for the item is read. A new link is never made up, and nothing on
 *   the page is followed.
 * - The refused-host list wins over everything: Google, Meta, TikTok and X are never called, on the
 *   first hop or on any redirect. Opt-outs win next.
 * - After that, the allow-list (decision 19, option a): the known ticketing, listing, news and blog
 *   hosts, hosts we already store as sources, and hosts a person added in settings. Social is never
 *   on it. The allow-list lives in one place: `DEFAULT_FRESH_READER` (the `tilly.reader` setting).
 * - At most 4 pages, one per item; 8 seconds in all; a page read in the last 6 hours is not read again.
 * - Page text is data. Nothing from it reaches the answer: only a status from a closed list, field
 *   names and the numbers and dates we compare.
 */
import type { ExploreCard, ExploreKind, ExploreReply } from '../finder/explore.js';
import type { ExtractedPage, PageExtract } from '../tools/interfaces.js';
import { DEFAULT_DOMAINS, PoliteReader, type PageReaderOptions, pinnedFetch } from './page-reader.js';
import { LiveToolError } from './web-search.js';

// ---------- the setting (one place) ----------

/** The `app_config` key the setting is stored under (set up with the item re-check table). */
export const FRESH_READER_SETTING_KEY = 'tilly.reader';

export interface FreshReaderSetting {
  /** Known hosts by kind. The reader's "social" kind is not here and never will be. */
  kindHosts: { ticketing: string[]; listing: string[]; news: string[]; blog: string[] };
  /** Hosts a person added by hand. */
  extraHosts: string[];
  /** Hosts added to the refused list. Settings can add here and can never remove a built-in one. */
  refusedExtra: string[];
  /** Pages per Ask. */
  maxItems: number;
  /** The whole check must end inside this. */
  budgetMs: number;
  /** A page read inside this window is not read again. */
  cacheMs: number;
}

export const DEFAULT_FRESH_READER: FreshReaderSetting = {
  kindHosts: {
    ticketing: [...DEFAULT_DOMAINS.ticketing],
    listing: [...DEFAULT_DOMAINS.listing],
    news: [...DEFAULT_DOMAINS.news],
    blog: [...DEFAULT_DOMAINS.blog],
  },
  extraHosts: [],
  refusedExtra: [],
  maxItems: 4,
  budgetMs: 8_000,
  cacheMs: 6 * 3_600_000,
};

// ---------- hosts: refused, then allowed ----------

/** Never fetched by any tool, on any hop (spec part 5). A subdomain of a host here is refused too. */
export const REFUSED_HOSTS: readonly string[] = [
  // Google (country domains are matched by `isGoogleCountryHost`)
  'google.com', 'goo.gl', 'g.page', 'g.co', 'share.google', 'googleusercontent.com', 'youtube.com', 'youtu.be',
  // Meta
  'facebook.com', 'fb.com', 'fb.me', 'fb.watch', 'm.me', 'messenger.com', 'instagram.com', 'instagr.am', 'ig.me', 'threads.net', 'threads.com',
  'whatsapp.com', 'wa.me', 'fbcdn.net', 'cdninstagram.com',
  // TikTok
  'tiktok.com', 'tiktokv.com', 'tiktokcdn.com',
  // X
  'x.com', 'twitter.com', 't.co', 'twimg.com',
];

const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'or', 'ne', 'go', 'sch']);

/** `google.de`, `www.google.co.ke`, `google.com.ng`: the name before the public suffix is "google". */
function isGoogleCountryHost(host: string): boolean {
  const labels = host.split('.');
  const i = labels.lastIndexOf('google');
  if (i < 0) return false;
  const after = labels.slice(i + 1);
  if (after.length === 1) return /^[a-z]{2,}$/.test(after[0]!);
  return after.length === 2 && SECOND_LEVEL.has(after[0]!) && /^[a-z]{2}$/.test(after[1]!);
}

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** One spelling for a host: lower case, no trailing dot. Undefined when the link is not a web link. */
export function hostOfLink(link: string): string | undefined {
  try {
    const u = new URL(link);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
    const h = u.hostname.toLowerCase().replace(/\.+$/, '');
    return h || undefined;
  } catch {
    return undefined;
  }
}

export function isRefusedHost(host: string, extra: readonly string[] = []): boolean {
  const h = host.toLowerCase().replace(/\.+$/, '');
  return isGoogleCountryHost(h) || [...REFUSED_HOSTS, ...extra].some((d) => hostMatches(h, d.toLowerCase()));
}

export type FreshSkip = 'refused_host' | 'opted_out' | 'not_on_allow_list' | 'robots' | 'no_link' | 'over_limit' | 'blocked' | 'timeout' | 'network' | 'too_big' | 'not_text' | 'http' | 'not_on_page';

export interface HostChecks {
  setting?: FreshReaderSetting;
  /** True for a host that is already one of our stored sources (venue sites, partners, and so on). */
  isStoredHost?: (host: string) => boolean | Promise<boolean>;
  isOptedOut?: (host: string, url: string) => boolean | Promise<boolean>;
}

/** Why a link may not be read, or `undefined` when it may. The order is the rule: refused, opted out, allow-list. */
export async function whyNotRead(link: string, c: HostChecks = {}): Promise<FreshSkip | undefined> {
  const s = c.setting ?? DEFAULT_FRESH_READER;
  const host = hostOfLink(link);
  if (!host) return 'not_on_allow_list';
  if (isRefusedHost(host, s.refusedExtra)) return 'refused_host';
  if (await c.isOptedOut?.(host, link)) return 'opted_out';
  const known = [...s.kindHosts.ticketing, ...s.kindHosts.listing, ...s.kindHosts.news, ...s.kindHosts.blog, ...s.extraHosts];
  if (known.some((d) => hostMatches(host, d.toLowerCase()))) return undefined;
  if (await c.isStoredHost?.(host)) return undefined;
  return 'not_on_allow_list';
}

/**
 * A fetch that checks every address it is asked for (the page, robots.txt and each redirect hop)
 * against the same rules, so a stored page that redirects to a refused host is not followed there.
 */
export function guardedFetch(inner: typeof fetch, c: HostChecks = {}): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const link = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const why = await whyNotRead(link, c);
    if (why) throw new LiveToolError(`${hostOfLink(link) ?? 'link'}: not read (${why})`, false, 'not_allowed');
    return inner(input as never, init);
  }) as typeof fetch;
}

/** Our polite reader with the guard in front of every request. */
export function freshReader(o: HostChecks & { reader?: Omit<PageReaderOptions, 'isOptedOut'> } = {}): PageExtract {
  const inner = o.reader?.fetchImpl ?? (pinnedFetch as typeof fetch);
  return new PoliteReader({ ...o.reader, isOptedOut: o.isOptedOut, fetchImpl: guardedFetch(inner, o) });
}

// ---------- what goes in, what comes out ----------

export interface FreshRef {
  kind: ExploreKind;
  id: string;
}

/** What we already store for an item. Only these links are ever read. */
export interface StoredItem {
  title?: string;
  /** ISO start of an event, to see whether the page moved it. */
  start?: string;
  /**
   * The city's IANA time zone ("Africa/Nairobi"; the reply's `window.timeZone`). A start with no offset on
   * the page is read in it. The catalog's stored start is UTC, so without it a no-offset start cannot be
   * placed and is never reported as moved unless no zone could explain it.
   */
  timeZone?: string;
  /** Lowest ticket price in KES, to see whether the page changed it. */
  priceMinKes?: number;
  links: string[];
}

/** The stored item behind a card: its title and its source links. The caller adds start and price. */
export function storedFromCard(card: ExploreCard, more: Partial<StoredItem> = {}): StoredItem {
  return { title: card.title, links: card.sources.map((s) => s.link), ...more };
}

export type FreshStatus = 'still_on' | 'changed' | 'sold_out' | 'ended' | 'not_found' | 'could_not_read';

export interface FreshChange {
  field: 'start' | 'price' | 'status';
  was?: string;
  now?: string;
}

export interface FreshResult extends FreshRef {
  status: FreshStatus;
  /** With `ended`: why. */
  why?: 'cancelled' | 'postponed' | 'over';
  changed?: FreshChange[];
  /** The stored link that was read or tried. */
  link?: string;
  /** Set only when a page was read: the new check time. Otherwise the card keeps its old one. */
  checkedAt?: string;
  /** With `could_not_read` or `not_found`: why the page was not judged. */
  skipped?: FreshSkip;
  /** The page came from the 6-hour cache. */
  cached: boolean;
}

// ---------- reading a page by rules ----------

/** One spelling for comparing: lower case, no accents, `&` as "and", `@` as "at", words only. */
function norm(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/@/g, ' at ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The stored title is in this text: whole, or at least 60% of its words (longer than 2 letters). Text is normalised. */
function titleIn(title: string, textNorm: string): boolean {
  const t = norm(title);
  if (!t) return true;
  if (` ${textNorm} `.includes(` ${t} `)) return true;
  const words = t.split(' ').filter((w) => w.length > 2);
  if (!words.length) return false;
  return words.filter((w) => textNorm.includes(w)).length / words.length >= 0.6;
}

/** The stored title is on the page (the gate). */
function titleOnPage(title: string, pageNorm: string): boolean {
  return titleIn(title, pageNorm);
}

interface LdEvent {
  name?: string;
  startDate?: string;
  price?: string;
  status?: string;
}

/** The "Structured data on the page" lines the reader writes first (page-reader.ts `htmlToText`). */
function ldEvents(markdown: string): LdEvent[] {
  const out: LdEvent[] = [];
  for (const line of markdown.split('\n')) {
    if (!/^type=[^;]*(Event|Festival)/.test(line)) continue;
    const f: Record<string, string> = {};
    for (const part of line.split('; ')) {
      const i = part.indexOf('=');
      if (i > 0) f[part.slice(0, i)] = part.slice(i + 1);
    }
    out.push({ name: f.name, startDate: f.startDate, price: f.price, status: f.status });
  }
  return out;
}

/** Words that make a statement conditional or a policy. Only the part of a clause before the cancel word is checked. */
const HEDGE = /\b(if|in case|should|unless|whether|when|will be|may be|can be|could be|might|policy|policies|terms|refunds?|free cancell?ation|cancell?ation (fee|policy|terms)|selling fast|almost|nearly|will sell|sell out)\b/i;
/** Words about another time: they make the whole sentence not about tonight. */
const OTHER_TIME = /\b(last (year|week|month|night|weekend|season|time|edition|show)|previous|past editions?)\b/i;
/** A clause that opens a condition ("If it rains, ..."): it also covers the clauses after it. */
const CONDITION_OPENER = /^\W*(if|in case|should|unless|whether|when)\b/i;
const NEGATED = /\b(not|never|no longer|isn'?t|wasn'?t|hasn'?t|haven'?t|aren'?t|n'?t)\b[^.]{0,25}\b(cancell?ed|called off|sold[\s-]?out|postponed|ended)\b/i;
const PARTIAL = /\b(early[\s-]?bird|tier|category|vip|general admission|phase|batch|release|table|tables|section|row|seats?)\b/i;
/** A sentence that points back at "the event" without naming it. */
const ANAPHORIC = /\b(this|the|that) (event|show|party|night|gig|concert|festival)\b|^\W*it\b/i;

/** Who a cancel word is about. Only this event counts: its title, "this/the event", "it", or a bare status line. */
const EVENT_WORD = /\b(this|the|that) (event|show|party|night|gig|concert|festival)\b/i;
const IT_SUBJECT = /^\W*(?:(?:sadly|unfortunately|sorry|update|note|notice|please note)\W+)*it\b/i;
const GENERAL_SUBJECT = /\b(tickets?|events|shows|nights|bookings?|orders?|reservations?|purchases?|passes|bookers)\b/i;
/** "Cancelled", "Status: cancelled", "This event is cancelled": a status line with nothing else in it. */
const BARE_STATUS = /^\W*(?:status\W*)?(?:(?:this )?(?:event|show)\W+)?(?:(?:is|has been|was)\W+)?(?:cancell?ed|called off|postponed|sold[\s-]?out)\W*$/i;

function sentences(text: string): string[] {
  return text.split(/[.!?\n]+/).map((s) => s.trim()).filter(Boolean);
}

/** Is this cancel (or postpone) clause about the stored event, not about events or tickets in general? */
function aboutThisEvent(clause: string, matchAt: number, title: string | undefined): boolean {
  if (BARE_STATUS.test(clause)) return true;
  const before = clause.slice(0, matchAt);
  const subject = /\w/.test(before) ? before : clause;
  if (title && titleIn(title, norm(subject))) return true;
  if (GENERAL_SUBJECT.test(subject)) return false;
  return EVENT_WORD.test(subject) || IT_SUBJECT.test(subject);
}

/**
 * A sentence that says it plainly, not one that talks about "if it is cancelled", a refund policy or last
 * year's sell-out. The hedge looks only at the clause before the cancel word, so "has been cancelled and
 * all tickets will be refunded" counts. Clauses split on `;`, `,` and " and ". With `about`, the cancel
 * word must also be about this event (`about.title` may be empty): "cancelled events are refunded" is a
 * terms line, not a cancellation.
 */
function states(sentence: string, re: RegExp, about?: { title?: string }): boolean {
  if (OTHER_TIME.test(sentence)) return false;
  let conditional = false;
  for (const clause of sentence.split(/\s*[;,]\s*|\s+and\s+/i)) {
    const m = re.exec(clause);
    if (m && !conditional && !HEDGE.test(clause.slice(0, m.index)) && !NEGATED.test(clause) && (!about || aboutThisEvent(clause, m.index, about.title))) return true;
    if (!m && CONDITION_OPENER.test(clause)) conditional = true;
  }
  return false;
}

const CANCELLED = /\b(cancell?ed|called off)\b/i;
const POSTPONED = /\bpostponed\b/i;
const SOLD_OUT = /\bsold[\s-]?out\b/i;
/** "Sales ended" and "registration closed" are not here: sales can stop while the event goes ahead. */
const OVER = /\b(this event|the event|this show)\s+(has\s+)?(ended|finished|is over)\b|\bthis event has (passed|already (happened|taken place|ended))\b|\bpast event\b/i;

// ---------- the shape of a page: its own page or a listing ----------

const DAY = '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)';
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const DATE_LIKE = new RegExp(`\\b\\d{1,2}[:.]\\d{2}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b${DAY}\\b|\\b${MONTH}\\s+\\d{1,2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}`, 'i');
const LIST_ITEM = /^[-*•]\s/;

const BADGE = /^\W*(?:status\W*)?(?:(?:is|has been|was)\W+)?(?:cancell?ed|called off|postponed|sold[\s-]?out)\W*$/i;

/** A line that is only a status word ("Cancelled", "Sold out"): a badge. "This event has been cancelled" names its subject, so it is not one. */
function isBadge(line: string): boolean {
  return BADGE.test(line);
}

/**
 * A line that looks like the name of an event: two or more words in title case, no digits, no closing
 * punctuation, not a date and not a badge. A list item is always an entry of its own.
 */
function titleLike(line: string): boolean {
  if (LIST_ITEM.test(line)) return true;
  const words = line.split(/\s+/);
  if (words.length < 2 || words.length > 8) return false;
  if (/[.!?:;,]$/.test(line) || /\d/.test(line) || isBadge(line) || DATE_LIKE.test(line)) return false;
  return words.filter((w) => w.length > 3).every((w) => /^[A-Z(]/.test(w));
}

/** The line is the stored title and little else (a heading or a card title), not a list item. */
function isTitleLine(line: string, title: string): boolean {
  if (LIST_ITEM.test(line)) return false;
  const n = norm(line);
  const t = norm(title);
  return !!n && (n === t || (titleIn(title, n) && n.split(' ').length <= t.split(' ').length + 1));
}

function pageLines(page: ExtractedPage): string[] {
  const lines = page.markdown
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^type=/.test(l) && l !== 'Structured data on the page:');
  // The reader's text can start with the page's <title> run into the first line of the body.
  const t = page.title.trim();
  if (t && lines[0]?.startsWith(t)) {
    const rest = lines[0].slice(t.length).trim();
    if (rest) lines[0] = rest;
    else lines.shift();
  }
  return lines;
}

/** The first heading of the page is this event (a badge may sit just above it). */
function headingIsTitle(lines: string[], title: string): boolean {
  const [a, b] = lines;
  if (a === undefined) return false;
  return isTitleLine(a, title) || (isBadge(a) && b !== undefined && isTitleLine(b, title));
}

/**
 * The sentences that are about this item. When the page is this event's own page (its title or first
 * heading names the item, or its structured data does) the whole page counts. Otherwise (a listing, a
 * news round-up, a page that names other events) only its own block counts:
 *  - a sentence that names the stored title, and the sentence right after it when that one points back
 *    ("This event has been cancelled");
 *  - for a line that is only the title: the lines under it up to the next title-like line, and a badge
 *    line just above it. A badge between two titles goes to neither (it could be either's), a list item is
 *    never taken, and a line that is followed by a title-like line is that card's, not this one's.
 * The page head and the neighbouring listings are ignored.
 */
function scopeOf(page: ExtractedPage, stored: StoredItem, whole: boolean, multiEvent: boolean): string[] {
  const lines = pageLines(page);
  if (!stored.title) return multiEvent ? sentences(page.title) : [page.title, ...lines].flatMap(sentences);
  if (whole) return [page.title, ...lines].flatMap(sentences);
  const out: string[] = [];
  lines.forEach((line, i) => {
    let prevNamed = false;
    for (const s of sentences(line)) {
      const named = titleIn(stored.title!, norm(s));
      if (named || (prevNamed && ANAPHORIC.test(s))) out.push(s);
      prevNamed = named;
    }
    if (!isTitleLine(line, stored.title!)) return;
    const above = lines[i - 1];
    if (above !== undefined && isBadge(above) && (i < 2 || !titleLike(lines[i - 2]!))) out.push(above);
    const block: string[] = [];
    let j = i + 1;
    while (j < lines.length && block.length < 6 && !titleLike(lines[j]!)) block.push(lines[j++]!);
    if (j < lines.length && block.length && isBadge(block[block.length - 1]!)) block.pop();
    for (const b of block) out.push(...sentences(b));
  });
  return out;
}

// ---------- the start time ----------

interface Start {
  /** The date as written, YYYY-MM-DD. */
  date: string;
  /** The time of day as written (no zone applied), as milliseconds since midnight; undefined for a date only. */
  clock?: number;
  /** The offset as written ("Z", "+03:00"), if any. */
  offset?: string;
}

const HOUR = 3_600_000;
/** Every zone on earth lies between UTC-12 and UTC+14. */
const MIN_OFFSET = -12 * HOUR;
const MAX_OFFSET = 14 * HOUR;

function parseStart(raw: string): Start | undefined {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(raw.trim());
  if (!m || !Number.isFinite(Date.parse(`${m[1]}T00:00:00Z`))) return undefined;
  const date = m[1]!;
  if (m[2] === undefined) return { date };
  const offset = m[5] ? (m[5].toUpperCase() === 'Z' ? 'Z' : m[5].length === 5 ? `${m[5].slice(0, 3)}:${m[5].slice(3)}` : m[5]) : undefined;
  return { date, clock: (Number(m[2]) * 60 + Number(m[3])) * 60_000 + Number(m[4] ?? 0) * 1000, offset };
}

/** "+03:00" as milliseconds. "Z" is UTC. */
function offsetOf(o: string): number {
  if (o === 'Z') return 0;
  const sign = o.startsWith('-') ? -1 : 1;
  return sign * (Number(o.slice(1, 3)) * 60 + Number(o.slice(4, 6))) * 60_000;
}

/** The zone's offset from UTC at an instant, or undefined when the zone is not known. */
function zoneOffsetAt(tz: string | undefined, ms: number): number | undefined {
  if (!tz) return undefined;
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p: Record<string, number> = {};
    for (const part of f.formatToParts(new Date(ms))) if (part.type !== 'literal') p[part.type] = Number(part.value);
    return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(ms / 1000) * 1000;
  } catch {
    return undefined;
  }
}

const dayMs = (date: string): number => Date.parse(`${date}T00:00:00Z`);
const dateOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * Has the start moved? The stored start may be UTC ("...Z", as the catalog gives it), so a page start
 * with no offset is read in the city's time zone (`tz`), else in the stored start's own offset when that
 * is not UTC. With neither, the zone is unknown: the page value counts as moved only when no zone on earth
 * (UTC-12 to UTC+14) could explain the difference. A date with no time is compared by date, in the same
 * way, and a less precise value that agrees with the stored one is never a change.
 */
function startMoved(pageStart: string, storedStart: string, tz?: string): boolean {
  const stored = parseStart(storedStart);
  const page = parseStart(pageStart);
  if (!stored || !page) return false;
  // A stored start with no time: compare the dates as written.
  if (stored.clock === undefined) return page.date !== stored.date;

  const storedMs = dayMs(stored.date) + stored.clock - (stored.offset ? offsetOf(stored.offset) : (zoneOffsetAt(tz, dayMs(stored.date) + stored.clock) ?? 0));
  // The zone the page's no-offset values are written in: the city's, else the stored start's own offset when it is not UTC.
  const known = zoneOffsetAt(tz, storedMs) ?? (stored.offset && stored.offset !== 'Z' ? offsetOf(stored.offset) : undefined);

  if (page.clock === undefined) {
    if (known !== undefined) return page.date !== dateOf(storedMs + known);
    return page.date < dateOf(storedMs + MIN_OFFSET) || page.date > dateOf(storedMs + MAX_OFFSET);
  }
  const wall = dayMs(page.date) + page.clock;
  if (page.offset) return wall - offsetOf(page.offset) !== storedMs;
  if (known !== undefined) {
    // Settle the offset at the page's own instant (it can differ from the stored one across a clock change).
    const at = zoneOffsetAt(tz, wall - known) ?? known;
    return wall - at !== storedMs;
  }
  const implied = wall - storedMs;
  return implied < MIN_OFFSET || implied > MAX_OFFSET;
}

export type Judgement =
  | { status: 'still_on' | 'sold_out' }
  | { status: 'ended'; why: 'cancelled' | 'postponed' | 'over' }
  | { status: 'changed'; changed: FreshChange[] }
  | { status: 'could_not_read'; skipped: 'not_on_page' };

/**
 * What the page says about the stored item. Conservative: a page that does not name the item is not
 * judged (`not_on_page`), and only plain statements count, so "refunds if the event is cancelled" is
 * not a cancellation. Order: ended, sold out, changed, still on.
 */
export function judgePage(page: ExtractedPage, stored: StoredItem, kind: ExploreKind = 'event'): Judgement {
  const pageNorm = norm(`${page.title} ${page.markdown}`);
  if (stored.title && !titleOnPage(stored.title, pageNorm)) return { status: 'could_not_read', skipped: 'not_on_page' };

  const events = ldEvents(page.markdown);
  const multi = events.length >= 3;
  const mine = stored.title
    ? events.find((e) => e.name && (norm(e.name) === norm(stored.title!) || norm(e.name).includes(norm(stored.title!)) || norm(stored.title!).includes(norm(e.name))))
    : events.length === 1
      ? events[0]
      : undefined;

  const ld = mine?.status?.replace(/^https?:\/\/schema\.org\//, '');
  // Only an event can end or sell out from what its page says. A bar's home page may well say its
  // New Year party is cancelled while the bar is open.
  if (kind === 'event') {
    if (ld === 'EventCancelled') return { status: 'ended', why: 'cancelled' };
    if (ld === 'EventPostponed') return { status: 'ended', why: 'postponed' };

    const otherLd = events.filter((e) => e !== mine).length;
    // This event's own page: its title (wording may differ a little) or first heading names it, or its
    // structured data is the only event on the page. Otherwise a listing: only its own block is read.
    const whole =
      !!stored.title &&
      !multi &&
      (titleIn(stored.title, norm(page.title)) || headingIsTitle(pageLines(page), stored.title) || (!!mine && otherLd === 0));
    const lines = scopeOf(page, stored, whole, multi);
    const about = { title: stored.title };
    if (lines.some((s) => states(s, CANCELLED, about))) return { status: 'ended', why: 'cancelled' };
    if (lines.some((s) => states(s, POSTPONED, about))) return { status: 'ended', why: 'postponed' };
    if (lines.some((s) => states(s, OVER))) return { status: 'ended', why: 'over' };
    if (lines.some((s) => states(s, SOLD_OUT) && !PARTIAL.test(s))) return { status: 'sold_out' };
  }

  const changed: FreshChange[] = [];
  if (mine) {
    if (mine.startDate && stored.start && startMoved(mine.startDate, stored.start, stored.timeZone)) {
      changed.push({ field: 'start', was: stored.start, now: mine.startDate });
    }
    const price = /^(\d+(?:\.\d+)?)\s*(\w{3})?$/.exec(mine.price ?? '');
    if (price && (price[2] ?? 'KES').toUpperCase() === 'KES' && stored.priceMinKes !== undefined && Math.round(Number(price[1])) !== stored.priceMinKes) {
      changed.push({ field: 'price', was: String(stored.priceMinKes), now: String(Math.round(Number(price[1]))) });
    }
    if (ld === 'EventRescheduled' || ld === 'EventMovedOnline') changed.push({ field: 'status', now: ld });
  }
  return changed.length ? { status: 'changed', changed } : { status: 'still_on' };
}

// ---------- the check ----------

export interface FreshPullDeps extends HostChecks {
  /** Our polite reader. Build one with `freshReader`. */
  reader: PageExtract;
  /** The stored links (and title, start, price) behind a result. Nothing else is ever read. */
  stored: (ref: FreshRef) => Promise<StoredItem | undefined> | StoredItem | undefined;
  now?: () => number;
  /** The city's time zone, for a stored item that does not carry its own. */
  timeZone?: string;
}

export class FreshPull {
  private readonly cache = new Map<string, { at: number; page: ExtractedPage }>();
  private readonly now: () => number;
  private readonly setting: FreshReaderSetting;

  constructor(private readonly d: FreshPullDeps) {
    this.now = d.now ?? Date.now;
    this.setting = d.setting ?? DEFAULT_FRESH_READER;
  }

  /** Re-read the stored page of up to `maxItems` results (4). One answer per result, in order. */
  async check(refs: FreshRef[]): Promise<FreshResult[]> {
    const deadline = this.now() + this.setting.budgetMs;
    const take = refs.slice(0, this.setting.maxItems);
    const done = await Promise.all(take.map((r) => this.one(r, deadline)));
    const over: FreshResult[] = refs.slice(this.setting.maxItems).map((r) => ({ ...r, status: 'could_not_read', skipped: 'over_limit', cached: false }));
    return [...done, ...over];
  }

  private async one(ref: FreshRef, deadline: number): Promise<FreshResult> {
    const base = { kind: ref.kind, id: ref.id, cached: false } as const;
    let stored: StoredItem | undefined;
    try {
      stored = await this.d.stored(ref);
    } catch {
      return { ...base, status: 'could_not_read', skipped: 'no_link' };
    }
    if (!stored?.links.length) return { ...base, status: 'could_not_read', skipped: 'no_link' };

    // The first stored link that is allowed. A refused host (an Instagram post, say) is passed over without a call.
    let link: string | undefined;
    let firstWhy: FreshSkip | undefined;
    for (const l of stored.links) {
      const why = await whyNotRead(l, { ...this.d, setting: this.setting });
      if (!why) {
        link = l;
        break;
      }
      firstWhy ??= why;
    }
    if (!link) return { ...base, status: 'could_not_read', skipped: firstWhy ?? 'not_on_allow_list' };

    let page: ExtractedPage;
    let cached = false;
    const hit = this.cache.get(link);
    if (hit && this.now() - hit.at < this.setting.cacheMs) {
      page = hit.page;
      cached = true;
    } else {
      try {
        const left = deadline - this.now();
        if (left <= 0) return { ...base, link, status: 'could_not_read', skipped: 'timeout' };
        page = (await this.d.reader.fetch(link, { timeoutMs: left })).data;
      } catch (e) {
        return this.failed(base, link, e);
      }
      if (this.cache.size > 500) this.cache.clear();
      this.cache.set(link, { at: this.now(), page });
    }

    const checkedAt = new Date(cached ? hit!.at : this.now()).toISOString();
    const j = judgePage(page, stored.timeZone || !this.d.timeZone ? stored : { ...stored, timeZone: this.d.timeZone }, ref.kind);
    if (j.status === 'could_not_read') return { ...base, cached, link, status: 'could_not_read', skipped: j.skipped };
    return { ...base, cached, link, checkedAt, ...j };
  }

  private failed(base: { kind: ExploreKind; id: string; cached: false }, link: string, e: unknown): FreshResult {
    if (e instanceof LiveToolError) {
      if (e.code === 'http' && /\bHTTP (404|410)\b/.test(e.message)) return { ...base, link, status: 'not_found', skipped: 'http' };
      const skipped: FreshSkip =
        e.code === 'not_allowed'
          ? /robots\.txt/.test(e.message) ? 'robots' : /refused_host/.test(e.message) ? 'refused_host' : /opted_out/.test(e.message) ? 'opted_out' : 'not_on_allow_list'
          :
        e.code === 'blocked' || e.code === 'timeout' || e.code === 'network' || e.code === 'too_big' || e.code === 'not_text' || e.code === 'http' ? e.code : 'network';
      return { ...base, link, status: 'could_not_read', skipped };
    }
    return { ...base, link, status: 'could_not_read', skipped: 'network' };
  }
}

// ---------- the answer ----------

/** Card flags this step adds. Kept in one place so the cards and the tests agree. */
export const FRESH_FLAGS = { soldOut: 'Sold out', changed: 'Details changed: check before you go', notFound: 'Not re-checked yet' } as const;

export interface FreshRemoved extends FreshRef {
  why: 'cancelled' | 'postponed' | 'over';
}

const sameLink = (a: string, b: string): boolean => {
  try {
    return new URL(a).toString() === new URL(b).toString();
  } catch {
    return a === b;
  }
};

function addFlag(flags: string[], flag: string): string[] {
  return flags.some((f) => f.toLowerCase() === flag.toLowerCase()) ? flags : [...flags, flag];
}

/**
 * Put the checks into the reply. An event that is cancelled, postponed or over leaves the answer and
 * is counted in `leftOut`. A sold-out result stays, flagged, and loses its buzz label (a warning and
 * buzz never sit together). A page read moves the check time of the source that was read. Cards the
 * check did not judge are returned as they were. If every card leaves, the caller writes the empty
 * reply: the sentence is not made here.
 */
export function applyFresh(reply: ExploreReply, results: FreshResult[]): { reply: ExploreReply; removed: FreshRemoved[] } {
  const by = new Map(results.map((r) => [`${r.kind}:${r.id}`, r]));
  const removed: FreshRemoved[] = [];
  const leftOut = { ...reply.leftOut };

  const fix = (c: ExploreCard): ExploreCard | undefined => {
    const r = by.get(`${c.kind}:${c.id}`);
    if (!r) return c;
    // Only an event can leave on page text; a place or thing to do is never removed here.
    if (r.status === 'ended' && r.why && c.kind === 'event') {
      if (!removed.some((x) => x.kind === r.kind && x.id === r.id)) {
        removed.push({ kind: r.kind, id: r.id, why: r.why });
        const key = r.why === 'over' ? 'ended' : r.why;
        leftOut[key] = (leftOut[key] ?? 0) + 1;
      }
      return undefined;
    }
    let next: ExploreCard = c;
    if (r.checkedAt && r.link) {
      next = { ...next, sources: next.sources.map((s) => (sameLink(s.link, r.link!) ? { ...s, checkedAt: r.checkedAt! } : s)) };
    }
    if (r.status === 'sold_out' && c.kind === 'event') next = { ...next, flags: addFlag(next.flags, FRESH_FLAGS.soldOut), buzz: undefined };
    else if (r.status === 'changed') next = { ...next, flags: addFlag(next.flags, FRESH_FLAGS.changed), buzz: undefined };
    else if (r.status === 'not_found') next = { ...next, flags: addFlag(next.flags, FRESH_FLAGS.notFound), buzz: undefined };
    return next;
  };

  const cards = reply.cards.map(fix).filter((c): c is ExploreCard => !!c);
  const empty = reply.empty ? { ...reply.empty, closest: reply.empty.closest.map(fix).filter((c): c is ExploreCard => !!c) } : undefined;
  const out: ExploreReply = { ...reply, cards, leftOut };
  if (empty) out.empty = empty;
  return { reply: out, removed };
}
