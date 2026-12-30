/**
 * pxread1: a page is read at most once an hour, also when a person asks. The table of every way Tilly's reader
 * comes to a partner's page, each measured; services/discovery/tests/test_page_reads.py has the same table for
 * the other jobs, and apps/api/src/modules/ask/test/page-reads.test.ts shows that they share one limit.
 * Made-up pages from a stand-in fetcher only.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { classifyKey } from '../src/finder/classify.js';
import { Finder } from '../src/finder/router.js';
import { COPY } from '../src/guardrails/topic.js';
import { optedOut, type OptOutRule } from '../src/live/opt-out.js';
import { PoliteReader, type PageReaderOptions } from '../src/live/page-reader.js';
import { ANSWERED, ASKED, MemoryPageReads, PAGE_PREFIX, READ_GAP_MS, pageKey, pastedAddress, pathKey, restHost, type PageReadRows } from '../src/live/page-reads.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { MockWebSearch, createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const SHARED = JSON.parse(readFileSync(new URL('../../discovery/tests/fixtures/page_reads.json', import.meta.url), 'utf8')) as {
  gap_minutes: number; prefix: string; asked: string; answered: string; keys: [string, string][];
  pasted: [string, string, string][]; hosts: [string, string][];
};
const PAGE = 'https://partner.example/events/night';
const MIN = 60_000;
const START = Date.parse('2026-12-10T10:00:00Z');

type Answer = { status?: number; to?: string; down?: boolean };

/** One made-up web and one clock; `reader()` is a process started afresh on the shared rows. */
function world(pages: Record<string, Answer> = {}, rows: PageReadRows = new MemoryPageReads()) {
  const w = {
    at: START,
    asked: [] as { url: string; at: number }[],
    optOuts: [] as OptOutRule[],
    robots: 'User-agent: *\nAllow: /',
    rows,
    reader: (more: Partial<PageReaderOptions> = {}) =>
      new PoliteReader({
        reads: w.rows,
        minIntervalMs: 0,
        now: () => w.at,
        sleep: async () => undefined,
        resolve: async () => ['93.184.216.34'],
        isOptedOut: (host, url) => optedOut(w.optOuts, host, url),
        fetchImpl: (async (input: string | URL) => {
          const url = String(input);
          w.asked.push({ url, at: w.at });
          if (url.endsWith('/robots.txt')) return new Response(url.includes('partner.example') ? w.robots : '', { headers: { 'content-type': 'text/plain' } });
          const a = pages[url] ?? {};
          if (a.down) throw new Error('timed out');
          if (a.to) return new Response(null, { status: 302, headers: { location: a.to } });
          return new Response('<title>Marula Night</title><p>Doors at seven</p>', { status: a.status ?? 200, headers: { 'content-type': 'text/html' } });
        }) as typeof fetch,
        ...more,
      }),
    readsOf: (url = PAGE) => w.asked.filter((a) => pageKey(a.url) === pageKey(url)).map((a) => a.at),
  };
  return w;
}
type World = ReturnType<typeof world>;
const ask = (r: PoliteReader, url = PAGE) => r.fetch(url, { timeoutMs: 5_000 }).then(() => 'read', (e: { code: string }) => e.code);

/** way -> [the made-up web, how the page is asked for]. `one` is a reader that lives on, as in the API. */
const WAYS: Record<string, [Record<string, Answer>, (w: World, one: PoliteReader) => Promise<unknown>]> = {
  'a person asks, again and again': [{}, (_w, one) => ask(one)],
  'another process asks': [{}, (w) => ask(w.reader())],
  'two people ask at once': [{}, (_w, one) => Promise.all([ask(one), ask(one)])],
  'two processes ask at once': [{}, (w) => Promise.all([ask(w.reader()), ask(w.reader())])],
  'a page that fails, tried again': [{ [PAGE]: { down: true } }, (_w, one) => ask(one)],
  'a page that answers with an error': [{ [PAGE]: { status: 500 } }, (_w, one) => ask(one)],
  'a forward from another address': [
    { 'https://short.example/1': { to: PAGE }, 'https://short.example/2': { to: PAGE } },
    async (_w, one) => [await ask(one, 'https://short.example/1'), await ask(one, 'https://short.example/2')],
  ],
  'the same page in other spellings': [
    {},
    async (_w, one) => { for (const u of [`${PAGE}/`, `${PAGE}?utm_source=x`, 'https://www.partner.example/events/night', `${PAGE}?lang=sw`]) await ask(one, u); },
  ],
};

describe('the shortest time between two reads of one page is an hour', () => {
  for (const [way, [pages, read]] of Object.entries(WAYS)) {
    it(way, async () => {
      const w = world(pages);
      const one = w.reader();
      for (let i = 0; i < 30; i++) {
        await read(w, one);
        w.at += 5 * MIN;
      }
      const times = w.readsOf();
      expect(times.length).toBeGreaterThanOrEqual(2);
      expect(Math.min(...times.slice(1).map((t, i) => t - times[i]!))).toBe(READ_GAP_MS);
    });
  }

  it('http to https on one page is one read, and a page that forwards to itself is asked once', async () => {
    const w = world({ 'http://partner.example/events/night': { to: PAGE }, 'https://partner.example/loop': { to: 'https://partner.example/loop' } });
    expect(await ask(w.reader(), 'http://partner.example/events/night')).toBe('read');
    expect(await ask(w.reader(), 'https://partner.example/loop')).toBe('http');
    expect(w.readsOf('https://partner.example/loop')).toHaveLength(1);
  });
});

describe('who asks sooner', () => {
  it('is told when the page was read and when it may be read again', async () => {
    const w = world();
    await ask(w.reader());
    w.at += 40 * MIN;
    await expect(w.reader().fetch(PAGE, { timeoutMs: 5_000 })).rejects.toMatchObject({
      code: 'read_recently', temporary: true, message: 'partner.example/events/night: read 40 min ago; not looked up again before 11:00 UTC',
    });
  });

  it('does not hold up the next page of the same site', async () => {
    const w = world();
    await ask(w.reader());
    const waits: number[] = [];
    const r = w.reader({ minIntervalMs: 5_000, sleep: async (ms) => void waits.push(ms) });
    expect(await ask(r)).toBe('read_recently');
    // The first page was never asked for, so the second need not wait for it.
    expect(await ask(r, 'https://partner.example/events/other')).toBe('read');
    expect(waits).toEqual([]);
  });

  it('reads nothing when nobody can say when the page was last read', async () => {
    const w = world({}, Object.assign(new MemoryPageReads(), { take: async () => { throw new Error('database away'); } }));
    expect(await ask(w.reader())).toBe('network');
    expect(w.readsOf()).toEqual([]);
  });
});

describe('a no holds for every way', () => {
  const NOES: Record<string, (w: World) => void> = {
    'the whole site opted out': (w) => (w.optOuts = [{ scope: 'domain', value: 'partner.example' }]),
    'the page opted out': (w) => (w.optOuts = [{ scope: 'url', value: PAGE }]),
    'robots.txt says no to all': (w) => (w.robots = 'User-agent: *\nDisallow: /events/'),
    'robots.txt says no to our reader': (w) => (w.robots = 'User-agent: PlansyReader\nDisallow: /\n\nUser-agent: *\nAllow: /'),
  };
  for (const [no, set] of Object.entries(NOES)) {
    for (const [way, [pages, read]] of Object.entries(WAYS)) {
      it(`${no}: ${way}`, async () => {
        const w = world(pages);
        set(w);
        const one = w.reader();
        for (let i = 0; i < 2; i++) {
          await read(w, one);
          w.at += 61 * MIN;
        }
        expect(w.asked.filter((a) => a.url.includes('partner.example/events'))).toEqual([]);
      });
    }
  }
});

describe('the finder', () => {
  async function run(readBefore: boolean) {
    const w = world();
    w.at = Date.parse(EVAL_NOW);
    if (readBefore) await ask(w.reader());
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const web = new MockWebSearch([{ terms: [], results: [{ title: 'Axe night', url: PAGE, snippet: '' }] }]);
    const text = 'axe throwing in Westlands';
    const model = new FixtureProvider({
      [classifyKey(text)]: { reply: { topic: 'going_out', intent: 'event', categories: ['events'], tags: ['axe_throwing'], area: 'Westlands', near: true, diet: [], language: 'en' } },
      [`extract:${PAGE}`]: { reply: { items: [] } },
    });
    const finder = new Finder({ model, tools: { ...createMockTools(clock, ids), web, pages: w.reader() }, clock, ids, audit: new AuditLog(clock) });
    const a = await finder.ask({ userId: 'u1', city: 'Nairobi', channel: 'app', signedIn: true, phoneVerified: false, limits: NO_LIMITS }, text);
    return { w, said: JSON.stringify(a) };
  }

  it('says that a page was not looked up again, and does not call the site slow', async () => {
    const { w, said } = await run(true);
    expect(w.readsOf()).toHaveLength(1); // the read of the other job
    expect(said).toContain(COPY.readRecently);
    expect(said).not.toContain(COPY.sourcesSlow);
  });

  it('says nothing of the kind when it read the page itself', async () => {
    const { w, said } = await run(false);
    expect(w.readsOf()).toHaveLength(1);
    expect(said).not.toContain(COPY.readRecently);
  });
});

describe('the rows shared with discovery', () => {
  it('have the same key, words and hour', () => {
    expect([READ_GAP_MS, PAGE_PREFIX, ASKED, ANSWERED]).toEqual([SHARED.gap_minutes * MIN, SHARED.prefix, SHARED.asked, SHARED.answered]);
    expect(SHARED.keys.map(([url]) => pageKey(url))).toEqual(SHARED.keys.map(([, key]) => key));
  });

  it('count a pasted link by its path and what is known to name a page', () => {
    expect(SHARED.pasted.map(([url]) => [url, pastedAddress(url), pathKey(url)])).toEqual(SHARED.pasted);
  });

  it('name a resting host as discovery does', () => {
    expect(SHARED.hosts.map(([url]) => restHost(new URL(url).hostname))).toEqual(SHARED.hosts.map(([, host]) => host));
  });
});

describe('a link that a person pasted', () => {
  const paste = (r: PoliteReader, url: string) => r.fetch(url, { timeoutMs: 5_000, pasted: true }).then(() => 'read', (e: { code: string }) => e.code);
  const SAME = SHARED.pasted.filter(([, address]) => address === 'partner.example/events/night').map(([url]) => url);

  it('is one page whatever is added to its address', async () => {
    const w = world();
    const said: string[] = [];
    for (const url of SAME) said.push(await paste(w.reader(), url));
    expect(said).toEqual(['read', ...SAME.slice(1).map(() => 'read_recently')]);
    expect(w.asked.filter((a) => !a.url.endsWith('/robots.txt'))).toHaveLength(1);
  });

  it('with a parameter that names a page is that page', async () => {
    const w = world();
    expect(await paste(w.reader(), `${PAGE}?id=7&x=1`)).toBe('read');
    expect(await paste(w.reader(), `${PAGE}?id=8`)).toBe('read');
    expect(await paste(w.reader(), `${PAGE}?x=2&id=7`)).toBe('read_recently');
  });

  it('is not read when another job read something at that path, and holds up that job for the page itself', async () => {
    const w = world();
    expect(await ask(w.reader(), `${PAGE}?page=2`)).toBe('read');
    expect(await paste(w.reader(), `${PAGE}?x=1`)).toBe('read_recently');
    w.at += 60 * MIN;
    expect(await paste(w.reader(), `${PAGE}?x=1`)).toBe('read');
    expect(await ask(w.reader(), PAGE)).toBe('read_recently');
  });

  it('that was not pasted keeps its own pages apart', async () => {
    const w = world();
    expect([await ask(w.reader(), `${PAGE}?page=2`), await ask(w.reader(), `${PAGE}?page=3`)]).toEqual(['read', 'read']);
  });
});

describe('a site that refused us', () => {
  it('is not asked by a reader started afresh, for a day, in any spelling', async () => {
    const w = world({ [PAGE]: { status: 429 } });
    expect(await ask(w.reader())).toBe('blocked');
    const before = w.asked.length;
    w.at += 23 * 60 * MIN;
    expect(await ask(w.reader(), 'https://www.partner.example/events/other')).toBe('blocked');
    expect(w.asked).toHaveLength(before); // not even its robots.txt
    w.at += 61 * MIN;
    expect(await ask(w.reader(), 'https://partner.example/events/other')).toBe('read');
  });

  it('is not asked when it refused discovery', async () => {
    const w = world();
    await w.rows.rest('partner.example', 'HTTP 403', new Date(START + 60 * MIN));
    expect(await ask(w.reader())).toBe('blocked');
    expect(w.asked).toEqual([]);
  });

  it('on its robots.txt has refused us too', async () => {
    const w = world();
    const r = w.reader({ fetchImpl: (async () => new Response('', { status: 429 })) as typeof fetch });
    expect(await ask(r)).toBe('not_allowed');
    expect(await w.rows.restsUntil('partner.example', new Date(w.at))).toEqual(new Date(START + 24 * 60 * MIN));
  });

  it('is not asked when nobody can say whether it did', async () => {
    const w = world({}, Object.assign(new MemoryPageReads(), { restsUntil: async () => { throw new Error('database away'); } }));
    expect(await ask(w.reader())).toBe('network');
    expect(w.asked).toEqual([]);
  });
});

it('Tilly says only that pages were asked for, and where the age stands', () => {
  // A page that failed was asked for, but nobody read it.
  expect(COPY.readRecently).toBe('Some pages were asked for less than an hour ago, so we did not look again. Each option shows when it was last checked.');
});
