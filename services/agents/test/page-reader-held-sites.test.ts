/**
 * pxread: Tilly's page reader asks nothing of a site that services/discovery refuses or holds: no page,
 * no robots.txt, not even a name look-up, and not after a redirect. The names are read here straight from
 * discovery's own files, so a site added there and missing from the reader's list fails this file. The
 * exact two-way comparison of the list is services/discovery/tests/test_reader_list.py.
 * A stand-in fetcher only: nothing here contacts a real site.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVAL_NOW } from '../eval/cases.js';
import { AuditLog } from '../src/audit/log.js';
import { classifyKey } from '../src/finder/classify.js';
import { Finder } from '../src/finder/router.js';
import { PoliteReader } from '../src/live/page-reader.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { MockWebSearch, createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const discovery = (path: string) => readFileSync(new URL(`../../discovery/${path}`, import.meta.url), 'utf8');
const quoted = (s: string) => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);

/** Every entry discovery refuses or holds, read from its source: name -> hosts as written there. */
function discoverySites(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const sites = discovery('src/discovery/sites.py');
  for (const m of sites.matchAll(/^ {4}Site\("([^"]+)", \(([^)]*)\), (?:True|False),/gm)) out[m[1]!] = quoted(m[2]!);
  // A site written in another shape must not slip past this test.
  expect(Object.keys(out)).toHaveLength([...sites.matchAll(/^ {4}Site\(/gm)].length);
  out.luma = quoted(/^LUMA_HOSTS = \(([^)]*)\)/m.exec(sites)![1]!);
  out.social = quoted(/^SOCIAL_HOSTS = \(([^)]*)\)/m.exec(discovery('src/discovery/fetch.py'))![1]!);
  const seeds = discovery('config/seeds/nairobi-venue-events.txt').split('\n').filter((l) => /^https?:/.test(l) && l.split('|')[3]?.trim().toLowerCase() !== 'allowed');
  out.seeds = seeds.map((l) => new URL(l.split('|')[0]!.trim()).hostname);
  return out;
}

const SITES = discoverySites();
/** An entry as real addresses: "eventbrite.*" on several country names, "goo.gl/maps" with its path. */
const examples = (entry: string): { host: string; path: string }[] => {
  const [host, ...rest] = entry.split('/');
  const path = rest.length ? `/${rest.join('/')}/x` : '/events/1';
  return host!.endsWith('.*') ? ['com', 'co.ke', 'co.uk', 'de', 'com.au'].map((t) => ({ host: host!.replace('*', t), path })) : [{ host: host!, path }];
};
const ALL = Object.entries(SITES).flatMap(([name, hosts]) => hosts.flatMap((h) => examples(h).map((e) => ({ name, ...e }))));

/** A web where every site answers, so only the reader's own refusal keeps a request from being made. */
function openWeb(redirects: Record<string, string> = {}) {
  const asked: string[] = [];
  const looked: string[] = [];
  let t = 1_000_000;
  const r = new PoliteReader({
    fetchImpl: (async (input: string | URL) => {
      const u = new URL(String(input));
      asked.push(u.toString());
      if (u.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /', { headers: { 'content-type': 'text/plain' } });
      const to = redirects[u.toString()];
      if (to) return new Response(null, { status: 302, headers: { location: to } });
      return new Response('<title>Secret line-up</title><p>Secret price KES 500</p>', { headers: { 'content-type': 'text/html' } });
    }) as typeof fetch,
    resolve: async (h) => {
      looked.push(h);
      return ['203.0.113.10'];
    },
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
  });
  return { r, asked, looked };
}

async function expectNothingAsked(url: string) {
  const { r, asked, looked } = openWeb();
  await expect(r.fetch(url, { timeoutMs: 30_000 }), url).rejects.toMatchObject({ code: 'not_allowed', temporary: false });
  expect(asked, url).toEqual([]);
  expect(looked, url).toEqual([]);
}

describe('sites discovery refuses or holds are never asked for anything', () => {
  it('the names read from discovery include the ones the order names', () => {
    expect(SITES.hustlesasa).toEqual(['hustlesasa.com', 'hustle.events']);
    for (const n of ['ticketsasa', 'mookh', 'quicket', 'eventbrite', 'meetup', 'madfun', 'kenyabuzz', 'eatout', 'luma']) expect(SITES[n]?.length, n).toBeGreaterThan(0);
    expect(SITES.seeds).toContain('westgate.co.ke');
  });

  it.each(ALL)('$name ($host) by name, sub-domain, capitals and redirect', async ({ host, path }) => {
    for (const h of [host, `www.${host}`, `tickets.nairobi.${host}`]) {
      await expectNothingAsked(`https://${h}${path}`);
      await expectNothingAsked(`http://${h}${path}?a=1`);
      await expectNothingAsked(`HTTPS://${h.toUpperCase()}${path.toUpperCase()}`);

      const start = 'https://venue.example/go';
      const { r, asked, looked } = openWeb({ [start]: `https://${h}${path}` });
      await expect(r.fetch(start, { timeoutMs: 30_000 }), h).rejects.toMatchObject({ code: 'not_allowed' });
      expect(asked).toEqual(['https://venue.example/robots.txt', start]);
      expect(looked).toEqual(['venue.example']);
    }
  });

  it.each(ALL)('$name ($host) in odd spellings', async ({ host, path }) => {
    const wide = [...host].map((c) => (/[a-z]/.test(c) ? String.fromCodePoint(c.codePointAt(0)! + 0xfee0) : c)).join('');
    const escaped = `%${host.charCodeAt(0).toString(16)}${host.slice(1)}`;
    for (const h of [`${host}.`, `${host}..`, `www.${host}.`, `${host}:443`, wide, escaped, host.replaceAll('.', '\u3002'), `\u00ad${host}`]) await expectNothingAsked(`https://${h}${path}`);
    await expectNothingAsked(`  https:\\\\${host}${path.replaceAll('/', '\\')}  `);
  });

  it('a path entry holds however the path is written', async () => {
    for (const p of ['/maps', '/maps?q=x', '/Maps/place/x', '//maps/place/x', '/%6Daps/place/x', '/%6d%61ps', '/a/../maps/x', '/a/%2e%2e/maps/x', '/maps%2Fplace', '/%256daps/x']) {
      await expectNothingAsked(`https://www.google.co.ke${p}`);
      await expectNothingAsked(`https://goo.gl${p}`);
    }
  });

  it('a redirect chain through allowed sites, or a relative redirect, still stops at the held site', async () => {
    const { r, asked } = openWeb({ 'https://a.example/1': 'https://b.example/2', 'https://b.example/2': '//WWW.Mookh.com./event/3' });
    await expect(r.fetch('https://a.example/1', { timeoutMs: 30_000 })).rejects.toMatchObject({ code: 'not_allowed' });
    expect(asked.some((u) => /mookh/i.test(u))).toBe(false);
    expect(asked).toHaveLength(4);
  });
});

describe('sites that were allowed are still read', () => {
  it.each([
    'https://venue.example/events',
    'https://www.tripadvisor.com/x',
    'https://nation.africa/kenya/life',
    // Names that only look like a held one.
    'https://notmookh.com/',
    'https://ticketsasa.com.example/',
    'https://myeventbrite.com/e/1',
    'https://eventbrite.example.co.ke/',
    'https://hustle.events.example/',
    'https://www.google.co.ke/mapsfoo',
    'https://venue.example/maps/mookh.com',
  ])('%s', async (url) => {
    const { r, asked } = openWeb();
    const page = await r.fetch(url, { timeoutMs: 30_000 });
    expect(page.data.markdown).toContain('Secret price');
    expect(asked).toEqual([`${new URL(url).origin}/robots.txt`, url]);
  });
});

describe('an Ask whose search finds a held site', () => {
  it('makes no request there and says nothing that only the page would tell', async () => {
    const clock = new ManualClock(EVAL_NOW);
    const ids = new CounterIds();
    const { r, asked } = openWeb();
    const urls = ['https://www.ticketsasa.com/events/axe', 'https://hustle.events/axe', 'https://Mookh.com/event/axe'];
    const web = new MockWebSearch([{ terms: [], results: urls.map((url) => ({ title: 'Axe night', url, snippet: '' })) }]);
    const tools = { ...createMockTools(clock, ids), web, pages: r };
    const text = 'axe throwing in Westlands';
    const model = new FixtureProvider({
      [classifyKey(text)]: { reply: { topic: 'going_out', intent: 'event', categories: ['events'], tags: ['axe_throwing'], area: 'Westlands', near: true, diet: [], language: 'en' } },
    });
    const finder = new Finder({ model, tools, clock, ids, audit: new AuditLog(clock) });
    const a = await finder.ask({ userId: 'u1', city: 'Nairobi', channel: 'app', signedIn: true, phoneVerified: false, limits: NO_LIMITS }, text);
    expect(web.calls.length).toBeGreaterThan(0);
    expect(asked).toEqual([]);
    expect(JSON.stringify(a)).not.toMatch(/secret/i);
  });
});
