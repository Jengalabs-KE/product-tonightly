/**
 * "Is this address opted out?" (repo rule 1). An opt-out is kept as staff typed it; a page's address
 * comes in the standard web form. Both sides go through `urlKey` here, so they are compared in one
 * spelling: no scheme, "www.", "m.", port or fragment; the host in letters; the path with its escapes
 * read, in lower case, "\" as "/", ".." worked out, and no doubled or closing slash; no tracking
 * parameters, and none for the language. "lu.ma" is "luma.com": Luma answers at both, and one event has one path.
 * On a social site only the parameters known to name a page there are kept, because those sites add new
 * ones all the time. When two spellings could be one page, they are treated as one: this may block a little
 * more, never less. So only a parameter known to name one thing (ONE_THING, "?id=7") makes an opt-out
 * narrower, and only against another value of it.
 *
 * The same rule in Python is services/discovery/src/discovery/optout_link.py, and in SQL
 * private.optout_url_key and its neighbours (migration optout_p1_01). All three are tested against
 * services/discovery/tests/fixtures/optout_links.json: change one and you must change the others.
 */
export interface OptOutRule {
  /** "domain" covers a site and its subdomains; "url" covers a page and everything under it. */
  scope: 'domain' | 'url';
  /** As typed. A leading "*." means every subdomain; a closing "*" means everything under it. */
  value: string;
}

const SCHEME = /^(?:[a-z][a-z0-9+-]*:(?=[\\/]))?[\\/]+/i;
/** What may surround a pasted link: any blank, and the marks that show as nothing. */
const EDGE = /^[ \v\f\u0085\u00a0\u2000-\u200b\u2028\u2029\u202f\u205f\u3000\ufeff]+|[ \v\f\u0085\u00a0\u2000-\u200b\u2028\u2029\u202f\u205f\u3000\ufeff]+$/g;
const HIDDEN = /[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/g;
/** A blank or such a mark in the value of an "id" never makes it another one. */
export const BLANK = /[\s\u0085\u00a0\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/g;
/** `ref` says where a visitor came from. It is on the list so that no opt-out typed with it does nothing.
 *  A name counts whole (`si` is not `site`), but for `utm_`, `gad_` and `_ga`, which begin many. One that is missing makes an opt-out too narrow. */
const TRACKING = /^(?:utm_[^=]*|gad_[^=]*|igsh|igshid|fbclid|mibextid|_rdc|_rdr|gclid|gbraid|wbraid|srsltid|msclkid|ttclid|mc_cid|mc_eid|si|aff|ref|_gl|_ga[^=]*|_hsenc|_hsmi|gclsrc|dclid|twclid|yclid)(?:=|$)/;
/** The same page in another language. Not read on a social site, where NAMES_IT decides. */
const LANGUAGE = /^(?:lang|language|locale|hl)=/;
/** Only these make an opt-out narrower: each names one thing, so another value is another page. An empty one names nothing. */
export const ONE_THING = /^(id|fbid|story_fbid|gid|eid|pid)=./;
/** On a social site (NO_ACCOUNT below) it is the other way round: only these name a page, post, photo or search. */
const NAMES_IT = /^(?:id|fbid|story_fbid|gid|set|v|q|u)=/;
/** On the old event.php?eid=7 only. */
const NAMES_EVENT = /^(?:id|fbid|story_fbid|gid|set|v|q|u|eid)=/;
/** "m." is the mobile copy of the same host, but m.me and m.co.ke are hosts of their own. */
const MOBILE = /^m\.(?=[^.]+\.[^.]+)(?!(?:co|com|org|net|gov|edu|ac|or|ne|go|sc|me|mil|ltd|plc|sch|nic|info|biz)\.[a-z]{2}$)/;
const WIKI_MOBILE = /^([a-z-]+)\.m\.(wikipedia|wikimedia)\.org$/;

/** The social sites, and the first words of a path there that name no account: /profile.php?id=7, /p/... */
export const NO_ACCOUNT: Readonly<Record<string, ReadonlySet<string>>> = {
  'facebook.com': new Set(('profile.php p people pages pg groups events event.php watch story.php permalink.php photo photo.php photos video.php videos '
    + 'share sharer sharer.php reel reels stories hashtag media marketplace search places public login login.php l.php').split(' ')),
  'instagram.com': new Set('p reel reels tv explore stories accounts direct s share web'.split(' ')),
  'tiktok.com': new Set('t v tag music discover search place video embed login'.split(' ')),
  'x.com': new Set('i search hashtag intent share home explore login'.split(' ')),
  'twitter.com': new Set('i search hashtag intent share home explore login'.split(' ')),
  'threads.net': new Set('t search login'.split(' ')),
  'threads.com': new Set('t search login'.split(' ')),
};

/** The link in the one spelling both sides are compared in: "host/path?params", or "" for no link. */
export function urlKey(value: string): string {
  const text = value.replace(/[\t\r\n]/g, '').replace(EDGE, '').replace(SCHEME, '').split('#', 1)[0]!;
  const [head, query] = cut(text, '?');
  const [rawHost, rawPath] = cut(head.replace(/\\/g, '/'), '/');
  const host = plainHost(rawHost);
  if (!host) return '';
  const path = plainPath(rawPath);
  // On a social site the path names the account, so no parameter ("?hl=en") makes it another page.
  const params = query && !namesAccount(host, path) ? plainParams(query, host, path) : '';
  return host + (path && `/${path}`) + (params && `?${params}`);
}

/** A url opt-out covers its page, with any parameters, and the pages under it. One for a bare host covers the
 *  host. The one exception: when both name one thing on the same page (ONE_THING) and the value differs, the link
 *  is another page ("/page?id=8" for "/page?id=7"). A parameter the rule does not know changes nothing. */
export function linkCovered(pattern: string, link: string): boolean {
  const key = urlKey(pattern);
  const held = urlKey(link);
  if (!key || !held) return false;
  const [page, params] = cut(key, '?');
  const [heldPage, heldParams] = cut(held, '?');
  const [host, path] = cut(page, '/');
  const [heldHost, heldPath] = cut(heldPage, '/');
  if (!(host.startsWith('*.') ? under(heldHost, host.slice(2)) : heldHost === host)) return false;
  if (heldPath === path) return !anotherThing(params, heldParams);
  return !path || heldPath.startsWith(`${path}/`);
}

/** Both sides give a value to the same ONE_THING parameter, and share none. */
function anotherThing(params: string, heldParams: string): boolean {
  const [asked, has] = [params, heldParams].map((side) => side.replace(BLANK, '').split('&').filter((p) => ONE_THING.test(p))) as [string[], string[]];
  const name = (p: string) => cut(p, '=')[0];
  return asked.some((a) => has.some((h) => name(h) === name(a)) && !asked.some((p) => name(p) === name(a) && has.includes(p)));
}

/** A domain opt-out covers the host and its subdomains. It may be typed as a link. */
export function domainCovers(domain: string, link: string): boolean {
  const d = domainOf(domain);
  return d !== '' && under(domainOf(link), d);
}

/** Does any rule cover this page? An address that cannot be read counts as covered: it is not fetched. */
export function optedOut(rules: Iterable<OptOutRule>, host: string, url?: string): boolean {
  if (!readable(host) || (url && !readable(url))) return true;
  for (const r of rules) {
    if (r.scope === 'domain' ? domainCovers(r.value, host) || (url && domainCovers(r.value, url)) : url && linkCovered(r.value, url)) return true;
  }
  return false;
}

function readable(value: string): boolean {
  try {
    new URL(`https://${value.trim().replace(SCHEME, '')}`);
  } catch {
    return false;
  }
  return urlKey(value) !== '';
}

function domainOf(link: string): string {
  return urlKey(link).split(/[/?]/, 1)[0]!.replace(/^\*\./, '');
}

function under(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function cut(text: string, at: string): [string, string] {
  const i = text.indexOf(at);
  return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + 1)];
}

function namesAccount(host: string, path: string): boolean {
  const site = Object.keys(NO_ACCOUNT).find((s) => under(host, s));
  const first = path.split('/', 1)[0]!;
  return site !== undefined && first.replace(/^@+/, '') !== '' && !NO_ACCOUNT[site]!.has(first) && !first.endsWith('.php');
}

function plainHost(raw: string): string {
  let h = plain(raw.slice(raw.lastIndexOf('@') + 1).replace(/:[0-9]*$/, ''));
  h = h.normalize('NFKC').toLowerCase().replace(/\u3002/g, '.').replace(HIDDEN, '');
  h = trimEnd(h, '.').split('.').map(letters).join('.');
  const star = h.startsWith('*.') ? '*.' : '';
  h = h.replace(/^[*.]+/, '').replace(/^www\./, '').replace(MOBILE, '').replace(WIKI_MOBILE, '$1.$2.org').replace(/(^|\.)lu\.ma$/, '$1luma.com');
  return h && star + h.replace(/\//g, '%2f').replace(/\?/g, '%3f').replace(/#/g, '%23');
}

function plainPath(raw: string): string {
  const parts: string[] = [];
  for (const part of plain(raw).split(/[\\/]/)) {
    if (part === '..') parts.pop();
    else if (part !== '' && part !== '.') parts.push(part);
  }
  return trimEnd(parts.join('/'), END).replace(/\?/g, '%3f').replace(/#/g, '%23');
}

function plainParams(query: string, host: string, path: string): string {
  let out = new Set<string>();
  for (const raw of query.split('&')) {
    const read = plain(raw.replace(/\+/g, ' '));
    if (/=\*+$/.test(read)) continue; // "id=*" is "any id"
    const p = trimEnd(read, END).replace(/&/g, '%26').replace(/#/g, '%23').replace(/\+/g, '%2b');
    if (p && !TRACKING.test(p)) out.add(p);
  }
  if (Object.keys(NO_ACCOUNT).some((s) => under(host, s))) {
    const names = path === 'event.php' ? NAMES_EVENT : NAMES_IT;
    const named = new Set([...out].filter((p) => names.test(p)));
    // /people/abc/7 names its page by itself. /events or /profile.php does not, so there the parameters stay in the
    // spelling when none of them names a page. They do not make an opt-out narrower.
    if (named.size > 0 || (path.includes('/') && !path.endsWith('.php'))) out = named;
  } else {
    out = new Set([...out].filter((p) => !LANGUAGE.test(p)));
  }
  return [...out].sort().join('&');
}

const END = '/* \t\r\n\v\f\u00a0';

function trimEnd(text: string, chars: string): string {
  let end = text.length;
  while (end > 0 && chars.includes(text[end - 1]!)) end--;
  return text.slice(0, end);
}

/** Escapes read (a few rounds, because an escape can itself be escaped), one form per accented letter, lower case. */
function plain(text: string): string {
  let p = text;
  for (let i = 0; i < 5 && p.includes('%'); i++) {
    const next = p.replace(/(?:%[0-9a-f]{2})+/gi, readEscapes);
    if (next === p) break;
    p = next;
  }
  return p.normalize('NFC').toLowerCase();
}

/** "%C3%A9" as "é"; bytes that are not UTF-8 are read as Latin-1, as older sites write them. */
function readEscapes(run: string): string {
  const bytes = Uint8Array.from(run.slice(1).split('%').map((h) => parseInt(h, 16)).filter((b) => b !== 0));
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return String.fromCharCode(...bytes);
  }
}

/** "xn--caf-dma" as "café" (RFC 3492). One that is not a real code is compared as it is. */
function letters(label: string): string {
  const code = label.slice(4);
  if (!label.startsWith('xn--') || !/^[a-z0-9-]+$/.test(code)) return label;
  const dash = code.lastIndexOf('-');
  const out = dash < 0 ? [] : [...code.slice(0, dash)].map((c) => c.charCodeAt(0));
  let at = dash + 1;
  if (at >= code.length) return label;
  let n = 128;
  let i = 0;
  let bias = 72;
  while (at < code.length) {
    const old = i;
    for (let w = 1, k = 36; ; k += 36) {
      const digit = 'abcdefghijklmnopqrstuvwxyz0123456789'.indexOf(code[at++] ?? '-');
      if (digit < 0) return label;
      i += digit * w;
      const edge = Math.max(1, Math.min(26, k - bias));
      if (digit < edge) break;
      w *= 36 - edge;
      if (i > 0x7fffffff || w > 0x7fffffff) return label;
    }
    const size = out.length + 1;
    let delta = Math.floor((i - old) / (old === 0 ? 700 : 2));
    delta += Math.floor(delta / size);
    let k = 0;
    for (; delta > 455; k += 36) delta = Math.floor(delta / 35);
    bias = k + Math.floor((36 * delta) / (delta + 38));
    n += Math.floor(i / size);
    i %= size;
    if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return label;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}
