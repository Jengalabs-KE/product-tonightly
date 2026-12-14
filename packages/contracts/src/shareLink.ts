/**
 * The link reader for "Save from a link" (T27). Pure code: it only reads the text it is given.
 * Nothing here, or anywhere in this flow, requests the linked address, follows a short link,
 * previews it or asks the site about it. The place is picked by the person.
 *
 * Accepts https links on TikTok and Instagram only. The host must match exactly, so look-alikes
 * such as `tiktok.com.example.org` or `https://tiktok.com@example.org` are refused. The query string
 * and the fragment are dropped (they carry tracking and who shared it). The path stays: the link is
 * kept only as the person's own private note on their save.
 */

export const SHARE_HOSTS = [
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
  "instagram.com",
  "www.instagram.com",
  "instagr.am",
] as const;

export const LINK_MAX = 300;

export const LINK_MESSAGES = {
  empty: "Paste a link from TikTok or Instagram.",
  notLink: "That doesn't look like a link. Paste the whole link from TikTok or Instagram.",
  notHttps: "Only secure links (starting with https://) work here.",
  otherSite: "Plansy can read links from TikTok and Instagram only.",
  tooLong: "That link is too long.",
} as const;

export type LinkRead =
  | { ok: true; link: string; host: string }
  | { ok: false; reason: keyof typeof LINK_MESSAGES; message: string };

const fail = (reason: keyof typeof LINK_MESSAGES): Extract<LinkRead, { ok: false }> => ({ ok: false, reason, message: LINK_MESSAGES[reason] });

// scheme, then the host (no user, no port), then a path, an optional query and an optional fragment.
const PARTS = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(?:\?[^#]*)?(?:#.*)?$/i;
// A host in plain letters, digits, dots and hyphens only.
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

const PATH_OK = /^[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/;
const PATH_BAD = /\.\.|%2f|%5c|%[01][0-9a-f]|%7f|%e2%80%(?:8[b-f]|a[89a-e])|%e2%81%a[0-9a-f]|%ef%bb%bf/i;

/** Reads one link. The result carries the cleaned link (https, host in lower case, path only). */
export function readLink(raw: unknown): LinkRead {
  if (typeof raw !== "string") return fail("notLink");
  const text = raw.trim();
  if (text === "") return fail("empty");
  if (text.length > 2000) return fail("tooLong");
  // Spaces, control characters and backslashes never belong in a link we keep.
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f\\]/.test(text)) return fail("notLink");
  const m = PARTS.exec(text);
  if (!m) return fail("notLink");
  const scheme = m[1]!.toLowerCase();
  if (scheme !== "https") {
    // javascript:, data:, http and the rest. A scheme with no "//" never matched above.
    return fail("notHttps");
  }
  const authority = m[2]!.toLowerCase();
  // No user, no password, no port: "tiktok.com@example.org" and "tiktok.com:443@x" stop here.
  if (!HOST.test(authority)) return fail(authority.includes("@") || authority.includes(":") || authority === "" ? "notLink" : "otherSite");
  if (!(SHARE_HOSTS as readonly string[]).includes(authority)) return fail("otherSite");
  let path = m[3]!;
  // The table keeps a plain ASCII path only: no "..", encoded slash or control, bidi or zero-width characters.
  if (!PATH_OK.test(path) || PATH_BAD.test(path)) return fail("notLink");
  path = path.replace(/\/{2,}/g, "/");
  if (path === "/") path = "";
  const link = `https://${authority}${path}`;
  if (link.length > LINK_MAX) return fail("tooLong");
  return { ok: true, link, host: authority };
}

/** What a share or a paste carries: the link, and any words that came with it. */
export type ShareRead =
  | { ok: true; link: string; host: string; words: string }
  | { ok: false; reason: keyof typeof LINK_MESSAGES; message: string };

/**
 * A share often arrives as words plus a link ("Best garden spot in Karen https://vm.tiktok.com/abc/").
 * Finds the first link in the text; the rest is kept as words to pre-fill the place search. Words are
 * cut to 80 characters, with other links and hashtags and mentions taken out, so a handle never
 * lands in the search box.
 */
export function readShare(raw: unknown): ShareRead {
  if (typeof raw !== "string") return fail("notLink");
  const text = raw.trim();
  if (text === "") return fail("empty");
  const tokens = text.split(/\s+/);
  const at = tokens.findIndex((t) => /^[a-z][a-z0-9+.-]*:\/\//i.test(t) || /^javascript:/i.test(t));
  if (at < 0) {
    return fail("notLink");
  }
  const read = readLink(tokens[at]!);
  if (!read.ok) return read;
  const words = tokens
    .filter((_, i) => i !== at)
    .filter((t) => !/^[a-z][a-z0-9+.-]*:\/\//i.test(t) && !/^[#@]/.test(t))
    .join(" ")
    .replace(/[^\p{L}\p{N}\s'’&-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();
  return { ok: true, link: read.link, host: read.host, words };
}

/** A place search for the words that came with a link: the same search the app uses, going-out places only. */
export function placeSearchFor(words: string): { q: string } | null {
  const q = words.trim();
  return q.length >= 2 ? { q: q.slice(0, 80) } : null;
}
