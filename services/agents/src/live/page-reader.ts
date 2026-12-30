/**
 * Our own page reader for finder level 2 (plan/10 section 9, step 4): we read the best 2 to 4 pages
 * ourselves, for $0, instead of a paid reader. Same rules as the discovery fetcher
 * (services/discovery/src/discovery/fetch.py) and repo rule 1:
 *
 * - robots.txt is read and obeyed for every host; if it cannot be read, nothing is fetched there;
 * - logged out, no cookies, an honest user agent, one page per host at a time, a gap between them;
 * - a 401, 403, 407 or 429, a challenge or captcha page, or a redirect to a login page stops that
 *   host for a day, for discovery too: we never retry another way (the rest is kept in the shared rows, so it
 *   outlives a restart, and a site that refused discovery is not asked here either);
 * - a site that discovery refuses or holds (never-read-sites.ts) is asked nothing, robots.txt included;
 * - the same page is asked for at most once an hour, whoever asks (page-reads.ts); no copy of a page is kept,
 *   so a second reader is told when it was read (the finder keeps the facts it took, with that time);
 * - opted-out domains (takedowns, `sources.opted_out`) are never fetched;
 * - only http and https on public addresses: nothing on our own network (loopback, private ranges);
 * - at most 1.5 MB per page; only HTML and plain text.
 *
 * The page comes back as plain text with any schema.org JSON-LD (Event, Place, Restaurant ...)
 * written out as lines first, because code reads those fields better than a model does. The text is
 * untrusted: the finder cleans and fences it before the tool-less extraction step reads it.
 */
import { lookup as dnsLookup } from 'node:dns';
import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import type { Costed, ExtractedPage, PageExtract } from '../tools/interfaces.js';
import { NEVER_READ_SITES } from './never-read-sites.js';
import { MemoryPageReads, PageReads, pageKey, restHost, type PageReadRows } from './page-reads.js';
import { LiveToolError } from './web-search.js';

export const READER_AGENT = 'PlansyReader';
const DAY_MS = 86_400_000;

export interface PageReaderOptions {
  /** Honest user agent with a contact URL. Default "PlansyReader/0.1 (public pages only; honours robots.txt and opt-outs)". */
  userAgent?: string;
  /** Domains (and their subdomains) and URLs never fetched. Checked on every hop. */
  isOptedOut?: (host: string, url: string) => boolean | Promise<boolean>;
  /** Minimum gap between two requests to the same host. Default 5 s (the discovery fetcher's). */
  minIntervalMs?: number;
  /** Where page reads are counted. Default: in this reader only; the API gives the rows it shares with discovery. */
  reads?: PageReadRows;
  maxBytes?: number;
  maxChars?: number;
  /** Domain lists that set `sourceType`. */
  domains?: Partial<Record<ExtractedPage['sourceType'], string[]>>;
  fetchImpl?: typeof fetch;
  /** DNS check; replaced in tests. Returns the addresses a host resolves to. */
  resolve?: (host: string) => Promise<string[]>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

/** Known Kenyan and global domains, by kind. Anything else is "unknown" (lowest trust). */
export const DEFAULT_DOMAINS: Record<ExtractedPage['sourceType'], string[]> = {
  ticketing: ['ticketsasa.com', 'mookh.com', 'quicket.co.ke', 'hustlesasa.com', 'eventbrite.com', 'lu.ma', 'luma.com', 'tikiti.co.ke', 'madfun.com'],
  listing: ['tripadvisor.com', 'eatout.co.ke', 'nairobiburgerweek.com', 'meetup.com', 'kenyabuzz.com', 'whatsonnairobi.com'],
  news: ['nation.africa', 'standardmedia.co.ke', 'the-star.co.ke', 'capitalfm.co.ke', 'businessdailyafrica.com', 'kenyans.co.ke', 'tuko.co.ke'],
  blog: ['medium.com', 'wordpress.com', 'blogspot.com', 'substack.com'],
  social: ['instagram.com', 'facebook.com', 'tiktok.com', 'x.com', 'twitter.com', 'threads.net'],
  venue_site: [],
  unknown: [],
};

/** Never fetched: every site discovery refuses or holds (one list, made there), and all of google.com. */
const NEVER_FETCH = [...NEVER_READ_SITES, 'google.com'];

/** Is this address on a list entry? Same rules as `_matches` in services/discovery/src/discovery/sites.py. */
function onEntry(u: URL, entry: string): boolean {
  const slash = entry.indexOf('/');
  const domain = slash < 0 ? entry : entry.slice(0, slash);
  const host = u.hostname.toLowerCase();
  if (domain.endsWith('.*')) {
    const name = domain.slice(0, -2).replaceAll('.', '\\.');
    if (!new RegExp(`(^|\\.)${name}\\.[a-z]{2,}(\\.[a-z]{2,})?$`).test(host)) return false;
  } else if (!hostMatches(host, domain)) return false;
  return slash < 0 || `${plainPath(u.pathname)}/`.startsWith(`${entry.slice(slash)}/`);
}

/** A path in one spelling: escapes read (also escaped twice), one slash at a time, lower case. */
function plainPath(path: string): string {
  let p = path;
  for (let i = 0; i < 5 && p.includes('%'); i++) p = p.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return p.toLowerCase().replace(/[\\/]+/g, '/');
}

const CHALLENGE = [
  '<title>just a moment', 'cf-challenge', 'challenge-platform', 'challenges.cloudflare.com', 'cf-turnstile', 'attention required',
  'are you a robot', 'unusual traffic', 'hcaptcha', 'datadome', 'pardon our interruption', 'px-captcha', 'perimeterx', 'verify you are human',
];

/** One spelling per host: lower case, no trailing dot ("facebook.com." is facebook.com). */
function cleanUrl(u: URL): URL {
  const out = new URL(u.toString());
  const h = out.hostname.toLowerCase().replace(/\.+$/, '');
  if (!h) throw new LiveToolError('A link with no host is not fetched', false, 'not_allowed');
  out.hostname = h;
  return out;
}
const LOGIN_PATHS = ['/login', '/signin', '/sign-in', '/accounts/login', '/auth/'];

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** An IPv6 address as 8 numbers (handles "::", and a dotted IPv4 tail). Undefined if it is not one. */
function ipv6Groups(ip: string): number[] | undefined {
  let s = ip.toLowerCase().replace(/%.*$/, '');
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (dotted) {
    const p = dotted[1]!.split('.').map(Number);
    if (p.some((x) => !(x >= 0 && x <= 255))) return undefined;
    s = s.slice(0, -dotted[1]!.length) + `${((p[0]! << 8) | p[1]!).toString(16)}:${((p[2]! << 8) | p[3]!).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return undefined;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0) return undefined;
  const all = [...head, ...Array(fill).fill('0'), ...tail];
  if (all.length !== 8 || all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return undefined;
  return all.map((g) => parseInt(g, 16));
}

function v4FromGroups(hi: number, lo: number): string {
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}

/** Loopback, private, link-local, carrier-grade NAT, multicast and other non-public addresses, in any spelling. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip.replace(/%.*$/, ''));
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number, number, number];
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  if (v === 6) {
    const g = ipv6Groups(ip);
    if (!g) return true;
    // ::/96 (IPv4-compatible, and :: and ::1) and ::ffff:0:0/96 (IPv4-mapped): judge the IPv4 inside.
    if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0 || g[5] === 0xffff)) {
      if (g[5] === 0 && g[6] === 0) return true; // ::, ::1 and the rest of ::/112
      return isPrivateAddress(v4FromGroups(g[6]!, g[7]!));
    }
    // NAT64 (64:ff9b::/96) and 6to4 (2002::/16) carry an IPv4 too.
    if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return isPrivateAddress(v4FromGroups(g[6]!, g[7]!));
    if (g[0] === 0x2002) return isPrivateAddress(v4FromGroups(g[1]!, g[2]!));
    const top = g[0]!;
    return (
      (top & 0xfe00) === 0xfc00 || // unique local fc00::/7
      (top & 0xffc0) === 0xfe80 || // link-local fe80::/10
      (top & 0xffc0) === 0xfec0 || // site-local fec0::/10
      (top & 0xff00) === 0xff00 || // multicast
      (top === 0x2001 && g[1] === 0x0db8) || // documentation
      top === 0x0100 // discard 100::/64
    );
  }
  return true;
}

/**
 * The default way out: plain HTTP(S) where the address is checked at connect time, so a name that
 * resolves to a public address for our check and a private one for the request cannot get through.
 */
export function pinnedFetch(url: string | URL, init: RequestInit = {}): Promise<Response> {
  const u = new URL(String(url));
  const mod = u.protocol === 'https:' ? https : http;
  const lookupPublic = (host: string, opts: { all?: boolean }, cb: (...a: unknown[]) => void) => {
    dnsLookup(host, { all: true }, (err, addrs) => {
      if (err) return cb(err);
      const list = (addrs as { address: string; family: number }[]) ?? [];
      if (!list.length || list.some((a) => isPrivateAddress(a.address))) return cb(Object.assign(new Error(`${host} is not a public address`), { code: 'ENOTPUBLIC' }));
      return opts?.all ? cb(null, list) : cb(null, list[0]!.address, list[0]!.family);
    });
  };
  return new Promise((resolve, reject) => {
    const req = mod.request(
      u,
      { method: 'GET', headers: Object.fromEntries(new Headers(init.headers).entries()), lookup: lookupPublic as never, signal: init.signal ?? undefined },
      (res) => {
        const headers = new Headers();
        for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
        const status = res.statusCode ?? 502;
        const noBody = [101, 204, 205, 304].includes(status);
        if (noBody) res.resume();
        resolve(new Response(noBody ? null : (Readable.toWeb(res) as unknown as ReadableStream), { status, headers }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

interface RobotsRules {
  allow: string[];
  disallow: string[];
  delayMs?: number;
}

/** A small robots.txt reader: the group for our agent, else "*"; longest match wins; Allow wins a tie. */
export function parseRobots(text: string, agent = READER_AGENT): RobotsRules {
  const groups: { agents: string[]; allow: string[]; disallow: string[]; delay?: number }[] = [];
  let cur: (typeof groups)[number] | undefined;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const val = m[2]!.trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], allow: [], disallow: [] };
        groups.push(cur);
      }
      // "PlansyReader/0.1" names the same product as "PlansyReader".
      cur.agents.push(val.toLowerCase().split('/')[0]!.trim());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'allow' && val) cur.allow.push(val);
    else if (key === 'disallow' && val) cur.disallow.push(val);
    else if (key === 'crawl-delay' && Number.isFinite(Number(val))) cur.delay = Number(val);
  }
  // RFC 9309: every group naming our product token exactly applies (merged); if none does, every "*" group.
  const token = agent.toLowerCase();
  let mine = groups.filter((g) => g.agents.includes(token));
  if (!mine.length) mine = groups.filter((g) => g.agents.includes('*'));
  const delays = mine.map((g) => g.delay).filter((d): d is number => d !== undefined);
  return { allow: mine.flatMap((g) => g.allow), disallow: mine.flatMap((g) => g.disallow), delayMs: delays.length ? Math.max(...delays) * 1000 : undefined };
}

/** One spelling for comparing robots rules and paths: percent-encoded, escape codes in capitals (RFC 9309). */
function canonPath(p: string): string {
  let out = p;
  try {
    out = encodeURI(decodeURI(p));
  } catch {
    // A malformed escape is compared as it is.
  }
  return out.replace(/%[0-9a-f]{2}/gi, (m) => m.toUpperCase());
}

function ruleMatches(rule: string, path: string): number {
  rule = canonPath(rule);
  path = canonPath(path);
  // Supports "*" and a trailing "$". Returns the match length (0 = no match).
  const anchored = rule.endsWith('$');
  const body = anchored ? rule.slice(0, -1) : rule;
  const re = new RegExp('^' + body.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : ''));
  return re.test(path) ? rule.length : 0;
}

export function robotsAllows(r: RobotsRules, pathAndQuery: string): boolean {
  let best = 0;
  let allowed = true;
  for (const d of r.disallow) {
    const n = ruleMatches(d, pathAndQuery);
    if (n > best) {
      best = n;
      allowed = false;
    }
  }
  for (const a of r.allow) {
    const n = ruleMatches(a, pathAndQuery);
    if (n >= best && n > 0) {
      best = n;
      allowed = true;
    }
  }
  return allowed;
}

const BLOCK_ALL: RobotsRules = { allow: [], disallow: ['/'] };

/** Text of a page: title, JSON-LD facts first, then the main text. Scripts, styles and navigation are dropped. */
export function htmlToText(html: string, maxChars: number): { title: string; text: string } {
  const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').trim()).slice(0, 200);
  const facts: string[] = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collectJsonLd(JSON.parse(m[1]!), facts);
    } catch {
      // Broken JSON-LD is skipped.
    }
  }
  let body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<[^>]+>/g, ' ');
  body = decode(body)
    .split('\n')
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  const lead = facts.length ? `Structured data on the page:\n${facts.slice(0, 20).join('\n')}\n\n` : '';
  return { title, text: (lead + body).slice(0, maxChars) };
}

const LD_TYPES = /^(Event|MusicEvent|ComedyEvent|SocialEvent|BusinessEvent|Festival|Place|LocalBusiness|Restaurant|BarOrPub|NightClub|CafeOrCoffeeShop|FoodEstablishment|Hotel|EventVenue)$/;

function collectJsonLd(node: unknown, out: string[], depth = 0): void {
  if (!node || depth > 4 || out.length >= 20) return;
  if (Array.isArray(node)) {
    for (const n of node) collectJsonLd(n, out, depth + 1);
    return;
  }
  if (typeof node !== 'object') return;
  const o = node as Record<string, unknown>;
  if (o['@graph']) collectJsonLd(o['@graph'], out, depth + 1);
  const types = ([] as unknown[]).concat(o['@type'] ?? []).map(String);
  if (!types.some((t) => LD_TYPES.test(t))) return;
  const loc = o.location as Record<string, unknown> | undefined;
  const addr = (loc?.address ?? o.address) as Record<string, unknown> | string | undefined;
  const offers = ([] as unknown[]).concat(o.offers ?? [])[0] as Record<string, unknown> | undefined;
  const parts = [
    `type=${types.join('/')}`,
    o.name && `name=${String(o.name)}`,
    o.startDate && `startDate=${String(o.startDate)}`,
    o.endDate && `endDate=${String(o.endDate)}`,
    loc?.name && `venue=${String(loc.name)}`,
    addr && `address=${typeof addr === 'string' ? addr : [addr.streetAddress, addr.addressLocality].filter(Boolean).join(', ')}`,
    offers?.price !== undefined && `price=${String(offers.price)} ${String(offers.priceCurrency ?? '')}`.trim(),
    o.servesCuisine && `cuisine=${([] as unknown[]).concat(o.servesCuisine).join(', ')}`,
    o.priceRange && `priceRange=${String(o.priceRange)}`,
    o.eventStatus && `status=${String(o.eventStatus).replace(/^https?:\/\/schema\.org\//, '')}`,
  ].filter(Boolean);
  out.push(decode(parts.join('; ')).slice(0, 400));
}

function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)));
}

export class PoliteReader implements PageExtract {
  readonly name = 'own-reader';
  private readonly fetchImpl: typeof fetch;
  /** robots.txt per origin, kept for a day. */
  private readonly robots = new Map<string, { at: number; rules: Promise<RobotsRules> }>();
  /** Hosts that pushed back, with when: left alone for a day (the reader lives as long as the API). */
  private readonly blocked = new Map<string, number>();
  private readonly lastHit = new Map<string, number>();
  private readonly reads: PageReads;
  private readonly ua: string;
  private readonly domains: Record<ExtractedPage['sourceType'], string[]>;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly resolve: (host: string) => Promise<string[]>;

  constructor(private readonly o: PageReaderOptions = {}) {
    this.fetchImpl = o.fetchImpl ?? (pinnedFetch as typeof fetch);
    this.ua = o.userAgent ?? `${READER_AGENT}/0.1 (public pages only; honours robots.txt and opt-outs)`;
    this.domains = { ...DEFAULT_DOMAINS, ...o.domains } as Record<ExtractedPage['sourceType'], string[]>;
    this.now = o.now ?? Date.now;
    this.reads = new PageReads(o.reads ?? new MemoryPageReads(), this.now);
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.resolve = o.resolve ?? (async (h) => (await lookup(h, { all: true })).map((a) => a.address));
  }

  sourceTypeOf(host: string): ExtractedPage['sourceType'] {
    for (const kind of ['ticketing', 'social', 'news', 'listing', 'blog'] as const) {
      if (this.domains[kind].some((d) => hostMatches(host, d))) return kind;
    }
    if (this.domains.venue_site.some((d) => hostMatches(host, d))) return 'venue_site';
    return 'unknown';
  }

  async fetch(url: string, opts: { timeoutMs: number; pasted?: boolean }): Promise<Costed<ExtractedPage>> {
    const deadline = this.now() + Math.max(500, opts.timeoutMs);
    let current = cleanUrl(new URL(url));
    const asked: URL[] = []; // every address of this one read
    for (let hop = 0; hop <= 3; hop++) {
      const rules = await this.checkAllowed(current, deadline);
      const res = await this.get(current, deadline, rules.delayMs, asked, opts.pasted);
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.get('location');
        await res.body?.cancel().catch(() => undefined);
        if (!loc) throw new LiveToolError(`${current.host}: redirect without a target`, false, 'http');
        const next = new URL(loc, current);
        if (LOGIN_PATHS.some((p) => next.pathname.toLowerCase().includes(p))) await this.stop(current.hostname, 'redirected to a login page');
        current = cleanUrl(next);
        continue;
      }
      const page = await this.readPage(current, res);
      // Only a note for discovery: the page is read and counted, whether or not the note is kept.
      await Promise.all([...new Map(asked.map((u) => [pageKey(u.href), u.href])).values()].map((u) => this.reads.answered(u))).catch(() => undefined);
      return { data: page, costUsd: 0 };
    }
    throw new LiveToolError(`${new URL(url).host}: too many redirects`, false, 'http');
  }

  private async checkAllowed(u: URL, deadline: number): Promise<RobotsRules> {
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new LiveToolError(`${u.protocol} is not fetched`, false, 'not_allowed');
    if (u.username || u.password) throw new LiveToolError('Links with sign-in details are not fetched', false, 'not_allowed');
    if (u.port && !((u.protocol === 'https:' && u.port === '443') || (u.protocol === 'http:' && u.port === '80'))) {
      throw new LiveToolError(`${u.host}: only the standard web ports are fetched`, false, 'not_allowed');
    }
    const host = u.hostname.toLowerCase();
    // Before the name look-up and robots.txt, and on every hop: a refused site gets no request at all.
    if (NEVER_FETCH.some((d) => onEntry(u, d))) throw new LiveToolError(`${host} is never fetched by the reader`, false, 'not_allowed');
    if (await this.resting(host)) throw new LiveToolError(`${host} pushed back earlier; not retrying`, false, 'blocked');
    if (await this.o.isOptedOut?.(host, u.toString())) throw new LiveToolError(`${host} has opted out`, false, 'not_allowed');
    await this.checkAddress(host);
    const rules = await this.robotsFor(u, deadline);
    if (!robotsAllows(rules, u.pathname + u.search)) throw new LiveToolError(`${u.host}${u.pathname}: disallowed by robots.txt`, false, 'not_allowed');
    return rules;
  }

  private async resting(host: string): Promise<boolean> {
    const since = this.blocked.get(restHost(host));
    if (since !== undefined && this.now() - since < DAY_MS) return true;
    try {
      return await this.reads.rests(host);
    } catch {
      // Nobody can say whether this site refused us, so it is not asked.
      throw new LiveToolError(`${host}: could not tell whether this site may be asked; not looked up`, true, 'network');
    }
  }

  /** The host refused us: nobody asks it for a day. The note for the others may fail; we stop anyway. */
  private async rest(host: string, reason: string): Promise<void> {
    this.blocked.set(restHost(host), this.now());
    await this.reads.rest(host, reason).catch(() => undefined);
  }

  private async checkAddress(host: string): Promise<void> {
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
      throw new LiveToolError(`${host} is not a public address`, false, 'not_allowed');
    }
    const literal = host.replace(/^\[|\]$/g, '');
    let addrs: string[];
    if (isIP(literal)) addrs = [literal];
    else {
      try {
        addrs = await this.resolve(host);
      } catch {
        throw new LiveToolError(`${host} could not be found`, false, 'network');
      }
    }
    if (!addrs.length || addrs.some(isPrivateAddress)) throw new LiveToolError(`${host} is not a public address`, false, 'not_allowed');
  }

  private robotsFor(u: URL, deadline: number): Promise<RobotsRules> {
    const key = `${u.protocol}//${u.host}`;
    const hit = this.robots.get(key);
    if (hit && this.now() - hit.at < DAY_MS) return hit.rules;
    if (this.robots.size > 5_000) this.robots.clear();
    const rules = this.loadRobots(u, deadline);
    this.robots.set(key, { at: this.now(), rules });
    return rules;
  }

  private async loadRobots(u: URL, deadline: number): Promise<RobotsRules> {
    const robotsUrl = new URL('/robots.txt', u);
    let res: Response;
    try {
      // robots.txt itself is read straight before the first page and does not start the gap.
      res = await this.get(robotsUrl, deadline);
    } catch {
      return BLOCK_ALL; // cannot read robots.txt: fetch nothing from this host
    }
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => undefined);
      return BLOCK_ALL; // redirected (often to a login page): treat as unreadable
    }
    if (res.status === 429) await this.rest(u.hostname, 'HTTP 429 on robots.txt');
    if (res.status === 401 || res.status === 403 || res.status === 429 || res.status >= 500) {
      await res.body?.cancel().catch(() => undefined);
      return BLOCK_ALL;
    }
    if (res.status >= 400) {
      await res.body?.cancel().catch(() => undefined);
      return { allow: [], disallow: [] }; // no robots.txt: everything allowed
    }
    const text = (await this.readCapped(res, 200_000)).toString('utf8');
    if (/<html/i.test(text.slice(0, 500))) return BLOCK_ALL; // an app page instead of a robots file (plan/10 section 6)
    const rules = parseRobots(text);
    // A site that asks for more than a minute between requests is not one to read during an Ask.
    return (rules.delayMs ?? 0) > 60_000 ? BLOCK_ALL : rules;
  }

  /**
   * One GET, never following redirects (each hop is checked again). A page (`asked` given) goes at a polite
   * pace per host and at most once an hour; robots.txt does neither.
   */
  private async get(u: URL, deadline: number, crawlDelayMs?: number, asked?: URL[], pasted = false): Promise<Response> {
    const host = u.hostname.toLowerCase();
    if (asked) {
      const delay = Math.max(this.o.minIntervalMs ?? 5_000, Math.min(crawlDelayMs ?? 0, 60_000));
      // Take the next free slot for this host at once, so two Asks waiting on one host go one after the other.
      const slot = Math.max(this.now(), (this.lastHit.get(host) ?? -Infinity) + delay);
      if (slot >= deadline) throw new LiveToolError(`${host} was read moments ago; skipped to keep our pace polite`, true, 'timeout');
      if (this.lastHit.size > 5_000) this.lastHit.clear();
      const before = this.lastHit.get(host);
      this.lastHit.set(host, slot);
      if (slot > this.now()) await this.sleep(slot - this.now());
      if (deadline <= this.now()) throw new LiveToolError(`${host} timed out`, true, 'timeout');
      try {
        await this.count(u, asked, pasted);
      } catch (e) {
        // Nothing was asked of the host, so its next page need not wait for this one.
        if (this.lastHit.get(host) === slot) {
          if (before === undefined) this.lastHit.delete(host);
          else this.lastHit.set(host, before);
        }
        throw e;
      }
    }
    const left = deadline - this.now();
    if (left <= 0) throw new LiveToolError(`${host} timed out`, true, 'timeout');
    try {
      return await this.fetchImpl(u, {
        redirect: 'manual',
        headers: { 'user-agent': this.ua, accept: 'text/html,text/plain;q=0.9,*/*;q=0.1' },
        signal: AbortSignal.timeout(left),
      });
    } catch (e) {
      const timeout = (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError';
      throw new LiveToolError(timeout ? `${host} timed out` : `${host} could not be reached`, true, timeout ? 'timeout' : 'network');
    }
  }

  /** The hourly limit, right before the request. A forward to another spelling of a page (http to https) is the same read. */
  private async count(u: URL, asked: URL[], pasted: boolean): Promise<void> {
    if (asked.some((a) => a.href === u.href)) throw new LiveToolError(`${u.host}: redirects to itself`, false, 'http');
    if (!asked.some((a) => pageKey(a.href) === pageKey(u.href))) {
      let last;
      try {
        last = await this.reads.claim(u.href, pasted);
      } catch {
        // Nobody can say when it was last read, so it is not read.
        throw new LiveToolError(`${u.host}: could not tell when this page was last read; not looked up`, true, 'network');
      }
      if (last) throw new LiveToolError(`${u.host}${u.pathname}: read ${last.minutesAgo} min ago; not looked up again before ${last.againAt.toISOString().slice(11, 16)} UTC`, true, 'read_recently');
    }
    asked.push(u);
  }

  private async stop(host: string, reason: string): Promise<never> {
    await this.rest(host, reason);
    throw new LiveToolError(`${host}: ${reason}. Stopped; we do not work around blocks.`, false, 'blocked');
  }

  /** The first bytes of a body, never throwing; the rest is not read. */
  private async readHead(res: Response, max: number): Promise<string> {
    const reader = res.body?.getReader();
    if (!reader) return '';
    const chunks: Uint8Array[] = [];
    let n = 0;
    try {
      while (n < max) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        n += value.byteLength;
      }
    } catch {
      // A broken body: what we have is enough to look for a challenge.
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    return Buffer.concat(chunks).subarray(0, max).toString('utf8');
  }

  private async readCapped(res: Response, max: number): Promise<Buffer> {
    const reader = res.body?.getReader();
    if (!reader) return Buffer.alloc(0);
    const chunks: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.byteLength;
      if (n > max) {
        await reader.cancel().catch(() => undefined);
        throw new LiveToolError('Page is too big to read', false, 'too_big');
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }

  private async readPage(u: URL, res: Response): Promise<ExtractedPage> {
    const host = u.hostname.toLowerCase();
    if ([401, 403, 407, 429].includes(res.status)) {
      await res.body?.cancel().catch(() => undefined);
      await this.stop(u.hostname, `HTTP ${res.status}`);
    }
    if (!res.ok) {
      // A 503 can be a bot check ("Just a moment..."): that stops the host like any other block.
      if (res.status === 503 || res.headers.get('cf-mitigated') === 'challenge') {
        const head = (await this.readHead(res, 20_000)).toLowerCase();
        if (res.headers.get('cf-mitigated') === 'challenge' || CHALLENGE.some((m) => head.includes(m)) || head.includes('captcha')) await this.stop(u.hostname, 'challenge page');
      } else await res.body?.cancel().catch(() => undefined);
      throw new LiveToolError(`${u.host}${u.pathname}: HTTP ${res.status}`, res.status >= 500, 'http');
    }
    const type = (res.headers.get('content-type') ?? '').toLowerCase();
    if (!type.includes('html') && !type.includes('text/plain')) {
      await res.body?.cancel().catch(() => undefined);
      throw new LiveToolError(`${u.host}: not a text page`, false, 'not_text');
    }
    const raw = (await this.readCapped(res, this.o.maxBytes ?? 1_500_000)).toString('utf8');
    const low = raw.slice(0, 20_000).toLowerCase();
    if (res.headers.get('cf-mitigated') === 'challenge' || CHALLENGE.some((m) => low.includes(m)) || (low.includes('g-recaptcha') && low.includes('<form'))) await this.stop(u.hostname, 'captcha or bot check');
    const page = type.includes('html') ? htmlToText(raw, this.o.maxChars ?? 12_000) : { title: '', text: raw.slice(0, this.o.maxChars ?? 12_000) };
    return { url: u.toString(), title: page.title, markdown: page.text, fetchedAt: new Date(this.now()).toISOString(), sourceType: this.sourceTypeOf(host) };
  }
}
