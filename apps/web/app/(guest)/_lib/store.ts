/**
 * The web guest's sign-in, kept in the browser. No API code here, so the first screen stays small.
 *
 * - The access token (15 minutes) lives in memory only (see api.ts).
 * - The refresh token and the session end time live in localStorage, so a guest who taps the
 *   WhatsApp link again later is still signed in (guest sessions last for the Plan plus 7 days).
 */
import type { Session } from "@tonightly/contracts";

const SESSION_KEY = "tn.guest.session.v1";
const DEVICE_KEY = "tn.guest.device.v1";

export type StoredSession = {
  refreshToken: string;
  sessionEndsAt: string;
  userId: string;
  firstName: string | null;
  kind: "member" | "guest";
  /** The account waits to be deleted: the API takes nothing from it here. */
  leaving?: true;
};

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Private mode or blocked storage: the session lasts for this page only.
  }
}

let memoryStore: StoredSession | null = null;
/** The last write to localStorage failed: memory holds the newest session and must win. */
let storageStale = false;
const listeners = new Set<() => void>();

export function onSessionChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = () => listeners.forEach((fn) => fn());

export function readSession(now = Date.now()): StoredSession | null {
  const s = storage();
  let v: StoredSession | null = memoryStore;
  if (s && !storageStale) {
    try {
      const raw = s.getItem(SESSION_KEY);
      v = raw ? (JSON.parse(raw) as StoredSession) : null;
    } catch {
      v = null;
    }
  }
  if (!v || typeof v.refreshToken !== "string" || Date.parse(v.sessionEndsAt) <= now) return null;
  return v;
}

/** The access token is handed to api.ts, which keeps it in memory. */
let onAccess: ((token: string, expiresAt: number) => void) | null = null;
export function setAccessSink(fn: ((token: string, expiresAt: number) => void) | null): void {
  onAccess = fn;
}

export function saveSession(session: Session): void {
  onAccess?.(session.accessToken, Date.parse(session.expiresAt));
  const v: StoredSession = {
    refreshToken: session.refreshToken,
    sessionEndsAt: session.sessionEndsAt,
    userId: session.user.id,
    firstName: session.user.firstName,
    kind: session.user.kind,
    ...(session.user.deleteAt ? { leaving: true } : null),
  };
  memoryStore = v;
  try {
    storage()?.setItem(SESSION_KEY, JSON.stringify(v));
    storageStale = false;
  } catch {
    // Storage full or blocked: keep it in memory, and stop reading the older copy in storage.
    storageStale = true;
  }
  emit();
}

export function clearSession(): void {
  onAccess?.("", 0);
  try {
    // The copy of a terms tick made here goes too, unless the main sign-in is the same person's.
    const userId = readSession(0)?.userId; // also of a sign-in that ran out
    if (userId && !localStorage.getItem("tn.session.v1")?.includes(userId)) localStorage.removeItem(`tonightly.terms.${userId}`);
  } catch {
    // Nothing to clear.
  }
  memoryStore = null;
  try {
    storage()?.removeItem(SESSION_KEY);
  } catch {
    // Nothing to clear.
  }
  emit();
}

/** One ID per browser, so the API can apply its per-device limits. Not linked to the person. */
export function deviceId(): string {
  const s = storage();
  try {
    const have = s?.getItem(DEVICE_KEY);
    if (have && /^[A-Za-z0-9_.:-]{8,128}$/.test(have)) return have;
  } catch {
    // fall through
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const id = `web-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
  try {
    s?.setItem(DEVICE_KEY, id);
  } catch {
    // fine
  }
  return id;
}

/** For tests only. */
export function _resetStoreForTests(): void {
  memoryStore = null;
  storageStale = false;
  listeners.clear();
}
