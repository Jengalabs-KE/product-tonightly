/**
 * "Once per Plan" bookkeeping in this browser: the W4 "get the app" prompt, the moon rise on
 * "It's on", and the Plans this browser has joined (so a returning member goes straight in).
 * Each list remembers up to 50 entries. Blocked storage means "not seen", the safe side.
 */
type Store = Pick<Storage, "getItem" | "setItem"> | null;

export const LISTS = {
  appPrompt: "tn.guest.app-prompt.v1",
  moon: "tn.guest.moon.v1",
  joined: "tn.guest.joined.v1",
} as const;

function read(key: string, store: Pick<Storage, "getItem"> | null): string[] {
  try {
    const raw = JSON.parse(store?.getItem(key) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function seen(list: keyof typeof LISTS, id: string, store: Pick<Storage, "getItem"> | null): boolean {
  return read(LISTS[list], store).includes(id);
}

export function markSeen(list: keyof typeof LISTS, id: string, store: Store): void {
  try {
    const have = read(LISTS[list], store);
    if (!have.includes(id)) store?.setItem(LISTS[list], JSON.stringify([...have, id].slice(-50)));
  } catch {
    // Storage blocked or full: nothing to remember.
  }
}

/** Browser storage, or null when it is blocked. */
export function browserStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export const promptSeen = (planId: string, store: Pick<Storage, "getItem"> | null) => seen("appPrompt", planId, store);
export const markPromptSeen = (planId: string, store: Store) => markSeen("appPrompt", planId, store);
