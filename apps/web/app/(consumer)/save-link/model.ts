// Save from a link (prototype v3 `paste-link`). What the page takes from its address: the words and the link that a
// share (the installed web app's share target) or a pasted address carries. Plansy never opens the linked page.
type SP = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] ?? "" : v ?? "");

/** Words first, then the link, the way a share app sends them. Some apps put the link in `text`, so `title` and `text` both count. */
export function sharedFrom(sp: SP): string {
  return [one(sp.title), one(sp.text), one(sp.url)].map((s) => s.trim()).filter(Boolean).join(" ").slice(0, 2000);
}

export const COPY = {
  title: "Save from a link",
  sub: "Paste a link from TikTok or Instagram. Then pick the place it shows.",
  pick: "Which place is it?",
  none: "No match. Try the name of the place.",
  searchFailed: "The search didn't work. Try again in a moment.",
  searchAgain: "Search again",
  save: "Save to Want to go",
  saved: "Saved to Want to go.",
  note: "We keep the link as a note. We never open it.",
  signIn: "Sign in to save places.",
  failed: "We couldn't save that. Try again.",
} as const;
