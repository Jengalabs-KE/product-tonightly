// The copy of the night kept on this browser, for when there is no connection. Apart from load.ts, so that the plan
// page can ask for it without the rest.
import type { NightCard } from "./card";

const COPY_KEY = "tn.night.v1";
const KEEP_MS = 7 * 24 * 3600_000;

export interface SavedCard {
  card: NightCard;
  savedAt: number;
}

export type Store = Pick<Storage, "getItem" | "setItem">;

/** Keeps the card on this browser so the plan opens with no connection. Only what the person already sees. */
export function saveCard(card: NightCard, now: number, store: Store | null = safeStore()): void {
  if (!store) return;
  try {
    const all = readAll(store);
    all[`${card.myId}:${card.planId}`] = { card, savedAt: now } satisfies SavedCard;
    for (const [k, v] of Object.entries(all)) if (now - v.savedAt > KEEP_MS) delete all[k];
    store.setItem(COPY_KEY, JSON.stringify(all));
  } catch {
    // Storage full or off: the page still works online.
  }
}

export function readSavedCard(myId: string, planId: string, now: number = Date.now(), store: Store | null = safeStore()): SavedCard | null {
  if (!store) return null;
  const s = readAll(store)[`${myId}:${planId}`];
  if (!s || !s.card || s.card.planId !== planId || s.card.myId !== myId || typeof s.savedAt !== "number" || now - s.savedAt > KEEP_MS) return null;
  return s;
}

/** This person is not in the plan any more: the copy goes too. */
export function dropCard(myId: string, planId: string, store: Store | null = safeStore()): void {
  if (!store) return;
  try {
    const all = readAll(store);
    if (!(`${myId}:${planId}` in all)) return;
    delete all[`${myId}:${planId}`];
    store.setItem(COPY_KEY, JSON.stringify(all));
  } catch {
    // Storage off: there is no copy either.
  }
}

function readAll(store: Store): Record<string, SavedCard> {
  try {
    const raw = store.getItem(COPY_KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, SavedCard>) : {};
  } catch {
    return {};
  }
}

export function safeStore(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
