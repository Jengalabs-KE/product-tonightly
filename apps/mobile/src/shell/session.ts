import { ApiCallError, type Client, type Me, type ResponseOf, type Session } from "@tonightly/contracts";
import type { AppPlatform } from "./config";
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

export interface SessionStoreOptions {
  kv: Kv;
  /** Builds a client for the given token source (the store uses one with no token for sign-in). */
  makeClient: (getToken: () => string | null) => Client;
  deviceId: string;
  platform: AppPlatform;
  now?: () => number;
  /** Refresh this long before the access token runs out. */
  refreshMarginMs?: number;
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
    await this.accept(s, s.isNewAccount);
    return s;
  }

  /** Google or Apple: the provider's ID token, checked by the API. */
  async signInWithIdToken(provider: "google" | "apple", idToken: string, nonce: string, firstName?: string): Promise<Session> {
    const base = { idToken, nonce, deviceId: this.opts.deviceId, platform: this.opts.platform };
    const s =
      provider === "google"
        ? await this.auth.call("googleSignIn", { body: base })
        : await this.auth.call("appleSignIn", { body: { ...base, ...(firstName ? { firstName } : {}) } });
    await this.accept(s, s.isNewAccount);
    return s;
  }

  private async accept(s: Session, isNewAccount: boolean) {
    this.access = { token: s.accessToken, expiresAt: Date.parse(s.expiresAt) };
    this.stored = { refreshToken: s.refreshToken, sessionId: s.sessionId, user: s.user };
    try {
      await this.opts.kv.set(KEY, JSON.stringify(this.stored));
    } catch {
      // The keychain refused: the session still works until the app closes.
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

  private async doRefresh(): Promise<boolean> {
    const stored = this.stored;
    if (!stored) return false;
    try {
      const s = await this.auth.call("refresh", { body: { refreshToken: stored.refreshToken } });
      const keepNew = this.state.status === "signedIn" ? this.state.isNewAccount : false;
      await this.accept(s, keepNew);
      return true;
    } catch (e) {
      // The API refused the token (used, ended or expired): the session is over on this phone.
      if (e instanceof ApiCallError && e.status >= 400 && e.status < 500 && e.status !== 429) {
        await this.clear();
      }
      return false;
    }
  }

  /** Forget the access token so the next call refreshes (after the API answered 401). */
  invalidateAccess() {
    this.access = null;
  }

  /** Updates the saved account after a change (name, photo). */
  async setUser(user: Me) {
    if (this.state.status !== "signedIn" || !this.stored) return;
    this.stored = { ...this.stored, user };
    await this.opts.kv.set(KEY, JSON.stringify(this.stored)).catch(() => undefined);
    this.set({ ...this.state, user });
  }

  /** Ends the session on the API (best effort) and on this phone. */
  async signOut(): Promise<void> {
    const token = this.access && this.access.expiresAt > this.now() ? this.access.token : null;
    if (token) {
      await this.opts
        .makeClient(() => token)
        .call("signOut")
        .catch(() => undefined);
    }
    await this.clear();
  }

  private async clear() {
    this.access = null;
    this.stored = null;
    await this.opts.kv.remove(KEY).catch(() => undefined);
    this.set({ status: "signedOut" });
  }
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
