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
 * A row holds a hash of the address and a time: no address, nothing that was on the page.
 */
import { createHash } from 'node:crypto';
import { urlKey } from './opt-out.js';

export const READ_GAP_MS = 3_600_000;
export const PAGE_PREFIX = 'page:';
export const ASKED = 'page read';
export const ANSWERED = 'page read, answered';

/** The key of a page's row: the hash of its address in the one shared spelling. */
export function pageKey(url: string): string {
  return PAGE_PREFIX + createHash('sha256').update(urlKey(url) || url.trim()).digest('hex');
}

export interface PageReadRows {
  /** Take the page for one read, in one step: of two askers at once, one gets it. Null: it is yours. Otherwise: taken until then. */
  take(key: string, now: Date, until: Date, reason: string): Promise<{ until: Date } | null>;
  /** Say how the read went. */
  note(key: string, reason: string): Promise<void>;
}

/** The read that is in the way. */
export interface LastRead {
  minutesAgo: number;
  againAt: Date;
}

export class MemoryPageReads implements PageReadRows {
  private readonly rows = new Map<string, Date>();

  async take(key: string, now: Date, until: Date): Promise<{ until: Date } | null> {
    const held = this.rows.get(key);
    if (held && held > now) return { until: held };
    if (this.rows.size > 5_000) for (const [k, u] of this.rows) if (u <= now) this.rows.delete(k);
    this.rows.set(key, until);
    return null;
  }

  async note(): Promise<void> {
    // Only discovery asks how a read went, and it reads the database rows.
  }
}

export class PageReads {
  constructor(
    private readonly rows: PageReadRows,
    private readonly now: () => number,
  ) {}

  /** Null: the read is yours, and it is counted from now, whether the page answers or not. */
  async claim(url: string): Promise<LastRead | null> {
    const now = new Date(this.now());
    const held = await this.rows.take(pageKey(url), now, new Date(now.getTime() + READ_GAP_MS), ASKED);
    if (!held) return null;
    const age = now.getTime() - (held.until.getTime() - READ_GAP_MS);
    return { minutesAgo: Math.max(0, Math.floor(age / 60_000)), againAt: held.until };
  }

  async answered(url: string): Promise<void> {
    await this.rows.note(pageKey(url), ANSWERED);
  }
}
