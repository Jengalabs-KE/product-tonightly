import { ApiCallError, type Client, type Me, type ResponseOf, type Session } from "@tonightly/contracts";
import type { AppPlatform } from "./config";
import { removeExportFiles } from "../features/settings/rights";
import type { Kv } from "./kv";

export type SessionState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; user: Me; isNewAccount: boolean };

/** What survives an app restart. The access token is never stored; it is refreshed on first use. */
interface Stored {
  refreshToken: string;
  sessionId: string;
  user: Me;
}

const KEY = "tonightly.session";

/** Why a session ended here: the person signed out, the server ended it, or someone else signed in over it. */
export type SignedOutHow = "chosen" | "ended" | "replaced";

export interface SessionStoreOptions {
  kv: Kv;
  /** Builds a client for the given token source (the store uses one with no token for sign-in). */
  makeClient: (getToken: () => string | null) => Client;
  deviceId: string;
  platform: AppPlatform;
  now?: () => number;
  /** Refresh this long before the access token runs out. */
  refreshMarginMs?: number;
  /** Runs before a sign-in is visible to the app (e.g. mark a new account's onboarding as pending). */
  onSignedIn?: (s: Session, isNewAccount: boolean) => Promise<void>;
  /** Runs when the session ends on this phone, for any reason, with the account that ended. */
  onSignedOut?: (userId: string, how: SignedOutHow) => Promise<void>;
  /** Runs first when the person signs out, while the session still works (e.g. send queued events). */
  beforeSignOut?: () => Promise<unknown>;
  /** Deletes downloaded data exports from the phone. Defaults to the settings feature's cleaner. */
  removeExports?: () => Promise<void>;
}

/**
 * The signed-in session: phone sign-in through the API (B09), the single-use refresh token, and
 * the access token used for every call. Refreshes happen one at a time, because each refresh
 * token works once and a reused one ends the session (apps/api README, Sessions).
 */
export class SessionStore {
  private state: SessionState = { status: "loading" };
  private listeners = new Set<() => void>();
  private access: { token: string; expiresAt: number } | null = null;
  private stored: Stored | null = null;
  private refreshing: Promise<boolean> | null = null;
  /** Bumped by every sign-in and sign-out, so a refresh that started before one is thrown away. */
  private generation = 0;
  /** Refresh tokens this store has already swapped: never offered again (reuse ends the session). */
  private spent = new Set<string>();
  private readonly auth: Client;
  private readonly now: () => number;
  private readonly margin: number;

  constructor(private readonly opts: SessionStoreOptions) {
    this.auth = opts.makeClient(() => null);
    this.now = opts.now ?? Date.now;
    this.margin = opts.refreshMarginMs ?? 60_000;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getState = (): SessionState => this.state;

  /** Whose access token this is right now. Changes together with the token, a moment before the app sees a sign-in. */
  accountId(): string | null {
    return this.stored?.user.id ?? null;
  }

  private set(next: SessionState) {
    this.state = next;
    for (const fn of this.listeners) fn();
  }

  /** Reads the saved session. Works offline: the person stays signed in until the API says otherwise. */
  async restore(): Promise<void> {
    let raw: string | null = null;
    try {
      raw = await this.opts.kv.get(KEY);
    } catch {
      raw = null;
    }
    const saved = parseStored(raw);
    if (!saved) {
      this.set({ status: "signedOut" });
      return;
    }
    this.stored = saved;
    this.set({ status: "signedIn", user: saved.user, isNewAccount: false });
  }

  /** Sends a sign-in code by SMS. */
  startPhone(phone: string): Promise<ResponseOf<"otpStart">> {
    return this.auth.call("otpStart", { body: { phone, deviceId: this.opts.deviceId } });
  }

  /** Checks the code and signs in. Creates the account if the number is new. */
  async verifyPhone(phone: string, code: string): Promise<Session> {
    const s = await this.auth.call("otpVerify", {
      body: { phone, code, deviceId: this.opts.deviceId, platform: this.opts.platform },
    });
    await this.signIn(s);
    return s;
  }

  /** Google or Apple: the provider's ID token, checked by the API. */
  async signInWithIdToken(provider: "google" | "apple", idToken: string, nonce: string, firstName?: string): Promise<Session> {
    const base = { idToken, nonce, deviceId: this.opts.deviceId, platform: this.opts.platform };
    const s =
      provider === "google"
        ? await this.auth.call("googleSignIn", { body: base })
        : await this.auth.call("appleSignIn", { body: { ...base, ...(firstName ? { firstName } : {}) } });
    await this.signIn(s);
    return s;
  }

  /** A fresh sign-in replaces whatever was here, including a refresh still on its way. */
  private async signIn(s: Session) {
    const previous = this.stored?.user.id ?? null;
    this.generation++;
    if (previous && previous !== s.user.id) await this.opts.onSignedOut?.(previous, "replaced").catch(() => undefined);
    await this.opts.onSignedIn?.(s, s.isNewAccount).catch(() => undefined);
    await this.accept(s, s.isNewAccount);
  }

  private async accept(s: Session, isNewAccount: boolean) {
    this.access = { token: s.accessToken, expiresAt: Date.parse(s.expiresAt) };
    this.stored = { refreshToken: s.refreshToken, sessionId: s.sessionId, user: s.user };
    try {
      await this.opts.kv.set(KEY, JSON.stringify(this.stored));
    } catch {
      // The keychain refused. This run works, but the next launch would offer the old (used) refresh
      // token, which the API treats as reuse and ends the session: the person signs in again.
    }
    this.set({ status: "signedIn", user: s.user, isNewAccount });
  }

  /** The access token for the next call, refreshed first when it is about to run out. */
  async getAccessToken(): Promise<string | null> {
    if (this.state.status !== "signedIn") return null;
    if (this.access && this.access.expiresAt - this.now() > this.margin) return this.access.token;
    await this.refresh();
    return this.access?.token ?? null;
  }

  /** Swaps the refresh token for a new session. True when it worked. One at a time. */
  refresh(): Promise<boolean> {
    if (!this.refreshing) {
      this.refreshing = this.doRefresh().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing;
  }

  private async doRefresh(retried = false): Promise<boolean> {
    if (!this.stored) return false;
    const gen = this.generation;
    // Another tab (web) may have rotated the token since: start from the newest stored copy.
    const latest = parseStored(await this.opts.kv.get(KEY).catch(() => null));
    if (gen !== this.generation || !this.stored) return false;
    if (latest && latest.user.id === this.stored.user.id && latest.refreshToken !== this.stored.refreshToken && !this.spent.has(latest.refreshToken)) this.stored = latest;
    const stored = this.stored;
    try {
      this.spent.add(stored.refreshToken);
      const s = await this.auth.call("refresh", { body: { refreshToken: stored.refreshToken } });
      // Signed out (or in as someone else) while this was on its way: drop the answer.
      if (gen !== this.generation) return false;
      const keepNew = this.state.status === "signedIn" ? this.state.isNewAccount : false;
      await this.accept(s, keepNew);
      return true;
    } catch (e) {
      if (gen !== this.generation) return false;
      // 409: the API's 10-second grace for a token another refresh just used (another web tab, or an
      // answer lost on the way). If storage holds a newer token, use it once; otherwise keep the session.
      if (e instanceof ApiCallError && e.status === 409 && !retried) {
        const newer = parseStored(await this.opts.kv.get(KEY).catch(() => null));
        if (gen !== this.generation) return false;
        if (newer && newer.user.id === stored.user.id && newer.refreshToken !== stored.refreshToken && !this.spent.has(newer.refreshToken)) {
          this.stored = newer;
          return this.doRefresh(true);
        }
      }
      // Only our API refusing the token (used, ended, expired: 401; malformed: bad_request) ends the session on this
      // phone. Anything else, a proxy's page ("unavailable") included, keeps it, to try again later.
      if (e instanceof ApiCallError && ((e.status === 401 && e.code !== "unavailable") || e.code === "bad_request")) {
        await this.clear("ended");
      }
      return false;
    }
  }

  /** After the API answered 401 for `token`: forget it, unless a newer one has already replaced it. */
  invalidateAccess(token?: string | null) {
    if (!token || this.access?.token === token) this.access = null;
  }

  /** Updates the saved account after a change (name, photo). */
  async setUser(user: Me) {
    if (this.state.status !== "signedIn" || !this.stored) return;
    this.stored = { ...this.stored, user };
    await this.opts.kv.set(KEY, JSON.stringify(this.stored)).catch(() => undefined);
    this.set({ ...this.state, user });
  }

  /**
   * Ends the session on the API and on this phone. Waits for a refresh on its way, and refreshes
   * first if needed, so the API always hears about it (best effort: offline, the phone still forgets).
   */
  async signOut(): Promise<void> {
    if (this.refreshing) await this.refreshing.catch(() => false);
    await this.opts.beforeSignOut?.().catch(() => undefined);
    const token = await this.getAccessToken().catch(() => null);
    if (token) {
      await this.opts
        .makeClient(() => token)
        .call("signOut")
        .catch(() => undefined);
    }
    await this.clear("chosen");
  }

  private async clear(how: SignedOutHow) {
    const userId = this.stored?.user.id ?? (this.state.status === "signedIn" ? this.state.user.id : null);
    this.generation++;
    this.access = null;
    this.stored = null;
    await this.opts.kv.remove(KEY).catch(() => undefined);
    // Every way the session ends comes here: no downloaded copy of the account stays on the phone.
    await (this.opts.removeExports ?? removeExportFiles)().catch(() => undefined);
    if (userId) await this.opts.onSignedOut?.(userId, how).catch(() => undefined);
    this.set({ status: "signedOut" });
  }
}

/** "Is `userId` still the account signed in?" */
export function signedInAs(session: { getState(): { status: string; user?: { id: string } } }, userId: string): () => boolean {
  return () => {
    const st = session.getState();
    return st.status === "signedIn" && st.user?.id === userId;
  };
}

function parseStored(raw: string | null): Stored | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Stored>;
    if (typeof v.refreshToken !== "string" || typeof v.sessionId !== "string" || !v.user || typeof v.user.id !== "string") return null;
    return v as Stored;
  } catch {
    return null;
  }
}
