/**
 * "Is this address opted out?" (repo rule 1). An opt-out is kept as staff typed it; a page's address
 * comes in the standard web form. Both sides go through `addressOf` here, so they are compared in one
 * spelling: no scheme, "www.", port, query or fragment; the host as the web writes it; the path with
 * its escapes read, in lower case, "\" as "/", and no doubled or closing slash. When two spellings
 * could be one page, they are treated as one: this may block a little more, never less.
 *
 * services/discovery/src/discovery/optout.py keeps the same rules for the discovery fetcher.
 */
export interface OptOutRule {
  /** "domain" covers a site and its subdomains; "url" covers a page and everything under it. */
  scope: 'domain' | 'url';
  /** As typed. A leading "*." means every subdomain; a closing "*" means everything under it. */
  value: string;
}

interface Address {
  host: string;
  /** "" for the whole site, else "/bar/menu". */
  path: string;
  /** Written as "*.site": its subdomains too. */
  sub: boolean;
}

const SCHEME = /^(?:[a-z][a-z0-9+.-]*:(?=[\\/]))?[\\/]+/i;

/** The one spelling both sides are compared in. Undefined when it is not a web address. */
export function addressOf(value: string): Address | undefined {
  let u: URL;
  try {
    u = new URL(`https://${value.trim().replace(SCHEME, '')}`);
  } catch {
    return undefined;
  }
  const sub = u.hostname.startsWith('*.');
  const host = u.hostname.toLowerCase().replace(/^\*\.?/, '').replace(/\.+$/, '').replace(/^www\./, '');
  return host ? { host, path: plainPath(u.pathname), sub } : undefined;
}

/** Does any rule cover this page? An address that cannot be read counts as covered: it is not fetched. */
export function optedOut(rules: Iterable<OptOutRule>, host: string, url?: string): boolean {
  const site = addressOf(host);
  const page = url ? addressOf(url) : undefined;
  if (!site || (url && !page)) return true;
  for (const r of rules) {
    const a = addressOf(r.value);
    if (!a) continue;
    if (r.scope === 'domain') {
      if (under(site.host, a.host) || (page && under(page.host, a.host))) return true;
    } else if (page && (page.host === a.host || (a.sub && under(page.host, a.host))) && (page.path === a.path || page.path.startsWith(`${a.path}/`))) return true;
  }
  return false;
}

function under(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function plainPath(path: string): string {
  let p = path;
  // A few rounds, because an escape can itself be escaped.
  for (let i = 0; i < 5 && p.includes('%'); i++) {
    const next = p.replace(/(?:%[0-9a-f]{2})+/gi, readEscapes);
    if (next === p) break;
    p = next;
  }
  p = p.normalize('NFC').toLowerCase().replace(/[\\/]+/g, '/');
  let end = p.length;
  while (end > 0 && /[\s/*]/.test(p[end - 1]!)) end--;
  return p.slice(0, end);
}

/** "%C3%A9" as "é"; bytes that are not UTF-8 are read as Latin-1, as older sites write them. */
function readEscapes(run: string): string {
  const bytes = Uint8Array.from(run.slice(1).split('%'), (h) => parseInt(h, 16));
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return String.fromCharCode(...bytes);
  }
}
