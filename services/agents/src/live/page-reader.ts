/**
 * Our own page reader for finder level 2 (plan/10 section 9, step 4): we read the best 2 to 4 pages
 * ourselves, for $0, instead of a paid reader. Same rules as the discovery fetcher
 * (services/discovery/src/discovery/fetch.py) and repo rule 1:
 *
 * - robots.txt is read and obeyed for every host; if it cannot be read, nothing is fetched there;
 * - logged out, no cookies, an honest user agent, one page per host at a time, a gap between them;
 * - a 401, 403, 407 or 429, a challenge or captcha page, or a redirect to a login page stops that
 *   host for the rest of the run: we never retry another way;
 * - opted-out domains (takedowns, `sources.opted_out`) are never fetched;
 * - only http and https on public addresses: nothing on our own network (loopback, private ranges);
 * - at most 1.5 MB per page; only HTML and plain text.
 *
 * The page comes back as plain text with any schema.org JSON-LD (Event, Place, Restaurant ...)
 * written out as lines first, because code reads those fields better than a model does. The text is
 * untrusted: the finder cleans and fences it before the tool-less extraction step reads it.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { Costed, ExtractedPage, PageExtract } from '../tools/interfaces.js';
import { LiveToolError } from './web-search.js';

export const READER_AGENT = 'PlansyReader';
const DAY_MS = 86_400_000;

export interface PageReaderOptions {
  /** Honest user agent with a contact URL. Default "PlansyReader/0.1 (public pages only; honours robots.txt and opt-outs)". */
  userAgent?: string;
  /** Domains (and their subdomains) never fetched. Checked on every hop. */
  isOptedOut?: (host: string) => boolean | Promise<boolean>;
  /** Minimum gap between two requests to the same host. Default 5 s (the discovery fetcher's). */
  minIntervalMs?: number;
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

/** Social sites are never fetched by the reader (plan/10 sections 4 and 6). */
const NEVER_FETCH = ['facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'threads.net', 'google.com', 'maps.google.com'];

const CHALLENGE = ['<title>just a moment', 'cf-challenge', 'challenge-platform', 'attention required', 'are you a robot', 'unusual traffic'];
const LOGIN_PATHS = ['/login', '/signin', '/sign-in', '/accounts/login', '/auth/'];

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Loopback, private, link-local, carrier-grade NAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number, number, number];
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    if (s === '::' || s === '::1') return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(s) || s.startsWith('64:ff9b:') || s.startsWith('2001:db8');
  }
  return true;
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
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'allow' && val) cur.allow.push(val);
    else if (key === 'disallow' && val) cur.disallow.push(val);
    else if (key === 'crawl-delay' && Number.isFinite(Number(val))) cur.delay = Number(val);
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== '*' && agent.toLowerCase().includes(a))) ?? groups.find((g) => g.agents.includes('*'));
  return { allow: mine?.allow ?? [], disallow: mine?.disallow ?? [], delayMs: mine?.delay !== undefined ? mine.delay * 1000 : undefined };
}

function ruleMatches(rule: string, path: string): number {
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
  private readonly ua: string;
  private readonly domains: Record<ExtractedPage['sourceType'], string[]>;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly resolve: (host: string) => Promise<string[]>;

  constructor(private readonly o: PageReaderOptions = {}) {
    this.fetchImpl = o.fetchImpl ?? fetch;
    this.ua = o.userAgent ?? `${READER_AGENT}/0.1 (public pages only; honours robots.txt and opt-outs)`;
    this.domains = { ...DEFAULT_DOMAINS, ...o.domains } as Record<ExtractedPage['sourceType'], string[]>;
    this.now = o.now ?? Date.now;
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

  async fetch(url: string, opts: { timeoutMs: number }): Promise<Costed<ExtractedPage>> {
    const deadline = this.now() + Math.max(500, opts.timeoutMs);
    let current = new URL(url);
    for (let hop = 0; hop <= 3; hop++) {
      const rules = await this.checkAllowed(current, deadline);
      const res = await this.get(current, deadline, rules.delayMs);
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.get('location');
        await res.body?.cancel().catch(() => undefined);
        if (!loc) throw new LiveToolError(`${current.host}: redirect without a target`, false, 'http');
        const next = new URL(loc, current);
        if (LOGIN_PATHS.some((p) => next.pathname.toLowerCase().includes(p))) this.stop(current.hostname, 'redirected to a login page');
        current = next;
        continue;
      }
      return { data: await this.readPage(current, res), costUsd: 0 };
    }
    throw new LiveToolError(`${new URL(url).host}: too many redirects`, false, 'http');
  }

  private async checkAllowed(u: URL, deadline: number): Promise<RobotsRules> {
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new LiveToolError(`${u.protocol} is not fetched`, false, 'not_allowed');
    if (u.username || u.password) throw new LiveToolError('Links with sign-in details are not fetched', false, 'not_allowed');
    const host = u.hostname.toLowerCase();
    if (NEVER_FETCH.some((d) => hostMatches(host, d))) throw new LiveToolError(`${host} is never fetched by the reader`, false, 'not_allowed');
    const since = this.blocked.get(host);
    if (since !== undefined && this.now() - since < DAY_MS) throw new LiveToolError(`${host} pushed back earlier; not retrying`, false, 'blocked');
    if (await this.o.isOptedOut?.(host)) throw new LiveToolError(`${host} has opted out`, false, 'not_allowed');
    await this.checkAddress(host);
    const rules = await this.robotsFor(u, deadline);
    if (!robotsAllows(rules, u.pathname + u.search)) throw new LiveToolError(`${u.host}${u.pathname}: disallowed by robots.txt`, false, 'not_allowed');
    return rules;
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
      res = await this.get(robotsUrl, deadline, undefined, false);
    } catch {
      return BLOCK_ALL; // cannot read robots.txt: fetch nothing from this host
    }
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => undefined);
      return BLOCK_ALL; // redirected (often to a login page): treat as unreadable
    }
    if (res.status === 429) this.blocked.set(u.hostname.toLowerCase(), this.now());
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
    return parseRobots(text);
  }

  /** One GET, never following redirects (each hop is checked again), at a polite pace per host. */
  private async get(u: URL, deadline: number, crawlDelayMs?: number, paced = true): Promise<Response> {
    const host = u.hostname.toLowerCase();
    if (paced) {
      const delay = Math.max(this.o.minIntervalMs ?? 5_000, Math.min(crawlDelayMs ?? 0, 60_000));
      const wait = (this.lastHit.get(host) ?? -Infinity) + delay - this.now();
      if (wait > 0) {
        if (this.now() + wait >= deadline) throw new LiveToolError(`${host} was read moments ago; skipped to keep our pace polite`, true, 'timeout');
        await this.sleep(wait);
      }
      if (this.lastHit.size > 5_000) this.lastHit.clear();
      this.lastHit.set(host, this.now());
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

  private stop(host: string, reason: string): never {
    this.blocked.set(host.toLowerCase(), this.now());
    throw new LiveToolError(`${host}: ${reason}. Stopped; we do not work around blocks.`, false, 'blocked');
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
      this.stop(u.hostname, `HTTP ${res.status}`);
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      throw new LiveToolError(`${u.host}${u.pathname}: HTTP ${res.status}`, res.status >= 500, 'http');
    }
    const type = (res.headers.get('content-type') ?? '').toLowerCase();
    if (!type.includes('html') && !type.includes('text/plain')) {
      await res.body?.cancel().catch(() => undefined);
      throw new LiveToolError(`${u.host}: not a text page`, false, 'not_text');
    }
    const raw = (await this.readCapped(res, this.o.maxBytes ?? 1_500_000)).toString('utf8');
    const low = raw.slice(0, 20_000).toLowerCase();
    if (CHALLENGE.some((m) => low.includes(m)) || (low.includes('g-recaptcha') && low.includes('<form'))) this.stop(u.hostname, 'captcha or bot check');
    const page = type.includes('html') ? htmlToText(raw, this.o.maxChars ?? 12_000) : { title: '', text: raw.slice(0, this.o.maxChars ?? 12_000) };
    return { url: u.toString(), title: page.title, markdown: page.text, fetchedAt: new Date(this.now()).toISOString(), sourceType: this.sourceTypeOf(host) };
  }
}
