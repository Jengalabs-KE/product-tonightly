// No-account mode on the web: what someone saves before they have an account stays in this browser
// (prototype v3 "no-account-me": "On this phone only"), and moves to the account when they sign in.
// Only place, event and thing-to-do IDs and the name shown are kept; nothing about the person.
import { useMemo, useSyncExternalStore } from "react";
import type { Client } from "@tonightly/contracts";

export const BROWSER_SAVES_KEY = "tonightly.browser.saves";
export const MAX_BROWSER_SAVES = 100;

export type KeptTarget = { kind: "place"; placeId: string } | { kind: "event"; eventId: string } | { kind: "activity"; activityId: string };
export interface BrowserSave { target: KeptTarget; name: string; savedAt: string }

/** The part of localStorage this needs, so tests can pass a plain object. */
export interface KeptStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export function browserStore(): KeptStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export const keptId = (t: KeptTarget) => (t.kind === "place" ? t.placeId : t.kind === "event" ? t.eventId : t.activityId);
/** The body PUT /me/saves takes for it. */
export const saveBody = (t: KeptTarget) => (t.kind === "place" ? { placeId: t.placeId } : t.kind === "event" ? { eventId: t.eventId } : { activityId: t.activityId });

export function readBrowserSaves(s: KeptStore | null): BrowserSave[] {
  if (!s) return [];
  try {
    const raw = JSON.parse(s.getItem(BROWSER_SAVES_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((x): x is BrowserSave => !!x && typeof x === "object" && typeof (x as BrowserSave).name === "string" && !!(x as BrowserSave).target);
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();

function write(s: KeptStore, list: BrowserSave[]): void {
  try {
    if (list.length === 0) s.removeItem(BROWSER_SAVES_KEY);
    else s.setItem(BROWSER_SAVES_KEY, JSON.stringify(list.slice(0, MAX_BROWSER_SAVES)));
  } catch {
    // Storage full or blocked: the save simply isn't kept.
  }
  for (const l of listeners) l();
}

export function clearBrowserSaves(s: KeptStore | null): void {
  if (s) write(s, []);
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  // Another tab saving or unsaving.
  if (typeof window !== "undefined") window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") window.removeEventListener("storage", cb);
  };
}

function snapshot(): string {
  try {
    return browserStore()?.getItem(BROWSER_SAVES_KEY) ?? "";
  } catch {
    return "";
  }
}

/** The saves in this browser, kept up to date as they change here or in another tab. Empty on the server. */
export function useBrowserSaves(): BrowserSave[] {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  return useMemo(() => (raw ? readBrowserSaves({ getItem: () => raw, setItem: () => undefined, removeItem: () => undefined }) : []), [raw]);
}

export function isKept(s: KeptStore | null, id: string): boolean {
  return readBrowserSaves(s).some((x) => keptId(x.target) === id);
}

/** Save or unsave in this browser. Returns whether it is saved now. Newest first; at most 100. */
export function toggleBrowserSave(s: KeptStore | null, t: KeptTarget, name: string, now = new Date()): boolean {
  if (!s) return false;
  const list = readBrowserSaves(s);
  if (list.some((x) => keptId(x.target) === keptId(t))) {
    write(s, list.filter((x) => keptId(x.target) !== keptId(t)));
    return false;
  }
  write(s, [{ target: t, name, savedAt: now.toISOString() }, ...list]);
  return true;
}

/**
 * Drops the saves whose place, event or thing to do is no longer listed (a takedown, say), so its name does not stay
 * in the browser. Stops at the first other failure (offline, too many calls); what was not checked stays.
 */
export async function pruneBrowserSaves(api: Pick<Client, "call">, s: KeptStore | null): Promise<void> {
  if (!s) return;
  const gone = new Set<string>();
  for (const x of readBrowserSaves(s)) {
    try {
      if (x.target.kind === "place") await api.call("getPlace", { params: { placeId: x.target.placeId } });
      else if (x.target.kind === "event") await api.call("getEvent", { params: { eventId: x.target.eventId } });
      else await api.call("getActivity", { params: { activityId: x.target.activityId } });
    } catch (e) {
      const { status, code } = e as { status?: number; code?: string };
      // Only our API's own "not found": a wrong address or a proxy also answers 404.
      if (status === 404 && code === "not_found") gone.add(keptId(x.target));
      else break;
    }
  }
  // Read again: a save may have been made while we were asking.
  if (gone.size) write(s, readBrowserSaves(s).filter((x) => !gone.has(keptId(x.target))));
}

/**
 * After sign-in: each browser save becomes an account save. Already saved (409) counts as moved;
 * a place, event or thing to do that has gone (404) is dropped; anything else stays here to try next time.
 * Returns the names that moved. `still`: false once the account has left this browser; then nothing more is sent, and
 * nothing is written back for the next person.
 */
export async function moveBrowserSaves(api: Pick<Client, "call">, s: KeptStore | null, still: () => boolean = () => true): Promise<string[]> {
  const list = readBrowserSaves(s);
  if (!s || list.length === 0) return [];
  const moved: string[] = [];
  const left: BrowserSave[] = [];
  for (const x of list) {
    if (!still()) return [];
    try {
      await api.call("createSave", { body: saveBody(x.target) });
      moved.push(x.name);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 409) moved.push(x.name);
      else if (status !== 404) left.push(x);
    }
  }
  if (!still()) return [];
  write(s, left);
  return moved;
}
