/**
 * `social_recent`: what named business accounts (venues, promoters) posted, read from the copy we
 * already hold (docs/product/20, part 5; plan row pex50).
 *
 * - It reads posts we have already stored. It never opens an Instagram or Facebook page, and it has
 *   no way to: this file does not fetch anything itself.
 * - The only way out is the optional `refresher`, which stands for the official Meta API (Business
 *   Discovery, after App Review). Nothing is built behind it yet, so no real call exists. With no
 *   refresher, or with the switch off, nothing goes out.
 * - **The switch** is one setting, `tilly.social_recent` (`SOCIAL_RECENT_SETTING_KEY`), read on every
 *   call so a person can change it with no release. It is off in its default. Turn it on only after
 *   Meta approves the app (decision 7). Anything but `enabled: true` counts as off. When it is off
 *   the tool returns `skipped: not_enabled` before it reads the store, refreshes or writes.
 * - Only accounts on our curated list of business accounts are asked about. Opted-out handles are not.
 * - The answer is facts (a date and time, a price, the venue) and the link to each post, with its
 *   post time. Never the caption, never the image: every row is copied field by field.
 */
import { z } from 'zod';
import type { ExploreSource } from '../finder/explore.js';
import type { BudgetHold, BudgetPort, Meter, SpendHold, SpendLine, UsagePort } from '../finder/limits.js';
import type { Costed, QueueItem, VerificationQueue } from '../tools/interfaces.js';

/** The `app_config` key that holds the switch and its limits. */
export const SOCIAL_RECENT_SETTING_KEY = 'tilly.social_recent';

/**
 * What one account's refresh is booked at, in USD, before it runs (a named constant: the refresher
 * has no price to give yet). Three accounts is $0.12, the same as the `social` pull in
 * `stepEstimates`. Replace it with the refresher's own estimate when the real one is built.
 */
export const SOCIAL_REFRESH_USD_PER_ACCOUNT = 0.04;

/** The person's meter a refresh is booked on (it is a live step; `limits.ts` is not changed). */
const SOCIAL_METER: Meter = 'live_asks';

/** A cost we can book: a finite number, 0 or more. Anything else is undefined. */
function validCost(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
}

export interface SocialRecentSettings {
  /** True only after Meta approval. The one switch. */
  enabled: boolean;
  /** Accounts asked about in one call. At most 3. */
  maxAccounts: number;
  /** Accounts refreshed through the official API in one call. At most 3. */
  refreshAccounts: number;
  /** Posts older than this are not "recent". */
  maxPostAgeDays: number;
  /** Posts returned in one call. At most 8. */
  maxPosts: number;
}

export const SOCIAL_RECENT_DEFAULTS: SocialRecentSettings = { enabled: false, maxAccounts: 3, refreshAccounts: 3, maxPostAgeDays: 21, maxPosts: 8 };

const CEILING = { maxAccounts: 3, refreshAccounts: 3, maxPostAgeDays: 60, maxPosts: 8 } as const;

/**
 * The setting as the tool reads it. A missing or broken setting means off: a typo can never switch
 * the tool on. A limit above its ceiling is held to the ceiling.
 */
export function socialRecentSettings(raw: unknown): SocialRecentSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...SOCIAL_RECENT_DEFAULTS };
  const o = raw as Record<string, unknown>;
  if (o.enabled !== true) return { ...SOCIAL_RECENT_DEFAULTS };
  const out: SocialRecentSettings = { ...SOCIAL_RECENT_DEFAULTS, enabled: true };
  for (const k of ['maxAccounts', 'refreshAccounts', 'maxPostAgeDays', 'maxPosts'] as const) {
    const v = o[k];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return { ...SOCIAL_RECENT_DEFAULTS }; // a broken limit: off
    out[k] = Math.min(v, CEILING[k]);
  }
  return out;
}

// ---------- what we hold ----------

/** One stored post. Facts and the link only; the caption is never stored, and anything extra is ignored. */
export interface StoredSocialPost {
  id: string;
  platform: 'instagram' | 'facebook';
  /** The business handle, lower case, no "@". */
  account: string;
  permalink: string;
  postedAt: string;
  /** When we last saw the post. */
  checkedAt?: string;
  facts: { title?: string; venue?: string; startsAt?: string; priceKes?: number; free?: boolean };
}

export interface SocialPostStore {
  recent(q: { accounts: string[]; since: string; limit: number }): Promise<StoredSocialPost[]>;
}

/** The official Meta API, behind the switch. Not built yet: nothing here makes a real call. */
export interface SocialRefresher {
  refresh(accounts: string[]): Promise<Costed<{ newPosts: number }>>;
}

export interface SocialRecentDeps {
  store: SocialPostStore;
  /** The setting row, read on every call. Anything that is not `enabled: true` is off. */
  settings: () => unknown | Promise<unknown>;
  /** Is this handle on our curated list of business accounts? */
  isCurated: (handle: string) => boolean | Promise<boolean>;
  /** Takedowns and opt-outs by handle. */
  isOptedOut: (handle: string) => boolean | Promise<boolean>;
  /** The company breaker. The refresh books its `social` cost here before it runs. */
  budget: BudgetPort;
  /** Each person's month. The refresh books its cost here first, then on `budget`. */
  usage: UsagePort;
  /** The monthly cap per person in USD; the caller passes `limits.monthlySpendUsd`. */
  monthlyCapUsd: number;
  refresher?: SocialRefresher;
  queue?: VerificationQueue;
  now?: () => number;
}

// ---------- the request and the answer ----------

const iso = z.string().datetime({ offset: true });

const RequestSchema = z
  .object({
    /** Handles of business accounts, matched to the request by the caller. */
    accounts: z.array(z.string().max(80)).max(30),
    /** The window the Ask is about ("tonight"), in absolute time. */
    window: z.object({ start: iso, end: iso }).strict(),
    requestId: z.string().min(1).max(80),
    /** Whose month a refresh is booked against. */
    userId: z.string().min(1).max(120),
    /** Set false to read the stored copy only. */
    refresh: z.boolean().optional(),
  })
  .strict()
  .refine((r) => Date.parse(r.window.end) > Date.parse(r.window.start), { message: 'The window must end after it starts' });

export type SocialRecentRequest = z.input<typeof RequestSchema>;

export interface SocialFact {
  id: string;
  account: string;
  platform: 'instagram' | 'facebook';
  title?: string;
  venue?: string;
  startsAt: string;
  priceKes?: number;
  free?: boolean;
  postedAt: string;
  /** The link to the post. Shown, never fetched. */
  link: string;
  /** "Found on Instagram". */
  label: string;
  source: ExploreSource;
  trust: 'Found';
}

export type SocialRecentResult =
  | { status: 'skipped'; reason: 'not_enabled' | 'budget' }
  | { status: 'refused'; reason: string }
  | {
      status: 'ok';
      posts: SocialFact[];
      /** Accounts left out, by reason, as counts. */
      leftOut: Record<string, number>;
      refreshed: number;
      refreshFailed?: boolean;
      /** Counts against the `social` service. */
      costUsd: number;
    };

const PLATFORMS = {
  instagram: { name: 'Instagram', hosts: ['instagram.com'] },
  facebook: { name: 'Facebook', hosts: ['facebook.com'] },
} as const;

const HANDLE = /^[a-z0-9._]{1,30}$/;
const SKEW_MS = 5 * 60_000;
const DAY_MS = 86_400_000;

function cleanHandle(s: string): string {
  return s.trim().replace(/^@/, '').toLowerCase();
}

/** Venue and title words only: no link, email or phone number rides along as a "fact". */
function cleanFact(s: unknown, max: number): string | undefined {
  if (typeof s !== 'string') return undefined;
  const t = s.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > max) return undefined;
  if (/https?:|www\.|@|\+?\d[\d\s().-]{7,}\d/i.test(t)) return undefined;
  return t;
}

/** A post link is an https link on the platform's own host, with no sign-in details. */
function safeLink(platform: StoredSocialPost['platform'], link: unknown): string | undefined {
  if (typeof link !== 'string') return undefined;
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return undefined;
  }
  if (u.protocol !== 'https:' || u.username || u.password) return undefined;
  const host = u.hostname.toLowerCase();
  return PLATFORMS[platform].hosts.some((d) => host === d || host.endsWith(`.${d}`)) ? u.toString() : undefined;
}

const StoredRowSchema = z.object({
  id: z.string().min(1).max(120),
  platform: z.enum(['instagram', 'facebook']),
  account: z.string().min(1).max(60),
  permalink: z.string().max(500),
  postedAt: iso,
  checkedAt: iso.optional(),
  facts: z.object({
    title: z.unknown().optional(),
    venue: z.unknown().optional(),
    startsAt: iso.optional(),
    priceKes: z.number().int().min(0).max(1_000_000).optional(),
    free: z.boolean().optional(),
  }),
});

export class SocialRecent {
  private readonly now: () => number;

  constructor(private readonly d: SocialRecentDeps) {
    this.now = d.now ?? Date.now;
  }

  /** Takedowns come first: a missing check, or one that fails, counts as opted out. */
  private async optedOut(handle: string): Promise<boolean> {
    if (typeof this.d.isOptedOut !== 'function') return true;
    try {
      return (await this.d.isOptedOut(handle)) !== false;
    } catch {
      return true;
    }
  }

  /** Books the real spend. A ledger that fails here must not lose the answer; the reservation then stands. */
  private async settle(hold: BudgetHold, actual: SpendLine[]): Promise<void> {
    try {
      await this.d.budget.settle(hold, actual);
    } catch {
      // The booked estimate stands.
    }
  }

  /** Swaps the person's hold for the real cost. A failure here must not lose the answer; the hold then stands. */
  private async settlePerson(hold: SpendHold, usd: number): Promise<void> {
    try {
      await this.d.usage.settleSpend(hold, usd);
    } catch {
      // The booked estimate stands.
    }
  }

  async run(input: unknown): Promise<SocialRecentResult> {
    // The switch comes first: with it off nothing is read, refreshed or written.
    let settings = SOCIAL_RECENT_DEFAULTS;
    try {
      settings = socialRecentSettings(await this.d.settings());
    } catch {
      // An unreadable setting is off.
    }
    if (!settings.enabled) return { status: 'skipped', reason: 'not_enabled' };

    const parsed = RequestSchema.safeParse(input);
    if (!parsed.success) return { status: 'refused', reason: parsed.error.issues[0]?.message ?? 'The request is not shaped right' };
    const req = parsed.data;

    const leftOut: Record<string, number> = {};
    const bump = (k: string) => (leftOut[k] = (leftOut[k] ?? 0) + 1);
    const accounts: string[] = [];
    for (const raw of req.accounts) {
      const h = cleanHandle(raw);
      if (!HANDLE.test(h)) bump('not_a_handle');
      else if (accounts.includes(h)) continue;
      else if (!(await this.d.isCurated(h))) bump('not_curated');
      else if (await this.optedOut(h)) bump('opted_out');
      else if (accounts.length >= settings.maxAccounts) bump('over_limit');
      else accounts.push(h);
    }
    if (!accounts.length) return { status: 'ok', posts: [], leftOut, refreshed: 0, costUsd: 0 };

    let refreshed = 0;
    let costUsd = 0;
    let refreshFailed: true | undefined;
    if (this.d.refresher && req.refresh !== false) {
      const toRefresh = accounts.slice(0, settings.refreshAccounts);
      // A paid step books its cost first, for the person's month and then for the company. All or nothing.
      const reservedUsd = toRefresh.length * SOCIAL_REFRESH_USD_PER_ACCOUNT;
      const lines: SpendLine[] = [{ service: 'social', usd: reservedUsd }];
      let personHold: SpendHold | null = null;
      try {
        personHold = await this.d.usage.reserveSpend(req.userId, SOCIAL_METER, reservedUsd, this.d.monthlyCapUsd);
      } catch {
        personHold = null; // a month we cannot check is a month we cannot trust
      }
      if (!personHold) return { status: 'skipped', reason: 'budget' };
      let hold: BudgetHold | null = null;
      try {
        hold = await this.d.budget.reserve(lines);
      } catch {
        hold = null; // a budget we cannot reach is a budget we cannot trust
      }
      if (!hold) {
        await this.settlePerson(personHold, 0); // nothing was spent: give the month back
        return { status: 'skipped', reason: 'budget' };
      }
      let usd = reservedUsd;
      try {
        const r = await this.d.refresher.refresh(toRefresh);
        refreshed = toRefresh.length;
        usd = validCost(r?.costUsd) ?? reservedUsd; // NaN, undefined or a negative cost books what we reserved
        costUsd = usd;
      } catch (e) {
        refreshFailed = true; // answer from what we already hold
        refreshed = 0;
        costUsd = 0;
        // The spend must not vanish: book what the error says it cost, else what we reserved.
        usd = validCost((e as { costUsd?: unknown } | null)?.costUsd) ?? reservedUsd;
      }
      // Both books get the same amount; one failing must not stop the other.
      await this.settle(hold, [{ service: 'social', usd }]);
      await this.settlePerson(personHold, usd);
    }

    const now = this.now();
    const oldest = now - settings.maxPostAgeDays * DAY_MS;
    const rows = await this.d.store.recent({ accounts, since: new Date(oldest).toISOString(), limit: settings.maxPosts * 4 });
    const start = Date.parse(req.window.start);
    const end = Date.parse(req.window.end);
    const seen = new Set<string>();
    const posts: SocialFact[] = [];
    for (const row of rows) {
      const p = StoredRowSchema.safeParse(row);
      if (!p.success) continue;
      const r = p.data;
      const account = cleanHandle(r.account);
      if (!accounts.includes(account)) continue;
      const link = safeLink(r.platform, r.permalink);
      if (!link || seen.has(link)) continue;
      const posted = Date.parse(r.postedAt);
      if (posted < oldest || posted > now + SKEW_MS) continue;
      const startsAt = r.facts.startsAt;
      if (!startsAt) continue; // no date: we cannot say it is about the window
      const at = Date.parse(startsAt);
      if (at < start || at >= end) continue;
      seen.add(link);
      const fact: SocialFact = {
        id: r.id,
        account,
        platform: r.platform,
        startsAt,
        postedAt: r.postedAt,
        link,
        label: `Found on ${PLATFORMS[r.platform].name}`,
        source: { name: PLATFORMS[r.platform].name, link, checkedAt: r.checkedAt ?? r.postedAt },
        trust: 'Found',
      };
      const title = cleanFact(r.facts.title, 80);
      const venue = cleanFact(r.facts.venue, 80);
      if (title) fact.title = title;
      if (venue) fact.venue = venue;
      if (r.facts.priceKes !== undefined) fact.priceKes = r.facts.priceKes;
      if (r.facts.free !== undefined) fact.free = r.facts.free;
      posts.push(fact);
    }
    posts.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    const kept = posts.slice(0, settings.maxPosts);

    if (this.d.queue) {
      for (const f of kept) {
        try {
          await this.d.queue.insert(toQueueItem(f, req.requestId));
        } catch {
          // The queue being down never loses the answer.
        }
      }
    }
    return { status: 'ok', posts: kept, leftOut, refreshed, ...(refreshFailed ? { refreshFailed } : {}), costUsd };
  }
}

/** The fact as a `Found` candidate for the verification queue: facts and the link, nothing else. */
function toQueueItem(f: SocialFact, requestId: string): QueueItem {
  const fields: Record<string, unknown> = { startsAt: f.startsAt, [f.platform]: f.account };
  if (f.priceKes !== undefined) fields.priceKes = f.priceKes;
  if (f.free !== undefined) fields.free = f.free;
  if (f.venue) fields.venue = f.venue;
  return {
    kind: 'event',
    name: f.title ?? `Event announced by @${f.account}`,
    fields,
    sources: [{ url: f.link, seenAt: f.source.checkedAt }],
    confidence: 0.5,
    foundBy: requestId,
  };
}
