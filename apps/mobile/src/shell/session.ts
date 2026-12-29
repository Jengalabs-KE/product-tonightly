import { ApiCallError, type Client, type Me, type ResponseOf, type Session } from "@tonightly/contracts";
import type { AppPlatform } from "./config";
import { removeExportFiles } from "../features/settings/rights";
import type { Kv } from "./kv";
import { LeavingKv } from "./leaving";
import { forgetPerson } from "./personMemory";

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

export const SESSION_KEY = "tonightly.session";
const KEY = SESSION_KEY;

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
  /** Runs first when a session ends here, for any reason, while the account's data can still be read from `kept`. */
  onLeaving?: (userId: string, how: SignedOutHow, kept: Kv) => Promise<void>;
  /** Runs when the session has ended on this phone, for any reason, with the account that ended. */
  onSignedOut?: (userId: string, how: SignedOutHow) => Promise<void>;
  /** Runs first when the person signs out, while the session still works (e.g. send queued events). */
  beforeSignOut?: () => Promise<unknown>;
  /** Deletes downloaded data exports from the phone. Defaults to the settings feature's cleaner. */
  removeExports?: () => Promise<void>;
  /** Cancels the alerts set on this phone (notifications.ts). */
  clearAlerts?: () => Promise<void>;
  /** Stops pushes to this phone (push.ts). */
  stopPush?: () => Promise<void>;
  /** The longest a sign-out, a sign-in or the app's start waits for the phone to clear the last session. */
  clearLimitMs?: number;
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
  /** The clearing of a session that just ended, while it runs: a new sign-in waits for it. */
  private ending: Promise<void> | null = null;
  private readonly kv: LeavingKv;
  private readonly auth: Client;
  private readonly now: () => number;
  private readonly margin: number;

  constructor(private readonly opts: SessionStoreOptions) {
    this.kv = LeavingKv.of(opts.kv);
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

  private left = 0;

  /** How many times a person has left this phone in this run. Changes together with the state. */
  timesLeft = (): number => this.left;

  private set(next: SessionState) {
    const was = this.state.status === "signedIn" ? this.state.user.id : null;
    this.state = next;
    if (was !== null && (next.status !== "signedIn" || next.user.id !== was)) {
      this.left++;
      // Before anyone is told, so no page draws or uses what the last person left.
      forgetPerson();
    }
    for (const fn of this.listeners) fn();
  }

  /**
   * Reads the saved session. Works offline: the person stays signed in until the API says otherwise. First finishes a
   * sign-out that an earlier run did not (the app was closed, or the phone would not remove something).
   */
  async restore(): Promise<void> {
    await this.kv.load();
    if (this.kv.unfinished) {
      const left = parseStored(await this.kv.get(KEY).catch(() => null));
      if (left && this.kv.hasLeft(left.user.id)) void this.endOnApi(left.refreshToken);
      // Someone else signed in since: their own alerts stay, and only what is noted goes.
      await this.within(left && !this.kv.hasLeft(left.user.id) ? this.kv.finish() : this.wipe());
    }
    let raw: string | null = null;
    try {
      raw = await this.kv.get(KEY);
    } catch {
      raw = null;
    }
    const saved = parseStored(raw);
    if (!saved || this.kv.hasLeft(saved.user.id)) {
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
    await this.ending;
    // The saved copy too: at app start the phone may have refused to read it.
    const previous = this.stored?.user.id ?? parseStored(await this.kv.get(KEY).catch(() => null))?.user.id ?? null;
    this.generation++;
    if (previous && previous !== s.user.id && !this.kv.hasLeft(previous)) await this.within(this.end(previous, "replaced"));
    else if (this.kv.unfinished) await this.within(this.kv.finish());
    await this.kv.back(s.user.id);
    await this.opts.onSignedIn?.(s, s.isNewAccount).catch(() => undefined);
    await this.accept(s, s.isNewAccount);
  }

  /** Writes what is stored, and again when that changed while the phone was writing: the older copy may have landed last. */
  private async persist() {
    let written: Stored | null = null;
    while (this.stored && this.stored !== written) {
      written = this.stored;
      try {
        await this.kv.set(KEY, JSON.stringify(written));
      } catch {
        // The keychain refused. This run works, but the next launch would offer the old (used) refresh
        // token. The API gives this one again only if no call used it yet; otherwise the person signs in again.
        return;
      }
    }
  }

  private async accept(s: Session, isNewAccount: boolean) {
    const gen = this.generation;
    this.access = { token: s.accessToken, expiresAt: Date.parse(s.expiresAt) };
    this.stored = { refreshToken: s.refreshToken, sessionId: s.sessionId, user: s.user };
    await this.persist();
    // Signed out, or in as someone else, while the phone was writing.
    if (gen !== this.generation) return;
    // What was saved meanwhile ("I'm under 18", a name) is in `stored`.
    this.set({ status: "signedIn", user: this.stored?.user ?? s.user, isNewAccount });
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
    const latest = parseStored(await this.kv.get(KEY).catch(() => null));
    if (gen !== this.generation || !this.stored) return false;
    if (latest && latest.user.id === this.stored.user.id && latest.refreshToken !== this.stored.refreshToken && !this.spent.has(latest.refreshToken)) this.stored = latest;
    const stored = this.stored;
    try {
      this.spent.add(stored.refreshToken);
      const s = await this.auth.call("refresh", { body: { refreshToken: stored.refreshToken } });
      // Signed out (or in as someone else) while this was on its way: drop the answer.
      if (gen !== this.generation) return false;
      const keepNew = this.state.status === "signedIn" ? this.state.isNewAccount : false;
      // Saved while this was on its way ("I'm under 18", a name): its answer may be from before that.
      // The stored person changes at once; what the page shows changes only after the phone has written it.
      const now = this.stored?.user;
      await this.accept(now && now !== stored.user && now.id === s.user.id ? { ...s, user: now } : s, keepNew);
      return gen === this.generation;
    } catch (e) {
      if (gen !== this.generation) return false;
      // An answer lost on the way ends here too. The old token stays saved, and the next try sends it again:
      // the API then gives the same new session (its sessions.ts).
      // 409: the API's 10-second grace for a token that was just swapped, when its answer did arrive or another
      // device ID asks. If storage holds a newer token, use it once; otherwise keep the session.
      if (e instanceof ApiCallError && e.status === 409 && !retried) {
        const newer = parseStored(await this.kv.get(KEY).catch(() => null));
        if (gen !== this.generation) return false;
        if (newer && newer.user.id === stored.user.id && newer.refreshToken !== stored.refreshToken && !this.spent.has(newer.refreshToken)) {
          this.stored = newer;
          return this.doRefresh(true);
        }
      }
      // Only our API's own refusal (401 session_ended: used, ended or expired; 400 bad_request: malformed) ends the
      // session on this phone. Anything else keeps it, to try again later: a proxy also answers 401, 403 and 404,
      // with a page, an empty body or another service's JSON.
      if (e instanceof ApiCallError && ((e.status === 401 && e.code === "session_ended") || (e.status === 400 && e.code === "bad_request"))) {
        await this.clear("ended");
      }
      return false;
    }
  }

  /** After the API answered 401 for `token`: forget it, unless a newer one has already replaced it. */
  invalidateAccess(token?: string | null) {
    if (!token || this.access?.token === token) this.access = null;
  }

  /** Updates the saved account after a change (name, photo). An answer about someone who has left since is dropped. */
  async setUser(user: Me) {
    if (this.state.status !== "signedIn" || !this.stored || this.stored.user.id !== user.id) return;
    const gen = this.generation;
    this.stored = { ...this.stored, user };
    await this.persist();
    // Signed out, or in as someone else, while the phone was writing: the page shows them, not this.
    if (gen !== this.generation || this.state.status !== "signedIn") return;
    // What is stored now: a newer change may have come while the phone wrote this one.
    this.set({ ...this.state, user: this.stored?.user ?? user });
  }

  /**
   * Ends the session on the API and on this phone. Waits for a refresh on its way, and refreshes
   * first if needed, so the API always hears about it (best effort: offline, the phone still forgets).
   */
  async signOut(): Promise<void> {
    // Noted before anything slow: closed from here on, the app opens signed out and finishes the clearing.
    if (this.stored) await this.within(this.kv.begin(this.stored.user.id));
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

  /** Every way a session ends on this phone comes here: a sign-out, a deletion, the API's refusal. */
  private clear(how: SignedOutHow): Promise<void> {
    const userId = this.stored?.user.id ?? (this.state.status === "signedIn" ? this.state.user.id : null);
    this.generation++;
    this.access = null;
    this.stored = null;
    const run = (async () => {
      await this.within(userId ? this.end(userId, how) : this.wipe());
      this.set({ status: "signedOut" });
    })();
    this.ending = run;
    return run;
  }

  /** Goes on after a while when the phone does not answer: what is left is hidden already, and tried again later. */
  private within(work: Promise<void>): Promise<void> {
    let t: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<void>((go) => {
      t = setTimeout(go, this.opts.clearLimitMs ?? 5_000);
    });
    return Promise.race([work.catch(() => undefined), late]).finally(() => clearTimeout(t));
  }

  /**
   * The account leaves this phone: hidden at once, then `onLeaving`, then noted, then everything it kept here goes.
   * Closed before the note, the app still has the session, and the API refuses it again: `onLeaving` is never skipped.
   */
  private async end(userId: string, how: SignedOutHow): Promise<void> {
    // Any of these may answer after `within` gave up. Whoever signed in by then cleared the rest; theirs must stand.
    const gen = this.generation;
    const passed = () => gen !== this.generation;
    this.kv.hide(userId);
    if (how === "ended") await this.kv.saved(userId); // an "I'm home" just tapped counts too
    await this.opts.onLeaving?.(userId, how, this.kv.base).catch(() => undefined);
    if (passed()) return;
    await this.kv.begin(userId);
    if (passed()) return;
    await this.kv.remove(KEY).catch(() => undefined);
    await this.wipe();
    await this.opts.onSignedOut?.(userId, how).catch(() => undefined);
  }

  /**
   * No downloaded copy of the account, no alert and no kept answer stays, and pushes stop. Side by side, so one that
   * hangs (pushes, with no connection) holds up none of the others. What fails is noted, and tried again later.
   */
  private async wipe(): Promise<void> {
    await Promise.allSettled([(this.opts.removeExports ?? removeExportFiles)(), this.opts.clearAlerts?.(), this.opts.stopPush?.(), this.kv.finish()]);
  }

  /** A sign-out cut short before the API heard of it: tells it now (best effort). */
  private async endOnApi(refreshToken: string): Promise<void> {
    try {
      const s = await this.auth.call("refresh", { body: { refreshToken } });
      await this.opts.makeClient(() => s.accessToken).call("signOut");
    } catch {
      // Offline, or already ended.
    }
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
