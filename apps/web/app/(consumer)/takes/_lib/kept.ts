// The last answer of a list, kept so the way back shows it at once while it reads again (M6-13). Memory only, never
// written to storage. It belongs to one sign-in: signing out removes this browser's device id, so whatever was kept
// before is dropped before anyone can see it.

const SESSION_KEY = "tn.session.v1";
const DEVICE_KEY = "tn.device.v1";

let owner: string | null = null;
const store = new Map<string, unknown>();

function signIn(): string | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as { user?: { id?: string } } | null;
    return s?.user?.id ? `${s.user.id}|${localStorage.getItem(DEVICE_KEY) ?? ""}` : null;
  } catch {
    return null;
  }
}

/** Drops everything unless the same sign-in is still there. False when nobody is signed in. */
function sameSignIn(): boolean {
  const now = signIn();
  if (now !== owner) {
    store.clear();
    owner = now;
  }
  return now !== null;
}

export function kept<T>(key: string): T | undefined {
  return sameSignIn() ? (store.get(key) as T | undefined) : undefined;
}

export function keep<T>(key: string, value: T): void {
  if (sameSignIn()) store.set(key, value);
}

/** Changes what is kept, for an answer that arrives after the page was left. */
export function changeKept<T>(key: string, f: (v: T) => T): void {
  const v = kept<T>(key);
  if (v !== undefined) store.set(key, f(v));
}

/** Call when a page that keeps something closes: signing out closes it. */
export function forgetIfSignedOut(): void {
  sameSignIn();
}
