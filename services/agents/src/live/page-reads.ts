/**
 * One limit for every read of a page: the same page at most once an hour, whoever asks.
 *
 * We tell event partners that their pages are read nightly, and each event at most hourly. That holds
 * for a page Tilly reads because a person asks, too. `PoliteReader` asks here right before each request
 * for a page, forwards included; robots.txt is the site's own rule book and is not counted.
 *
 * The rows are shared with services/discovery (src/discovery/page_reads.py), so a page the nightly run or
 * the re-check has just read is not read again for an Ask, and the other way round: the same key and the
 * same words in the same table. Change one and you must change the other. Both are tested against
 * services/discovery/tests/fixtures/page_reads.json. The database rows are in apps/api
 * (src/modules/ask/page-reads.ts); without them the limit holds inside this process only.
 *
 * A link that a person pasted is counted by its path and the parameters known to name a page (`pastedAddress`), so
 * `?x=1` and `?x=2` are one page there. Every read leaves a second mark for its path, and a pasted link is read only
 * when that one is free too.
 *
 * A row holds a hash of the address and a time: no address, nothing that was on the page. The same table holds the
 * hosts that rest after they refused us, by name: a "no" to discovery is a "no" to Tilly, and the other way round.
 */
import { createHash } from 'node:crypto';
import { BLANK, ONE_THING, urlKey } from './opt-out.js';

export const READ_GAP_MS = 3_600_000;
export const REST_MS = 86_400_000;
export const PAGE_PREFIX = 'page:';
export const ASKED = 'page read';
export const ANSWERED = 'page read, answered';

/** The key of a page's row: the hash of its address in the one shared spelling. */
export function pageKey(url: string): string {
  return PAGE_PREFIX + createHash('sha256').update(urlKey(url) || url.trim()).digest('hex');
}

/** A pasted link by what is known to name a page (page_reads.py `pasted_address`; tested against the same table). */
export function pastedAddress(url: string): string {
  const [head = '', ...rest] = (urlKey(url) || url.trim()).split('?');
  const page = head.split('/').map((part) => part.split(';')[0]!).filter(Boolean).join('/');
  let named = [...new Set(rest.join('?').replace(BLANK, '').split('&').filter((p) => ONE_THING.test(p)))].sort();
  if (new Set(named.map((p) => p.split('=')[0])).size < named.length) named = [];
  return page + (named.length ? `?${named.join('&')}` : '');
}

/** The key of the second mark: "some page at this path was read". Never the key of a page itself. */
export function pathKey(url: string): string {
  return PAGE_PREFIX + createHash('sha256').update(`path ${pastedAddress(url)}`).digest('hex');
}

/** A host as its rest is written down: the `host_of` of services/discovery/src/discovery/optout.py. */
export function restHost(host: string): string {
  return host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '').replace(/^www\./, '');
}

export interface PageReadRows {
  /**
   * Take the page for one read, in one step: of two askers at once, one gets it. Null: it is yours. Otherwise: taken until then.
   * `path`: when the page is yours, this second mark is set as well (it never stands in the way here).
   */
  take(key: string, now: Date, until: Date, reason: string, path?: string): Promise<{ until: Date } | null>;
  /** Say how the read went. */
  note(key: string, reason: string): Promise<void>;
  /** Until when this host rests, whoever it refused. Null: it does not. */
  restsUntil(host: string, now: Date): Promise<Date | null>;
  /** This host refused us: nobody asks it before then. */
  rest(host: string, reason: string, until: Date): Promise<void>;
}

/** The read that is in the way. */
export interface LastRead {
  minutesAgo: number;
  againAt: Date;
}

export class MemoryPageReads implements PageReadRows {
  private readonly rows = new Map<string, Date>();
  private readonly rests = new Map<string, Date>();

  async take(key: string, now: Date, until: Date, _reason: string, path?: string): Promise<{ until: Date } | null> {
    const held = this.rows.get(key);
    if (held && held > now) return { until: held };
    if (this.rows.size > 5_000) for (const [k, u] of this.rows) if (u <= now) this.rows.delete(k);
    this.rows.set(key, until);
    if (path) this.rows.set(path, until);
    return null;
  }

  async note(): Promise<void> {
    // Only discovery asks how a read went, and it reads the database rows.
  }

  async restsUntil(host: string, now: Date): Promise<Date | null> {
    const until = this.rests.get(host);
    return until && until > now ? until : null;
  }

  async rest(host: string, _reason: string, until: Date): Promise<void> {
    this.rests.set(host, until);
  }
}

export class PageReads {
  constructor(
    private readonly rows: PageReadRows,
    private readonly now: () => number,
  ) {}

  /**
   * Null: the read is yours, and it is counted from now, whether the page answers or not. A pasted link must find its
   * path free, then the page at that path, then the address as it was typed.
   */
  async claim(url: string, pasted = false): Promise<LastRead | null> {
    const now = new Date(this.now());
    const until = new Date(now.getTime() + READ_GAP_MS);
    const keys = pasted ? [...new Set([pathKey(url), pageKey(pastedAddress(url)), pageKey(url)])] : [pageKey(url)];
    let held: { until: Date } | null = null;
    for (const key of keys) {
      held = await this.rows.take(key, now, until, ASKED, pasted ? undefined : pathKey(url));
      if (held) break;
    }
    if (!held) return null;
    const age = now.getTime() - (held.until.getTime() - READ_GAP_MS);
    return { minutesAgo: Math.max(0, Math.floor(age / 60_000)), againAt: held.until };
  }

  async answered(url: string): Promise<void> {
    await this.rows.note(pageKey(url), ANSWERED);
  }

  async rests(host: string): Promise<boolean> {
    return (await this.rows.restsUntil(restHost(host), new Date(this.now()))) !== null;
  }

  /** A day, as in discovery (`HOST_REST`). */
  async rest(host: string, reason: string): Promise<void> {
    await this.rows.rest(restHost(host), reason, new Date(this.now() + REST_MS));
  }
}
