/** Opt-outs as staff type them, against the address the page reader is about to fetch. Stand-in web only. */
import { describe, expect, it } from 'vitest';
import { liveFromEnv } from '../src/live/config.js';
import { optedOut, type OptOutRule } from '../src/live/opt-out.js';
import { PoliteReader } from '../src/live/page-reader.js';

function reader(rules: OptOutRule[]) {
  const seen: string[] = [];
  let t = 1_000_000;
  const r = new PoliteReader({
    isOptedOut: (host, url) => optedOut(rules, host, url),
    fetchImpl: (async (u: string | URL) => {
      seen.push(String(u));
      return new Response(String(u).endsWith('/robots.txt') ? '' : '<p>page</p>', { headers: { 'content-type': String(u).endsWith('/robots.txt') ? 'text/plain' : 'text/html' } });
    }) as typeof fetch,
    resolve: async () => ['203.0.113.10'],
    now: () => t,
    sleep: async (ms) => void (t += ms),
  });
  return { r, seen };
}

const SAME: [OptOutRule['scope'], string, string][] = [
  ['url', 'https://p1.example/a\\b', 'https://p1.example/a\\b'],
  ['url', 'https://p1.example/a\\b', 'https://p1.example/a%5Cb/menu'],
  ['url', 'https://p2.example/café', 'https://p2.example/café'],
  ['url', 'https://p2.example/cafe\u0301', 'https://p2.example/caf%c3%a9/menu'],
  ['url', 'https://p2.example/café', 'https://p2.example/caf%E9'],
  ['url', 'https://p3.example/my bar', 'https://p3.example/my bar'],
  ['url', 'https://p4.example/a|b[1]{2}', 'https://p4.example/a|b[1]{2}'],
  ['url', 'https://p5.example/joe\'s"bar"', 'https://p5.example/joe\'s"bar"'],
  ['url', 'https://p6.example/bar/?ref=1', 'https://p6.example/bar'],
  ['url', 'https://p6.example/bar/#menu', 'https://p6.example/bar?x=1'],
  ['url', 'https://p7.example:443/bar', 'https://p7.example/bar'],
  ['url', 'p7.example:443/bar', 'http://p7.example/bar'],
  ['url', 'https://p8.example/*', 'https://p8.example/bar'],
  ['url', 'https://p8.example/bar', 'https://p8.example//bar'],
  ['url', 'https://p8.example/bar', 'https://p8.example/b%61r'],
  ['url', 'https://p8.example/bar', 'https://p8.example/x/../bar'],
  ['url', 'https://p8.example/bar', 'https://www.p8.example./Bar'],
  ['url', 'https://p9.example/50%off', 'https://p9.example/50%25off'],
  ['url', 'https://p9.example/the_bar', 'https://p9.example/the_bar'],
  ['url', '*.p9.example/bar', 'https://news.p9.example/bar'],
  ['domain', 'p10.example.', 'https://p10.example/bar'],
  ['domain', 'café11.example', 'https://café11.example/bar'],
  ['domain', 'xn--caf11-dsa.example', 'https://www.café11.example/bar'],
  ['domain', '*.p12.example', 'https://www.p12.example/bar'],
];

describe('an opted-out address is never read, however it is spelled', () => {
  it.each(SAME)('%s opt-out %s covers %s', async (scope, value, page) => {
    const { r, seen } = reader([{ scope, value }]);
    await expect(r.fetch(page, { timeoutMs: 30_000 })).rejects.toThrow(/opted out/);
    expect(seen).toEqual([]);
  });

  it('leaves other addresses readable, and a rule that is not an address blocks nothing', async () => {
    const { r } = reader([
      ...['https://ok.example/café', 'https://ok.example/the_bar', 'https://ok.example/50%off', 'https://ok.example/bar/*', 'https://*/', ''].map((value) => ({ scope: 'url' as const, value })),
      ...['*', '', 'not a host', '*.sub.ok.example'].map((value) => ({ scope: 'domain' as const, value })),
    ]);
    for (const page of ['https://ok.example/', 'https://ok.example/cafe', 'https://ok.example/thexbar', 'https://ok.example/50-off', 'https://ok.example/barn', 'https://ok.example/x?u=/bar', 'https://other.example/bar']) {
      expect((await r.fetch(page, { timeoutMs: 60_000 })).data.markdown, page).toBe('page');
    }
  });

  it('checks a redirect target the same way', async () => {
    const seen: string[] = [];
    const r = new PoliteReader({
      isOptedOut: (host, url) => optedOut([{ scope: 'url', value: 'https://b.example/my bar' }], host, url),
      fetchImpl: (async (u: string | URL) => {
        seen.push(String(u));
        return String(u).endsWith('/robots.txt') ? new Response('') : new Response(null, { status: 302, headers: { location: 'https://b.example/my%20bar' } });
      }) as typeof fetch,
      resolve: async () => ['203.0.113.10'],
    });
    await expect(r.fetch('https://a.example/go', { timeoutMs: 30_000 })).rejects.toThrow(/opted out/);
    expect(seen.some((s) => s.includes('b.example'))).toBe(false);
  });

  it('reads the domains in TILLY_READER_OPT_OUT the same way', async () => {
    const live = liveFromEnv({ TILLY_READER: 'own', TILLY_READER_OPT_OUT: 'café11.example, *.p12.example., ' });
    await expect(live.pages!.fetch('https://xn--caf11-dsa.example/', { timeoutMs: 1000 })).rejects.toThrow(/opted out/);
    await expect(live.pages!.fetch('https://a.p12.example/', { timeoutMs: 1000 })).rejects.toThrow(/opted out/);
  });
});
