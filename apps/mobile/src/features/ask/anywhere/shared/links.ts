/**
 * Links in the Tilly sheet (UI plan 2.4, screens T8 and T9): what a pasted address is, and the port that reads a web page.
 * Plain code. Nothing here opens, resolves or fetches an address: `classifyLink` only looks at the text of it.
 * The one thing that may read a page is a `LinkReader`, and it is asked for web links only.
 */
import { EAT_MS, localDayKey } from "../../model/time";

/** web: Tilly may read the page. social: shown, never opened. refused: not a page Tilly will open. */
export type LinkClass = "web" | "social" | "refused";
export type Network = "Instagram" | "TikTok" | "Facebook" | "X";

/** Each network's own hosts. A host matches when it is this name or ends with "." and this name ("www.", "m.", "vm.", "de."). */
const NETWORKS: ReadonlyArray<{ network: Network; hosts: readonly string[]; short: readonly string[] }> = [
  { network: "Instagram", hosts: ["instagram.com", "instagr.am"], short: ["instagr.am"] },
  { network: "TikTok", hosts: ["tiktok.com"], short: ["vm.tiktok.com", "vt.tiktok.com"] },
  { network: "Facebook", hosts: ["facebook.com", "fb.com", "fb.me", "fb.watch"], short: ["fb.me", "fb.watch"] },
  { network: "X", hosts: ["x.com", "twitter.com", "t.co"], short: ["t.co"] },
];

const onHost = (host: string, base: string) => host === base || host.endsWith(`.${base}`);

function parse(url: string): URL | null {
  try {
    return new URL(url.trim());
  } catch {
    return null;
  }
}

/** The host with no trailing dots. `URL` has already lower-cased it. */
const hostOf = (u: URL) => u.hostname.replace(/\.+$/, "");

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
/** Names that only mean something inside a private network. */
const PRIVATE_NAMES = /(^|\.)(localhost|local|internal|lan|intranet|home\.arpa)$/;

/** Which network a host belongs to, or null. A look-alike ("instagram.com.example.org", "notinstagram.com") is not one. */
function networkOf(host: string): { network: Network; short: boolean } | null {
  for (const n of NETWORKS) {
    if (n.hosts.some((h) => onHost(host, h))) return { network: n.network, short: n.short.some((h) => onHost(host, h)) };
  }
  return null;
}

/**
 * Sorts an address. It parses the text with `URL` and never resolves or fetches anything.
 * refused: not http or https, a user name or password in it, an IP address (any), "localhost", a name that only
 * works inside a private network, or text that is not an address at all.
 */
export function classifyLink(url: string): LinkClass {
  const u = parse(url);
  if (!u) return "refused";
  if (u.protocol !== "http:" && u.protocol !== "https:") return "refused";
  if (u.username || u.password) return "refused";
  const host = hostOf(u);
  if (!host) return "refused";
  // `URL` turns every spelling of an IPv4 address (decimal, hex, short) into dotted form; IPv6 keeps its brackets.
  if (host.startsWith("[") || IPV4.test(host)) return "refused";
  if (PRIVATE_NAMES.test(host) || !host.includes(".")) return "refused";
  return networkOf(host) ? "social" : "web";
}

/** The network a social link belongs to, or null for any other address. */
export function networkName(url: string): Network | null {
  const u = parse(url);
  return u ? (networkOf(hostOf(u))?.network ?? null) : null;
}

/** First path parts that are pages, not people. */
const NOT_AN_ACCOUNT = new Set([
  "p", "reel", "reels", "tv", "stories", "explore", "accounts", "direct", "s", "share", "sharer", "sharer.php", "login", "i", "intent", "home", "search",
  "hashtag", "notifications", "messages", "settings", "compose", "watch", "groups", "events", "pages", "profile.php", "photo", "photo.php", "permalink.php",
  "story.php", "marketplace", "dialog", "plugins", "l.php", "video", "videos", "tag", "discover", "foryou", "following", "live", "about", "privacy", "help", "business",
]);

const ACCOUNT_SHAPE: Record<Network, RegExp> = {
  Instagram: /^[A-Za-z0-9._]{1,30}$/,
  TikTok: /^@[A-Za-z0-9._]{2,24}$/,
  Facebook: /^(?=.*[A-Za-z])[A-Za-z0-9.-]{5,50}$/,
  X: /^[A-Za-z0-9_]{1,15}$/,
};

/**
 * What the link card calls a social link: "@account" when the path plainly has one (`instagram.com/<account>/…`,
 * `tiktok.com/@<account>/…`, `x.com/<account>/…`, `facebook.com/<page>`), else the network's own name.
 * It reads the first part of the path only. It never guesses from a post id, a short link or a query, and it never
 * reads a caption. Not a social link: an empty string.
 */
export function accountName(url: string): string {
  const u = parse(url);
  if (!u) return "";
  const found = networkOf(hostOf(u));
  if (!found) return "";
  if (found.short) return found.network;
  const first = u.pathname.split("/").filter(Boolean)[0];
  if (!first || NOT_AN_ACCOUNT.has(first.toLowerCase()) || !ACCOUNT_SHAPE[found.network].test(first)) return found.network;
  return found.network === "Facebook" || first.startsWith("@") ? first : `@${first}`;
}

/** What the card shows for a web link: the host, with no "www.". */
export function hostLabel(url: string): string {
  const u = parse(url);
  return u ? hostOf(u).replace(/^www\./, "") : "";
}

/* ---------------- finding a link in what a person types ---------------- */

const WEB_LINK = /\bhttps?:\/\/\S+/i;

/** The same marks and the same rule as the kit's `findWebLink`, so the address with a card is the one taken out here. */
const END_MARKS = ".,;:!?'\"`…‘’“”«»‹›。、，！？";
const OPENS: Record<string, string> = { ")": "(", "]": "[", "}": "{", ">": "<", "）": "（", "】": "【" };

function trimAddress(run: string): string {
  let url = run;
  for (;;) {
    const last = url.slice(-1);
    const open = OPENS[last];
    if (/['’]s$/i.test(url)) url = url.slice(0, -2);
    else if (END_MARKS.includes(last) || (open && url.split(last).length > url.split(open).length)) url = url.slice(0, -1);
    else return url;
  }
}

/** The first address in the text, and the run of letters it sits in (its closing marks with it). */
function firstAddress(text: string): { url: string; run: string } | null {
  for (const [run] of text.matchAll(new RegExp(WEB_LINK, "gi"))) {
    const url = trimAddress(run);
    if (/^https?:\/\/[^\s/?#.@:-]/i.test(url)) return { url, run };
  }
  return null;
}

/** The first http or https address in the text, with closing marks taken off; or null. Text only: nothing is opened. */
export function linkIn(text: string): string | null {
  return firstAddress(text)?.url ?? null;
}

/** Nothing but spaces, brackets, quotes and stops: what is left of "(see nothing)" once its address is out. */
const ONLY_MARKS = /^[\s.,;:!?'"`…‘’“”«»‹›。、，！？()[\]{}<>（）【】]*$/;

/**
 * The words to send to Tilly once a link has its own card: the first address is taken out with its closing marks, and
 * so is any social or refused address after it (those never travel anywhere). Null when no words are left.
 */
export function wordsWithoutLinks(text: string): string | null {
  // No address in it: the words go as they are typed.
  if (!WEB_LINK.test(text)) return text.trim() || null;
  const first = firstAddress(text);
  const rest = (first ? text.replace(first.run, " ") : text).replace(/\bhttps?:\/\/\S+/gi, (found) => {
    const url = linkIn(found);
    // Both readings must call it a web page: with the marks still on, and with them off.
    return url && classifyLink(url) === "web" && classifyLink(found.replace(/[.,;:!?'")]+$/, "")) === "web" ? found : " ";
  });
  const words = rest.replace(/\s+/g, " ").trim();
  return ONLY_MARKS.test(words) ? null : words;
}

/* ---------------- the reader: a port, with a fixture behind it ---------------- */

/** What a reader says about a page. A refused page carries no reason: the sheet says one plain line and nothing more. */
export type LinkReading = { status: "read"; title: string; source: string; checkedAt: string } | { status: "refused" };

/** Reads one web page. It is asked for web links only, and only after the person's own paste. The live reader is a later row (pex47, pex82). */
export interface LinkReader {
  read(url: string): Promise<LinkReading>;
}

/** The made-up pages of the fixture reader, by host. A page with no entry is not one it can read. */
const FIXTURE_PAGES: Readonly<Record<string, { title: string } | "login">> = {
  "lantern-house.example": { title: "Lantern House, Westlands" },
  "tickets.example": { title: "Rooftop Jazz Night: tickets" },
  "members.example": "login",
};

/** Answers from the table above and calls nothing. `delayMs` only makes the wait visible. */
export function fixtureLinkReader(o: { now?: () => number; delayMs?: number } = {}): LinkReader {
  const now = o.now ?? Date.now;
  return {
    async read(url) {
      if (o.delayMs) await new Promise((done) => setTimeout(done, o.delayMs));
      const host = hostLabel(url);
      const page = FIXTURE_PAGES[host];
      if (!page || page === "login") return { status: "refused" };
      return { status: "read", title: page.title, source: host, checkedAt: new Date(now()).toISOString() };
    },
  };
}

/** The reader the app uses until the live one exists: it opens nothing, so every page gets the one plain line. */
export const closedLinkReader: LinkReader = { read: async () => ({ status: "refused" }) };

/* ---------------- the check time ---------------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Checked today at 14:05" or "Checked 3 Dec at 14:05", in Nairobi time. */
export function checkedLabel(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "Check time unknown";
  const local = new Date(t + EAT_MS);
  const at = local.toISOString().slice(11, 16);
  if (localDayKey(t) === localDayKey(now)) return `Checked today at ${at}`;
  return `Checked ${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]} at ${at}`;
}
