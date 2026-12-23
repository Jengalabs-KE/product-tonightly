/** The opt-out link rule against the one list of examples that Python and SQL are tested against too. Made-up addresses only. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NO_ACCOUNT, domainCovers, linkCovered, optedOut, urlKey, type OptOutRule } from '../src/live/opt-out.js';

const LIST = JSON.parse(readFileSync(new URL('../../discovery/tests/fixtures/optout_links.json', import.meta.url), 'utf8')) as {
  keys: [string, string][];
  covers: [OptOutRule['scope'], string, string, boolean][];
  no_account: Record<string, string[]>;
};

describe('the shared examples', () => {
  it.each(LIST.keys)('key of %j is %j, and reads back as itself', (link, key) => {
    expect(urlKey(link)).toBe(key);
    expect(urlKey(key)).toBe(key);
  });

  it.each(LIST.covers)('%s %j on %j: %s', (scope, pattern, link, want) => {
    expect((scope === 'domain' ? domainCovers : linkCovered)(pattern, link)).toBe(want);
    // The page reader's own question, asked as it asks it.
    if (link) expect(optedOut([{ scope, value: pattern }], new URL(link).hostname, link)).toBe(want);
  });

  it('has the same words that name no account', () => {
    expect(Object.fromEntries(Object.entries(NO_ACCOUNT).map(([site, words]) => [site, [...words].sort()]))).toEqual(
      Object.fromEntries(Object.entries(LIST.no_account).map(([site, words]) => [site, [...words].sort()])),
    );
  });
});

describe('a parameter that names the page', () => {
  const blocked = (value: string, url: string) => optedOut([{ scope: 'url', value }], new URL(url).hostname, url);

  it('stops that page only, whatever the order and the tracking parameters', () => {
    expect(blocked('https://p1.example/page?id=1&b=2', 'https://p1.example/page?b=2&utm_source=x&id=1')).toBe(true);
    expect(blocked('https://p1.example/page?id=1', 'https://p1.example/page?id=2')).toBe(false);
    expect(blocked('https://p1.example/?id=1', 'https://p1.example/')).toBe(true); // it may be the same page
    expect(blocked('https://p1.example/?id=1', 'https://p1.example/menu')).toBe(true); // below it
    expect(blocked('https://p1.example/page?x=1', 'https://p1.example/page?y=2')).toBe(true); // names nothing we know
    expect(blocked('https://p1.example/page', 'https://p1.example/page?id=2')).toBe(true);
    expect(blocked('https://p1.example/page?id=1%E2%80%8B', 'https://p1.example/page?id=1')).toBe(true); // a mark that shows as nothing
    expect(blocked('https://p1.example/page?id=%0A1', 'https://p1.example/page?id=1&x=1')).toBe(true);
  });

  it('an address that cannot be read is covered', () => {
    expect(optedOut([], 'p1.example', 'https://p1.example:99999/')).toBe(true);
    expect(optedOut([], '')).toBe(true);
  });
});
