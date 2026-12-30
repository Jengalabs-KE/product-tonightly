/**
 * Save from a link (prototype v3 `paste-link`, T27). A person pastes or shares a TikTok or Instagram link,
 * picks the place it is about, and the place goes to Want to go. The link is kept as a private note only.
 * Plansy never opens, fetches or previews the linked page: everything here works on the text alone.
 * Pure, so tests can check it without a screen.
 */
import { LINK_MESSAGES, placeSearchFor, readShare } from "@tonightly/contracts";

export const TITLE = "Save from a link";
export const SUBTITLE = "Paste a link from TikTok or Instagram. Then pick the place it shows.";
export const PASTE_LABEL = "Link";
export const PASTE_PLACEHOLDER = "Paste a link";
export const PICK_HEAD = "Which place is it?";
export const NOTHING_FOUND = "No match. Try the name of the place.";
export const SEARCH_FAILED = "The search didn't work.";
export const SAVE_LABEL = "Save to Want to go";
export const savedLine = (place: string) => `Saved ${place} to Want to go.`;
export const SIGN_IN_LINE = "Sign in to save places.";
export const SAVE_FAILED = "We couldn't save that. Try again.";
export const NOTE = "We keep the link as a note. We never open it.";
export const NOT_A_POST = "Paste the link of a post.";

export type Pasted =
  | { kind: "empty" }
  | { kind: "error"; message: string }
  | { kind: "ready"; link: string; host: string; words: string };

/** What the paste box holds: nothing yet, a refusal in plain words, or a clean link plus any words that came with it. */
export function readPasted(raw: string): Pasted {
  if (raw.trim() === "") return { kind: "empty" };
  const r = readShare(raw);
  if (!r.ok) return { kind: "error", message: r.message };
  // The site's own address, with no post after it, points at nothing.
  if (r.link === `https://${r.host}`) return { kind: "error", message: NOT_A_POST };
  return { kind: "ready", link: r.link, host: r.host, words: r.words };
}

/** Text that arrived with an opened link or a share: the words first, then the link, as a share app sends them. */
export const sharedText = (p: { url?: string; text?: string }): string => [p.text, p.url].filter(Boolean).join(" ");

/** The place search for the words. The ordinary going-out search: it never asks for everyday places (`scope: all`). */
export function placeQuery(term: string): { q: string; limit: number } | null {
  const s = placeSearchFor(term);
  return s ? { ...s, limit: 10 } : null;
}

/** The one call that saves. The place is the person's pick; the link rides along as a note. */
export const saveBody = (link: string, placeId: string) => ({ placeId, sourceLink: link });

export { LINK_MESSAGES };
