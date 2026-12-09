import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SOCIAL_RECENT_DEFAULTS,
  SOCIAL_RECENT_SETTING_KEY,
  SOCIAL_REFRESH_USD_PER_ACCOUNT,
  SocialRecent,
  socialRecentSettings,
  type SocialPostStore,
  type SocialRefresher,
  type SocialRecentSettings,
  type StoredSocialPost,
} from '../src/live/social-recent.js';
import type { QueueItem, VerificationQueue } from '../src/tools/interfaces.js';
import { MVP_LIMITS, UserQuota, type BudgetPort, type SpendLine, type UsagePort } from '../src/finder/limits.js';
import { ManualClock, NAIROBI } from '../src/util/clock.js';

// Everything below is made up: handles, venues, links and prices belong to nobody.

const NOW = Date.parse('2026-12-05T14:00:00Z'); // 17:00 in Nairobi on Saturday 5 December
const TONIGHT = { start: '2026-12-05T14:00:00Z', end: '2026-12-06T02:00:00Z' }; // 17:00 to 05:00 city time
const ON: SocialRecentSettings = { ...SOCIAL_RECENT_DEFAULTS, enabled: true };

function post(over: Partial<StoredSocialPost> & Record<string, unknown> = {}): StoredSocialPost {
  return {
    id: 'ig_1',
    platform: 'instagram',
    account: 'sundown_rooftop_ke',
    permalink: 'https://www.instagram.com/p/FAKEpost001/',
    postedAt: '2026-12-05T08:00:00Z',
    checkedAt: '2026-12-05T12:00:00Z',
    facts: { title: 'Sundown Sessions', venue: 'Sundown Rooftop', startsAt: '2026-12-05T20:00:00+03:00', priceKes: 1500 },
    ...over,
  } as StoredSocialPost;
}

function store(rows: StoredSocialPost[]) {
  const calls: { accounts: string[]; since: string; limit: number }[] = [];
  const s: SocialPostStore = {
    async recent(q) {
      calls.push(q);
      return rows;
    },
  };
  return { s, calls };
}

function refresher(opts: { fail?: boolean; cost?: number } = {}) {
  const calls: string[][] = [];
  const r: SocialRefresher = {
    async refresh(accounts) {
      calls.push(accounts);
      if (opts.fail) throw Object.assign(new Error('Meta said no'), { temporary: true });
      return { data: { newPosts: 1 }, costUsd: opts.cost ?? 0.04 };
    },
  };
  return { r, calls };
}

function queue() {
  const items: QueueItem[] = [];
  const q: VerificationQueue = {
    async insert(item) {
      items.push(item);
      return { queueId: `q${items.length}` };
    },
  };
  return { q, items };
}

/** A budget port that writes down every call, in order. `refuse` answers null; `throws` throws on reserve. */
function budget(opts: { refuse?: boolean; throws?: boolean } = {}) {
  const calls: string[] = [];
  const reserved: SpendLine[][] = [];
  const settled: SpendLine[][] = [];
  const recorded: SpendLine[][] = [];
  const b: BudgetPort = {
    async reserve(lines) {
      calls.push('reserve');
      if (opts.throws) throw new Error('budget store down');
      reserved.push(lines);
      return opts.refuse ? null : { day: '2026-12-05', lines };
    },
    async settle(_hold, actual) {
      calls.push('settle');
      settled.push(actual);
    },
    async record(actual) {
      calls.push('record');
      recorded.push(actual);
    },
    async state() {
      return 'ok';
    },
  };
  return { b, calls, reserved, settled, recorded };
}

const CAP = MVP_LIMITS.monthlySpendUsd; // $0.50 a month

/** The real in-memory `UserQuota`, with every call to it written down. */
function usagePort(o: { reserveThrows?: boolean; settleThrows?: boolean; refuse?: boolean } = {}) {
  const quota = new UserQuota(new ManualClock('2026-12-05T14:00:00Z'), NAIROBI, MVP_LIMITS);
  const calls: string[] = [];
  const reserved: number[] = [];
  const settled: number[] = [];
  const u: UsagePort = Object.create(quota) as UsagePort;
  u.reserveSpend = async (userId, meter, usd, cap) => {
    calls.push('reserveSpend');
    if (o.reserveThrows) throw new Error('usage store down');
    if (o.refuse) return null;
    const hold = await quota.reserveSpend(userId, meter, usd, cap);
    if (hold) reserved.push(usd);
    return hold;
  };
  u.settleSpend = async (hold, usd) => {
    calls.push('settleSpend');
    settled.push(usd);
    if (o.settleThrows) throw new Error('usage settle failed');
    await quota.settleSpend(hold, usd);
  };
  return { u, quota, calls, reserved, settled };
}

const CURATED = new Set(['sundown_rooftop_ke', 'banda_supper_club', 'kilimani_comedy', 'mtaa_nights', 'extra_account']);

function build(
  rows: StoredSocialPost[],
  o: {
    settings?: unknown;
    ref?: ReturnType<typeof refresher>;
    q?: ReturnType<typeof queue>;
    optedOut?: string[];
    bud?: ReturnType<typeof budget>;
    usage?: ReturnType<typeof usagePort>;
  } = {},
) {
  const st = store(rows);
  const bud = o.bud ?? budget();
  const usage = o.usage ?? usagePort();
  const tool = new SocialRecent({
    store: st.s,
    settings: () => (o.settings === undefined ? ON : o.settings),
    isCurated: (h) => CURATED.has(h),
    isOptedOut: (h) => (o.optedOut ?? []).includes(h),
    budget: bud.b,
    usage: usage.u,
    monthlyCapUsd: CAP,
    refresher: o.ref?.r,
    queue: o.q?.q,
    now: () => NOW,
  });
  return { tool, st, bud, usage };
}

const ask = (over: Record<string, unknown> = {}) => ({ accounts: ['@Sundown_Rooftop_KE'], window: TONIGHT, requestId: 'req_1', userId: 'user_a', ...over });

afterEach(() => vi.restoreAllMocks());

describe('social_recent: a stored post about tonight', () => {
  it('shows as "Found on Instagram", with its link, post time and facts', async () => {
    const { tool, st } = build([post()]);
    const out = await tool.run(ask());
    expect(out.status).toBe('ok');
    if (out.status !== 'ok') return;
    expect(st.calls).toHaveLength(1);
    expect(st.calls[0]!.accounts).toEqual(['sundown_rooftop_ke']); // the handle is cleaned: no @, lower case
    expect(out.posts).toHaveLength(1);
    const p = out.posts[0]!;
    expect(p.label).toBe('Found on Instagram');
    expect(p.link).toBe('https://www.instagram.com/p/FAKEpost001/');
    expect(p.source).toEqual({ name: 'Instagram', link: 'https://www.instagram.com/p/FAKEpost001/', checkedAt: '2026-12-05T12:00:00Z' });
    expect(p.trust).toBe('Found');
    expect(p.postedAt).toBe('2026-12-05T08:00:00Z');
    expect(p).toMatchObject({ account: 'sundown_rooftop_ke', venue: 'Sundown Rooftop', title: 'Sundown Sessions', startsAt: '2026-12-05T20:00:00+03:00', priceKes: 1500 });
  });

  it('says "Found on Facebook" for a Facebook Page post', async () => {
    const { tool } = build([post({ platform: 'facebook', permalink: 'https://www.facebook.com/banda.supper/posts/9001', account: 'banda_supper_club' })]);
    const out = await tool.run(ask({ accounts: ['banda_supper_club'] }));
    expect(out.status === 'ok' && out.posts[0]!.label).toBe('Found on Facebook');
  });

  it('leaves out a post that is not about the window, or names no start', async () => {
    const rows = [
      post({ id: 'a', permalink: 'https://www.instagram.com/p/FAKEa/', facts: { startsAt: '2026-12-12T20:00:00+03:00' } }), // next week
      post({ id: 'b', permalink: 'https://www.instagram.com/p/FAKEb/', facts: { title: 'Open all week' } }), // no start
      post({ id: 'c', permalink: 'https://www.instagram.com/p/FAKEc/', facts: { startsAt: '2026-12-05T12:00:00+03:00' } }), // 12:00, before tonight
      post({ id: 'd', permalink: 'https://www.instagram.com/p/FAKEd/', facts: { startsAt: '2026-12-06T01:30:00+03:00' } }), // 01:30, still tonight
    ];
    const out = await build(rows).tool.run(ask());
    expect(out.status === 'ok' && out.posts.map((p) => p.id)).toEqual(['d']);
  });

  it('leaves out a post that is too old, or dated in the future', async () => {
    const rows = [
      post({ id: 'old', permalink: 'https://www.instagram.com/p/FAKEold/', postedAt: '2026-10-01T08:00:00Z' }),
      post({ id: 'future', permalink: 'https://www.instagram.com/p/FAKEfut/', postedAt: '2026-12-09T08:00:00Z' }),
    ];
    const out = await build(rows).tool.run(ask());
    expect(out.status === 'ok' && out.posts).toEqual([]);
  });

  it('keeps one post once, however many times the store gives it, and at most the post limit, soonest first', async () => {
    const rows = [
      post({ id: 'late', permalink: 'https://www.instagram.com/p/FAKElate/', facts: { startsAt: '2026-12-05T23:00:00+03:00' } }),
      post({ id: 'early', permalink: 'https://www.instagram.com/p/FAKEearly/', facts: { startsAt: '2026-12-05T18:00:00+03:00' } }),
      post({ id: 'early-again', permalink: 'https://www.instagram.com/p/FAKEearly/', facts: { startsAt: '2026-12-05T18:00:00+03:00' } }),
    ];
    const out = await build(rows, { settings: { ...ON, maxPosts: 2 } }).tool.run(ask());
    expect(out.status === 'ok' && out.posts.map((p) => p.id)).toEqual(['early', 'late']);
  });
});

describe('social_recent: the switch', () => {
  it('is off by default: nothing is read, refreshed or queued', async () => {
    const ref = refresher();
    const q = queue();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { tool, st, bud } = build([post()], { settings: socialRecentSettings(undefined), ref, q });
    const out = await tool.run(ask());
    expect(out).toEqual({ status: 'skipped', reason: 'not_enabled' });
    expect(bud.calls).toHaveLength(0);
    expect(st.calls).toHaveLength(0);
    expect(ref.calls).toHaveLength(0);
    expect(q.items).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['enabled false', { ...SOCIAL_RECENT_DEFAULTS, enabled: false }],
    ['the word "true"', { enabled: 'true' }],
    ['a number', { enabled: 1 }],
    ['a list', []],
    ['a string', 'on'],
    ['null', null],
    ['junk limits', { enabled: true, maxAccounts: -4 }],
  ])('makes no call with %s', async (_name, raw) => {
    const ref = refresher();
    const q = queue();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { tool, st, bud } = build([post()], { settings: raw, ref, q });
    const out = await tool.run(ask());
    expect(out).toEqual({ status: 'skipped', reason: 'not_enabled' });
    expect(bud.calls).toHaveLength(0);
    expect(st.calls).toHaveLength(0);
    expect(ref.calls).toHaveLength(0);
    expect(q.items).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('is read on every call, so turning it on or off needs no release', async () => {
    let on = false;
    const st = store([post()]);
    const tool = new SocialRecent({ store: st.s, settings: () => ({ ...SOCIAL_RECENT_DEFAULTS, enabled: on }), isCurated: (h) => CURATED.has(h), isOptedOut: () => false, budget: budget().b, usage: usagePort().u, monthlyCapUsd: CAP, now: () => NOW });
    expect((await tool.run(ask())).status).toBe('skipped');
    on = true;
    expect((await tool.run(ask())).status).toBe('ok');
    on = false;
    expect((await tool.run(ask())).status).toBe('skipped');
    expect(st.calls).toHaveLength(1);
  });

  it('is one named setting, off in its default', () => {
    expect(SOCIAL_RECENT_SETTING_KEY).toBe('tilly.social_recent');
    expect(SOCIAL_RECENT_DEFAULTS.enabled).toBe(false);
    expect(socialRecentSettings({ enabled: true }).enabled).toBe(true);
    expect(socialRecentSettings({ enabled: true, maxAccounts: 9 }).maxAccounts).toBe(3); // never more than 3, whatever the setting
    expect(socialRecentSettings({ enabled: true, refreshAccounts: 9 }).refreshAccounts).toBe(3);
  });
});

describe('social_recent: never', () => {
  it('returns no caption, no image and no other field of a stored row', async () => {
    const row = post({ caption: 'SECRET CAPTION text', imageUrl: 'https://cdn.example/img.jpg', imageText: 'poster words', author: 'a person' });
    const out = await build([row]).tool.run(ask());
    const s = JSON.stringify(out);
    expect(s).toContain('FAKEpost001');
    expect(s).not.toMatch(/SECRET CAPTION|cdn\.example|poster words|a person|caption|imageUrl|imageText/);
  });

  it('never fetches a page: the Instagram page itself is not opened', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { tool } = build([post()], { ref: refresher(), q: queue() });
    await tool.run(ask());
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does not ask for an account that is not on the curated list (a personal account)', async () => {
    const { tool, st } = build([post({ account: 'some_private_person' })]);
    const out = await tool.run(ask({ accounts: ['some_private_person'] }));
    expect(out).toMatchObject({ status: 'ok', posts: [], leftOut: { not_curated: 1 } });
    expect(st.calls).toHaveLength(0);
  });

  it('does not ask for an opted-out account, and drops its stored posts', async () => {
    const { tool, st } = build([post()], { optedOut: ['sundown_rooftop_ke'] });
    const out = await tool.run(ask());
    expect(out).toMatchObject({ status: 'ok', posts: [], leftOut: { opted_out: 1 } });
    expect(st.calls).toHaveLength(0);
  });

  it('treats an opt-out check that throws, or that was never given, as opted out', async () => {
    const base = { store: store([post()]).s, settings: () => ON, isCurated: (h: string) => CURATED.has(h), budget: budget().b, usage: usagePort().u, monthlyCapUsd: CAP, now: () => NOW };
    const st1 = store([post()]);
    const throwing = new SocialRecent({
      ...base,
      store: st1.s,
      isOptedOut: () => {
        throw new Error('list unreachable');
      },
    });
    expect(await throwing.run(ask())).toMatchObject({ status: 'ok', posts: [], leftOut: { opted_out: 1 } });
    expect(st1.calls).toHaveLength(0);
    const rejecting = new SocialRecent({ ...base, isOptedOut: () => Promise.reject(new Error('down')) });
    expect(await rejecting.run(ask())).toMatchObject({ posts: [], leftOut: { opted_out: 1 } });
    // An untyped caller leaves it out: no account's posts come back.
    const st2 = store([post()]);
    const missing = new SocialRecent({ ...base, store: st2.s } as unknown as ConstructorParameters<typeof SocialRecent>[0]);
    expect(await missing.run(ask())).toMatchObject({ status: 'ok', posts: [], leftOut: { opted_out: 1 } });
    expect(st2.calls).toHaveLength(0);
  });

  it('drops a stored post of an account nobody asked for', async () => {
    const rows = [post({ account: 'banda_supper_club', permalink: 'https://www.instagram.com/p/FAKEother/' })];
    const out = await build(rows).tool.run(ask());
    expect(out.status === 'ok' && out.posts).toEqual([]);
  });

  it.each([
    ['another host', 'https://evil.example/p/FAKEx/'],
    ['a look-alike host', 'https://instagram.com.evil.example/p/FAKEx/'],
    ['plain http', 'http://www.instagram.com/p/FAKEx/'],
    ['a script link', 'javascript:alert(1)'],
    ['a link with sign-in details', 'https://user:pw@www.instagram.com/p/FAKEx/'],
    ['no link', ''],
  ])('drops a stored post whose link is %s', async (_n, link) => {
    const out = await build([post({ permalink: link })]).tool.run(ask());
    expect(out.status === 'ok' && out.posts).toEqual([]);
  });

  it('drops a fact that is not a fact: a link, a phone number or an email in the venue', async () => {
    const rows = [post({ facts: { title: 'Call +254 700 000 000 now', venue: 'see https://x.example or mail a@b.example', startsAt: '2026-12-05T20:00:00+03:00' } })];
    const out = await build(rows).tool.run(ask());
    expect(out.status).toBe('ok');
    if (out.status !== 'ok') return;
    expect(out.posts[0]!.title).toBeUndefined();
    expect(out.posts[0]!.venue).toBeUndefined();
    expect(out.posts[0]!.startsAt).toBe('2026-12-05T20:00:00+03:00');
  });
});

describe('social_recent: the request', () => {
  it('takes at most 3 accounts, the first three that are curated and not repeated', async () => {
    const { tool, st } = build([]);
    const out = await tool.run(ask({ accounts: ['a_unknown', 'banda_supper_club', '@Banda_Supper_Club', 'kilimani_comedy', 'mtaa_nights', 'extra_account'] }));
    expect(st.calls[0]!.accounts).toEqual(['banda_supper_club', 'kilimani_comedy', 'mtaa_nights']);
    expect(out).toMatchObject({ status: 'ok', leftOut: { not_curated: 1, over_limit: 1 } });
  });

  it('refuses a request that is not shaped right: a bad window, no id, or a free-text field', async () => {
    const { tool, st } = build([post()]);
    for (const bad of [
      ask({ window: { start: 'tonight', end: 'later' } }),
      ask({ window: { start: TONIGHT.end, end: TONIGHT.start } }),
      ask({ requestId: '' }),
      ask({ accounts: 'sundown_rooftop_ke' }),
      ask({ text: 'show me what the bar posted' }),
      ask({ accounts: ['not a handle!'] }),
    ]) {
      const out = await tool.run(bad);
      expect(out.status === 'refused' || (out.status === 'ok' && out.posts.length === 0)).toBe(true);
    }
    // The free-text field and the bad window are refused outright; none reached the store with a bad shape.
    expect(st.calls.every((c) => c.accounts.every((a) => /^[a-z0-9._]{1,30}$/.test(a)))).toBe(true);
    expect((await tool.run(ask({ text: 'hello' }))).status).toBe('refused');
    expect((await tool.run(ask({ window: { start: 'x', end: 'y' } }))).status).toBe('refused');
  });
});

describe('social_recent: refresh through the official API', () => {
  it('refreshes at most 3 accounts, then reads the stored copy, and reports the cost', async () => {
    const ref = refresher({ cost: 0.12 });
    const { tool } = build([post()], { ref });
    const out = await tool.run(ask({ accounts: ['sundown_rooftop_ke', 'banda_supper_club', 'kilimani_comedy', 'mtaa_nights'] }));
    expect(ref.calls).toEqual([['sundown_rooftop_ke', 'banda_supper_club', 'kilimani_comedy']]);
    expect(out).toMatchObject({ status: 'ok', refreshed: 3, costUsd: 0.12 });
  });

  it('never refreshes with no refresher built, or when the Ask says not to', async () => {
    const ref = refresher();
    const a = await build([post()]).tool.run(ask());
    expect(a).toMatchObject({ status: 'ok', refreshed: 0, costUsd: 0 });
    await build([post()], { ref }).tool.run(ask({ refresh: false }));
    expect(ref.calls).toHaveLength(0);
  });

  it('answers from the stored copy when the refresh fails', async () => {
    const { tool } = build([post()], { ref: refresher({ fail: true }) });
    const out = await tool.run(ask());
    expect(out).toMatchObject({ status: 'ok', refreshed: 0, refreshFailed: true, costUsd: 0 });
    expect(out.status === 'ok' && out.posts).toHaveLength(1);
  });

  it('does not refresh when no account is left to ask about', async () => {
    const ref = refresher();
    const { tool, bud } = build([post()], { ref });
    await tool.run(ask({ accounts: ['some_private_person'] }));
    expect(ref.calls).toHaveLength(0);
    expect(bud.calls).toEqual([]); // nothing to refresh: nothing reserved
  });

  it('reserves the social line first, then refreshes, then settles with the real cost', async () => {
    const order: string[] = [];
    const bud = budget();
    const origReserve = bud.b.reserve.bind(bud.b);
    bud.b.reserve = async (l) => (order.push('reserve'), origReserve(l));
    const origSettle = bud.b.settle.bind(bud.b);
    bud.b.settle = async (h, a) => (order.push('settle'), origSettle(h, a));
    const ref = refresher({ cost: 0.07 });
    const inner = ref.r.refresh.bind(ref.r);
    ref.r.refresh = async (a) => (order.push('refresh'), inner(a));
    const { tool } = build([post()], { ref, bud });
    const out = await tool.run(ask({ accounts: ['sundown_rooftop_ke', 'banda_supper_club'] }));
    expect(order).toEqual(['reserve', 'refresh', 'settle']);
    expect(bud.reserved).toEqual([[{ service: 'social', usd: 2 * SOCIAL_REFRESH_USD_PER_ACCOUNT }]]);
    expect(bud.settled).toEqual([[{ service: 'social', usd: 0.07 }]]);
    expect(out).toMatchObject({ status: 'ok', refreshed: 2, costUsd: 0.07 });
  });

  it('answers "skipped: budget" and makes no refresh call when the social line is tripped or refused', async () => {
    const ref = refresher();
    const q = queue();
    const { tool, st, bud } = build([post()], { ref, q, bud: budget({ refuse: true }) });
    const out = await tool.run(ask());
    expect(out).toEqual({ status: 'skipped', reason: 'budget' });
    expect(bud.calls).toEqual(['reserve']);
    expect(ref.calls).toHaveLength(0);
    expect(st.calls).toHaveLength(0);
    expect(q.items).toHaveLength(0);
  });

  it('makes no refresh when the budget port throws', async () => {
    const ref = refresher();
    const { tool, bud } = build([post()], { ref, bud: budget({ throws: true }) });
    const out = await tool.run(ask());
    expect(ref.calls).toHaveLength(0);
    expect(bud.settled).toHaveLength(0);
    expect(out).toEqual({ status: 'skipped', reason: 'budget' });
  });

  it('still books the spend when the refresh fails: the reserved amount, or the cost the error carries; and answers from the stored copy', async () => {
    const a = build([post()], { ref: refresher({ fail: true }) });
    const outA = await a.tool.run(ask());
    expect(a.bud.calls).toEqual(['reserve', 'settle']);
    expect(a.bud.settled).toEqual([[{ service: 'social', usd: SOCIAL_REFRESH_USD_PER_ACCOUNT }]]);
    expect(outA).toMatchObject({ status: 'ok', refreshFailed: true });
    expect(outA.status === 'ok' && outA.posts).toHaveLength(1);

    const r: SocialRefresher = {
      async refresh() {
        throw Object.assign(new Error('Meta said no'), { costUsd: 0.01 });
      },
    };
    const b = build([post()], {});
    const tool = new SocialRecent({ store: store([post()]).s, settings: () => ON, isCurated: (h) => CURATED.has(h), isOptedOut: () => false, budget: b.bud.b, usage: b.usage.u, monthlyCapUsd: CAP, refresher: r, now: () => NOW });
    await tool.run(ask());
    expect(b.bud.settled).toEqual([[{ service: 'social', usd: 0.01 }]]);
  });

  it('reserves nothing with no refresher, or when the Ask says not to refresh', async () => {
    const a = build([post()]);
    await a.tool.run(ask());
    const b = build([post()], { ref: refresher() });
    await b.tool.run(ask({ refresh: false }));
    expect(a.bud.calls).toEqual([]);
    expect(b.bud.calls).toEqual([]);
  });
});

const THREE = ['sundown_rooftop_ke', 'banda_supper_club', 'kilimani_comedy'];
const RESERVED = SOCIAL_REFRESH_USD_PER_ACCOUNT; // one account

describe("social_recent: a refresh is booked on the person's month too", () => {
  it('a person at their monthly cap gets "skipped: budget": no company reserve, no refresh', async () => {
    const usage = usagePort();
    usage.quota.setMonthSpent('user_a', CAP);
    const ref = refresher();
    const { tool, bud, st } = build([post()], { ref, usage });
    expect(await tool.run(ask())).toEqual({ status: 'skipped', reason: 'budget' });
    expect(usage.calls).toEqual(['reserveSpend']);
    expect(bud.calls).toEqual([]);
    expect(ref.calls).toHaveLength(0);
    expect(st.calls).toHaveLength(0);
  });

  it('one person asking again and again never spends over the cap (real UserQuota)', async () => {
    const usage = usagePort();
    const ref = refresher({ cost: 3 * SOCIAL_REFRESH_USD_PER_ACCOUNT });
    const { tool } = build([post()], { ref, usage });
    let skipped = 0;
    for (let i = 0; i < 20; i++) {
      const out = await tool.run(ask({ accounts: THREE, requestId: `req_${i}` }));
      if (out.status === 'skipped') skipped++;
    }
    expect(usage.quota.monthSpent('user_a')).toBeLessThanOrEqual(CAP + 1e-9);
    expect(ref.calls).toHaveLength(4); // 4 x $0.12 = $0.48; the fifth would pass $0.50
    expect(skipped).toBe(16);
    // Another person's month is their own.
    expect((await tool.run(ask({ userId: 'user_b' }))).status).toBe('ok');
    expect(ref.calls).toHaveLength(5);
  });

  it('a person reserve that throws gives "skipped: budget" and no refresh', async () => {
    const usage = usagePort({ reserveThrows: true });
    const ref = refresher();
    const { tool, bud } = build([post()], { ref, usage });
    expect(await tool.run(ask())).toEqual({ status: 'skipped', reason: 'budget' });
    expect(bud.calls).toEqual([]);
    expect(ref.calls).toHaveLength(0);
  });

  it('reserves the person first, then the company', async () => {
    const order: string[] = [];
    const usage = usagePort();
    const bud = budget();
    const ur = usage.u.reserveSpend.bind(usage.u);
    usage.u.reserveSpend = async (...a) => (order.push('person'), ur(...a));
    const br = bud.b.reserve.bind(bud.b);
    bud.b.reserve = async (l) => (order.push('company'), br(l));
    await build([post()], { ref: refresher(), usage, bud }).tool.run(ask());
    expect(order).toEqual(['person', 'company']);
    expect(usage.reserved).toEqual([RESERVED]);
  });

  it('a company refusal releases the person hold, and no refresh runs', async () => {
    const usage = usagePort();
    const ref = refresher();
    const { tool } = build([post()], { ref, usage, bud: budget({ refuse: true }) });
    expect(await tool.run(ask())).toEqual({ status: 'skipped', reason: 'budget' });
    expect(usage.settled).toEqual([0]);
    expect(usage.quota.monthSpent('user_a')).toBe(0);
    expect(ref.calls).toHaveLength(0);
  });

  it('a company reserve that throws releases the person hold, and no refresh runs', async () => {
    const usage = usagePort();
    const ref = refresher();
    const { tool } = build([post()], { ref, usage, bud: budget({ throws: true }) });
    expect(await tool.run(ask())).toEqual({ status: 'skipped', reason: 'budget' });
    expect(usage.settled).toEqual([0]);
    expect(usage.quota.monthSpent('user_a')).toBe(0);
    expect(ref.calls).toHaveLength(0);
  });

  it('on success both books are settled with the same amount', async () => {
    const usage = usagePort();
    const { tool, bud } = build([post()], { ref: refresher({ cost: 0.03 }), usage });
    const out = await tool.run(ask());
    expect(out).toMatchObject({ status: 'ok', costUsd: 0.03 });
    expect(bud.settled).toEqual([[{ service: 'social', usd: 0.03 }]]);
    expect(usage.settled).toEqual([0.03]);
    expect(usage.quota.monthSpent('user_a')).toBeCloseTo(0.03);
  });

  it('on a failed refresh both books are settled with the same amount, with and without a cost on the error', async () => {
    const a = build([post()], { ref: refresher({ fail: true }) });
    await a.tool.run(ask());
    expect(a.bud.settled).toEqual([[{ service: 'social', usd: RESERVED }]]);
    expect(a.usage.settled).toEqual([RESERVED]);

    const r: SocialRefresher = {
      async refresh() {
        throw Object.assign(new Error('Meta said no'), { costUsd: 0.01 });
      },
    };
    const b = build([post()], {});
    const tool = new SocialRecent({ store: store([post()]).s, settings: () => ON, isCurated: (h) => CURATED.has(h), isOptedOut: () => false, budget: b.bud.b, usage: b.usage.u, monthlyCapUsd: CAP, refresher: r, now: () => NOW });
    await tool.run(ask());
    expect(b.bud.settled).toEqual([[{ service: 'social', usd: 0.01 }]]);
    expect(b.usage.settled).toEqual([0.01]);
  });

  it.each([['NaN', Number.NaN], ['undefined', undefined], ['a negative number', -1]])('a success cost of %s books the reserved amount in both', async (_n, cost) => {
    const ref = refresher();
    ref.r.refresh = async () => ({ data: { newPosts: 1 }, costUsd: cost as number });
    const { tool, bud, usage } = build([post()], { ref, usage: usagePort() });
    const out = await tool.run(ask());
    expect(bud.settled).toEqual([[{ service: 'social', usd: RESERVED }]]);
    expect(usage.settled).toEqual([RESERVED]);
    expect(usage.quota.monthSpent('user_a')).toBeCloseTo(RESERVED);
    expect(out).toMatchObject({ status: 'ok', costUsd: RESERVED });
  });

  it('a person settle that throws keeps the answer, and the company is still settled', async () => {
    const usage = usagePort({ settleThrows: true });
    const { tool, bud } = build([post()], { ref: refresher(), usage });
    const out = await tool.run(ask());
    expect(out.status === 'ok' && out.posts).toHaveLength(1);
    expect(bud.settled).toHaveLength(1);
  });

  it('a company settle that throws keeps the answer, and the person is still settled', async () => {
    const usage = usagePort();
    const bud = budget();
    bud.b.settle = async () => {
      throw new Error('ledger down');
    };
    const { tool } = build([post()], { ref: refresher(), usage, bud });
    const out = await tool.run(ask());
    expect(out.status === 'ok' && out.posts).toHaveLength(1);
    expect(usage.settled).toHaveLength(1);
  });

  it('never touches the person usage with the switch off, refresh: false, or no refresher', async () => {
    const off = build([post()], { ref: refresher(), settings: { ...ON, enabled: false } });
    await off.tool.run(ask());
    const noRefresh = build([post()], { ref: refresher() });
    await noRefresh.tool.run(ask({ refresh: false }));
    const noRefresher = build([post()]);
    await noRefresher.tool.run(ask());
    expect(off.usage.calls).toEqual([]);
    expect(noRefresh.usage.calls).toEqual([]);
    expect(noRefresher.usage.calls).toEqual([]);
  });

  it('refuses a request with no userId', async () => {
    const { tool } = build([post()], { ref: refresher() });
    expect((await tool.run(ask({ userId: undefined }))).status).toBe('refused');
  });
});

describe('social_recent: facts to the queue', () => {
  it('sends each fact to queue_find as a find, with its link and the request id', async () => {
    const q = queue();
    const out = await build([post()], { q }).tool.run(ask());
    expect(out.status).toBe('ok');
    expect(q.items).toHaveLength(1);
    expect(q.items[0]).toMatchObject({
      kind: 'event',
      name: 'Sundown Sessions',
      foundBy: 'req_1',
      sources: [{ url: 'https://www.instagram.com/p/FAKEpost001/', seenAt: '2026-12-05T12:00:00Z' }],
      fields: { startsAt: '2026-12-05T20:00:00+03:00', priceKes: 1500, venue: 'Sundown Rooftop', instagram: 'sundown_rooftop_ke' },
    });
    expect(JSON.stringify(q.items)).not.toMatch(/caption/);
  });

  it('still answers when the queue is down', async () => {
    const q: VerificationQueue = {
      async insert() {
        throw new Error('queue down');
      },
    };
    const st = store([post()]);
    const tool = new SocialRecent({ store: st.s, settings: () => ON, isCurated: (h) => CURATED.has(h), isOptedOut: () => false, budget: budget().b, usage: usagePort().u, monthlyCapUsd: CAP, queue: q, now: () => NOW });
    const out = await tool.run(ask());
    expect(out.status === 'ok' && out.posts).toHaveLength(1);
  });
});
