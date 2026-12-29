import { ApiCallError } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { makeClient, messageFor, sessionClient } from "../api";
import { deviceId } from "../device";
import { decideStart } from "../Gate";
import { memoryKv } from "../kv.web";
import { LeavingKv } from "../leaving";
import { phoneData } from "../phoneKeys";
import { accountKeys, makePrefs } from "../prefs";
import { SessionStore } from "../session";
import { fakeApi } from "./fakeApi";

function setup(o: { newAccount?: boolean; accessSeconds?: number; now?: () => number; kv?: ReturnType<typeof memoryKv>; api?: ReturnType<typeof fakeApi>; removeExports?: () => Promise<void> } = {}) {
  const api = o.api ?? fakeApi(o);
  const kv = o.kv ?? memoryKv();
  const deps = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const signedOut: string[] = [];
  const store = new SessionStore({
    kv: LeavingKv.of(kv, phoneData), deviceId: deps.deviceId, platform: "ios", makeClient: (t) => makeClient(t, deps), now: o.now, removeExports: o.removeExports ?? (async () => undefined),
    onSignedOut: async (id) => {
      signedOut.push(id);
    },
    onSignedIn: async (s, isNew) => {
      if (isNew) await makePrefs(kv).setOnboardingPending(s.user.id);
    },
  });
  return { api, kv, store, signedOut, client: sessionClient(store, deps) };
}

describe("phone sign-in and the session", () => {
  it("signs in with the code, sends the device ID, and keeps only the refresh token", async () => {
    const { api, kv, store } = setup();
    await store.restore();
    expect(store.getState().status).toBe("signedOut");
    await store.startPhone(api.phone);
    const s = await store.verifyPhone(api.phone, "123456");
    expect(s.isNewAccount).toBe(true);
    expect(store.getState()).toMatchObject({ status: "signedIn", isNewAccount: true });
    expect(api.callsTo("/auth/otp/verify")[0]!.body).toMatchObject({ phone: api.phone, deviceId: "device-abc-123", platform: "ios" });
    expect(api.calls.every((c) => c.deviceId === "device-abc-123")).toBe(true);
    const saved = JSON.parse(kv.data["tonightly.session"]!);
    expect(saved.refreshToken).toBe(s.refreshToken);
    expect(JSON.stringify(saved)).not.toContain(s.accessToken);
    expect(JSON.stringify(saved)).not.toContain(api.phone);
  });

  it("says plainly when the code is wrong", async () => {
    const { api, store } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    const e = await store.verifyPhone(api.phone, "000000").catch((x) => x);
    expect(e).toBeInstanceOf(ApiCallError);
    expect(messageFor(e)).toBe("That code didn't work. Check it, or ask for a new one.");
    expect(store.getState().status).toBe("signedOut");
  });

  it("restores the session after a restart and refreshes on first use", async () => {
    const first = setup();
    await first.store.restore();
    await first.store.startPhone(first.api.phone);
    await first.store.verifyPhone(first.api.phone, "123456");
    // A new app start with the same keychain and the same API.
    const store2 = new SessionStore({
      kv: first.kv,
      deviceId: "device-abc-123",
      platform: "ios",
      makeClient: (t) => makeClient(t, { deviceId: "device-abc-123", fetch: first.api.fetch, baseUrl: "http://api.test" }),
    });
    await store2.restore();
    expect(store2.getState()).toMatchObject({ status: "signedIn", isNewAccount: false });
    const token = await store2.getAccessToken();
    expect(token).toMatch(/^access-2-/);
    expect(first.api.callsTo("/auth/refresh")).toHaveLength(1);
  });

  it("refreshes before the token runs out, one refresh at a time", async () => {
    let t = 1_000_000;
    const { api, store, client } = setup({ accessSeconds: 120, now: () => t });
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    await client.call("getMe");
    expect(api.callsTo("/auth/refresh")).toHaveLength(0);
    t += 90_000; // 30 s left: inside the 60 s margin
    await Promise.all([client.call("getMe"), client.call("getMe"), client.call("getMe")]);
    expect(api.callsTo("/auth/refresh")).toHaveLength(1);
    expect(store.getState().status).toBe("signedIn");
  });

  it("retries once after a 401, and signs out when the refresh token is refused", async () => {
    const { api, store, client } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    const s = await store.verifyPhone(api.phone, "123456");
    api.expire(s.accessToken);
    await expect(client.call("getMe")).resolves.toMatchObject({ id: s.user.id });
    expect(api.callsTo("/auth/refresh")).toHaveLength(1);
    // Now the session is ended elsewhere: the refresh token is refused too.
    api.endAll();
    await expect(client.call("getMe")).rejects.toBeInstanceOf(ApiCallError);
    expect(store.getState().status).toBe("signedOut");
  });

  it("keeps the session when the network is down during a refresh", async () => {
    let t = 0;
    const { api, store } = setup({ accessSeconds: 30, now: () => t });
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    t += 60_000;
    api.failNext(503, "unavailable", "Down for a moment.");
    expect(await store.refresh()).toBe(false);
    expect(store.getState().status).toBe("signedIn");
  });

  it.each([
    [401, "unavailable", "signedIn"], // a proxy's page: the client could not read it
    [403, "unavailable", "signedIn"],
    [403, "internal", "signedIn"], // another service's JSON
    [404, "internal", "signedIn"],
    [401, "internal", "signedIn"], // the same, or an empty body
    [401, "unauthorised", "signedIn"], // not what our API says to a refresh
    [403, "session_ended", "signedIn"],
    [401, "session_ended", "signedOut"],
    [400, "bad_request", "signedOut"],
  ])("a refresh answered %i %s leaves the phone %s", async (status, code, after) => {
    const { api, store } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    api.failNext(status, code, "Made-up answer.");
    expect(await store.refresh()).toBe(false);
    expect(store.getState().status).toBe(after);
  });

  it("signs out on the API and on the phone", async () => {
    const { api, kv, store } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    await store.signOut();
    expect(api.callsTo("/auth/sign-out")).toHaveLength(1);
    expect(store.getState().status).toBe("signedOut");
    expect(kv.data["tonightly.session"]).toBeUndefined();
  });

  it("every way the session ends deletes the downloaded data export", async () => {
    let removed = 0;
    const { api, store } = setup({ removeExports: async () => void removed++ });
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    await store.signOut();
    expect(removed).toBe(1);
    // The same cleanup runs when the API ends the session (Sign out everywhere, deletion), not only on a tap.
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    api.endAll();
    await store.refresh();
    expect(store.getState().status).toBe("signedOut");
    expect(removed).toBe(2);
  });

  it("a refresh that set out before a change of the account was saved does not put the old answer back", async () => {
    const { api, store } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    const release = api.holdRefresh();
    const refreshed = store.refresh();
    await new Promise((r) => setTimeout(r, 0));
    const before = store.getState();
    if (before.status !== "signedIn") throw new Error("not signed in");
    await store.setUser({ ...before.user, saidUnder18: true });
    release();
    expect(await refreshed).toBe(true);
    expect(store.getState()).toMatchObject({ status: "signedIn", user: { saidUnder18: true } });
    // A refresh with nothing saved meanwhile takes what the API says.
    await store.refresh();
    expect(store.getState()).not.toMatchObject({ user: { saidUnder18: true } });
  });

  /** Signed in, with a renewed session whose copy the phone is still writing. */
  async function writing() {
    const kv = memoryKv();
    const { api, store } = setup({ kv });
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const write = kv.set;
    let held = false;
    kv.set = async (k, v) => {
      if (k === "tonightly.session" && !held) {
        held = true;
        await gate;
      }
      return write(k, v);
    };
    const refreshed = store.refresh();
    for (let i = 0; i < 50 && !held; i++) await new Promise((r) => setTimeout(r, 0));
    expect(held).toBe(true);
    const before = store.getState();
    if (before.status !== "signedIn") throw new Error("not signed in");
    return { api, store, kv, release, refreshed, user: before.user };
  }

  it("a change of the account saved while the phone writes a renewed session stays", async () => {
    const { store, release, refreshed, user } = await writing();
    await store.setUser({ ...user, saidUnder18: true });
    release();
    expect(await refreshed).toBe(true);
    expect(store.getState()).toMatchObject({ status: "signedIn", user: { id: user.id, saidUnder18: true } });
  });

  it("somebody else who signs in while the phone writes a renewed session stays, here and on the phone", async () => {
    const { api, store, kv, release, refreshed, user } = await writing();
    api.nextPerson();
    await store.startPhone(api.phone);
    const next = await store.verifyPhone(api.phone, "123456");
    expect(next.user.id).not.toBe(user.id);
    release();
    expect(await refreshed).toBe(false);
    expect(store.getState()).toMatchObject({ status: "signedIn", user: { id: next.user.id } });
    expect(store.accountId()).toBe(next.user.id);
    expect(JSON.parse(kv.data["tonightly.session"]!).user.id).toBe(next.user.id);
  });

  it("after that, the copy on the phone is the changed one too, also when the older write lands last", async () => {
    const { store, kv, release, refreshed, user } = await writing();
    await store.setUser({ ...user, saidUnder18: true });
    release();
    await refreshed;
    expect(JSON.parse(kv.data["tonightly.session"]!).user.saidUnder18).toBe(true);
  });

  /** Signed in, with a change of the account that the phone is still writing. */
  async function changing() {
    const kv = memoryKv();
    const { api, store } = setup({ kv });
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    const before = store.getState();
    if (before.status !== "signedIn") throw new Error("not signed in");
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const write = kv.set;
    let held = false;
    const hold = () => {
      kv.set = async (k, v) => {
        if (k === "tonightly.session" && !held) {
          held = true;
          await gate;
        }
        return write(k, v);
      };
    };
    return { api, store, kv, hold, release, user: before.user };
  }

  it("a renewal answered while the phone writes a change of the account does not undo it", async () => {
    const { api, store, kv, user } = await changing();
    const answer = api.holdRefresh();
    const refreshed = store.refresh();
    await new Promise((r) => setTimeout(r, 0));
    // The change is written first and the renewed session after it: each write waits for the test.
    const waiting: (() => void)[] = [];
    const write = kv.set;
    kv.set = async (k, v) => {
      // Only these two wait; what is written after them goes through.
      if (k === "tonightly.session" && waiting.length < 2) await new Promise<void>((r) => waiting.push(r));
      return write(k, v);
    };
    const writes = async (n: number) => {
      for (let i = 0; i < 50 && waiting.length < n; i++) await new Promise((r) => setTimeout(r, 0));
      expect(waiting.length).toBeGreaterThanOrEqual(n);
    };
    const saved = store.setUser({ ...user, saidUnder18: true });
    await writes(1);
    answer();
    await writes(2);
    waiting[0]!();
    await saved;
    waiting[1]!();
    expect(await refreshed).toBe(true);
    expect(store.getState()).toMatchObject({ status: "signedIn", user: { saidUnder18: true } });
    expect(JSON.parse(kv.data["tonightly.session"]!).user.saidUnder18).toBe(true);
  });

  it("of two quick changes of the account the page shows the newer one, also when the first is written last", async () => {
    const { store, kv, hold, release, user } = await changing();
    hold();
    const first = store.setUser({ ...user, firstName: "Amani" });
    await store.setUser({ ...user, firstName: "Amani W" });
    release();
    await first;
    expect(store.getState()).toMatchObject({ status: "signedIn", user: { firstName: "Amani W" } });
    expect(JSON.parse(kv.data["tonightly.session"]!).user.firstName).toBe("Amani W");
  });

  it("somebody else who signs in while the phone writes a change of the account stays, here and on the phone", async () => {
    const { api, store, kv, hold, release, user } = await changing();
    hold();
    const saved = store.setUser({ ...user, saidUnder18: true });
    api.nextPerson();
    await store.startPhone(api.phone);
    const next = await store.verifyPhone(api.phone, "123456");
    release();
    await saved;
    expect(store.getState()).toMatchObject({ status: "signedIn", user: { id: next.user.id } });
    expect(JSON.parse(kv.data["tonightly.session"]!).user.id).toBe(next.user.id);
  });

  it("a sign-out while a refresh is on its way stays signed out, and the API hears about it", async () => {
    const first = setup();
    await first.store.restore();
    await first.store.startPhone(first.api.phone);
    await first.store.verifyPhone(first.api.phone, "123456");
    // Restart: no access token yet, so the first call refreshes.
    const { store, client, kv, signedOut } = setup({ api: first.api, kv: first.kv });
    await store.restore();
    const release = first.api.holdRefresh();
    const call = client.call("getMe").catch(() => null);
    const out = store.signOut();
    release();
    await Promise.all([call, out]);
    expect(store.getState().status).toBe("signedOut");
    expect(kv.data["tonightly.session"]).toBeUndefined();
    expect(first.api.callsTo("/auth/sign-out")).toHaveLength(1);
    expect(first.api.liveTokens()).toBe(0);
    expect(signedOut).toHaveLength(1);
  });

  it("signing out right after a restart still ends the session on the API", async () => {
    const first = setup();
    await first.store.restore();
    await first.store.startPhone(first.api.phone);
    await first.store.verifyPhone(first.api.phone, "123456");
    const { store } = setup({ api: first.api, kv: first.kv });
    await store.restore();
    await store.signOut();
    expect(first.api.callsTo("/auth/sign-out")).toHaveLength(1);
    expect(first.api.liveTokens()).toBe(0);
  });

  it("parallel calls that all get a 401 cause one refresh, not one each", async () => {
    const { api, store, client } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    const s = await store.verifyPhone(api.phone, "123456");
    api.expire(s.accessToken);
    await Promise.all([client.call("getMe"), client.call("getMe"), client.call("getMe"), client.call("getMe")]);
    expect(api.callsTo("/auth/refresh")).toHaveLength(1);
  });

  it("a 409 from the refresh (the API's grace window) does not end the session", async () => {
    const { api, store } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    await store.verifyPhone(api.phone, "123456");
    api.failNext(409, "conflict", "Use the newest token.");
    expect(await store.refresh()).toBe(false);
    expect(store.getState().status).toBe("signedIn");
    // Nothing newer was stored, so the same token works on the next try.
    expect(await store.refresh()).toBe(true);
  });

  it("a refresh answer lost on the way does not sign the phone out: the next try gets in", async () => {
    const { api, store, client, signedOut } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    const s = await store.verifyPhone(api.phone, "123456");
    api.expire(s.accessToken);
    api.loseRefreshAnswer();
    expect(await store.refresh()).toBe(false);
    expect(store.getState().status).toBe("signedIn");
    expect((await client.call("getMe")).id).toBe(s.user.id);
    const sent = api.callsTo("/auth/refresh").map((c) => (c.body as { refreshToken: string }).refreshToken);
    expect(sent).toEqual([s.refreshToken, s.refreshToken]);
    expect(signedOut).toEqual([]);
    expect(await store.refresh()).toBe(true);
  });

  it("a lost refresh answer, then the app is closed: it opens signed in", async () => {
    const { api, store, kv } = setup();
    await store.restore();
    await store.startPhone(api.phone);
    const s = await store.verifyPhone(api.phone, "123456");
    api.loseRefreshAnswer();
    expect(await store.refresh()).toBe(false);
    const next = setup({ api, kv });
    await next.store.restore();
    expect((await next.client.call("getMe")).id).toBe(s.user.id);
    expect(next.store.getState().status).toBe("signedIn");
  });

  it("starts a refresh from a newer token another tab stored, so the old one is never reused", async () => {
    const a = setup();
    await a.store.restore();
    await a.store.startPhone(a.api.phone);
    await a.store.verifyPhone(a.api.phone, "123456");
    // Tab B shares the storage and refreshes first.
    const b = setup({ api: a.api, kv: a.kv });
    await b.store.restore();
    expect(await b.store.refresh()).toBe(true);
    // Tab A's own token is now used; it reads B's newer one from storage first.
    expect(await a.store.refresh()).toBe(true);
    expect(a.api.callsTo("/auth/refresh").map((c) => (c.body as { refreshToken: string }).refreshToken)).toHaveLength(2);
    expect(new Set(a.api.callsTo("/auth/refresh").map((c) => (c.body as { refreshToken: string }).refreshToken)).size).toBe(2);
    expect(a.store.getState().status).toBe("signedIn");
    expect(a.api.liveTokens()).toBeGreaterThan(0);
  });

  it("marks a new account's onboarding before the app sees it, and wipes the account's data at sign-out", async () => {
    const { api, store, kv } = setup({ newAccount: true });
    await store.restore();
    await store.startPhone(api.phone);
    const s = await store.verifyPhone(api.phone, "123456");
    expect(await makePrefs(kv).onboardingPendingFor()).toBe(s.user.id);
    await kv.set(accountKeys.onboardingDraft(s.user.id), "{}");
    await kv.set(accountKeys.localAnswers(s.user.id), "{}");
    await store.signOut();
    expect(Object.keys(kv.data).filter((k) => k.includes(s.user.id) || k === "tonightly.onboarding-pending")).toEqual([]);
  });

  it("ignores a damaged saved session", async () => {
    const kv = memoryKv({ "tonightly.session": "{not json" });
    const { store } = setup({ kv });
    await store.restore();
    expect(store.getState().status).toBe("signedOut");
  });

  it("explains rate limits and network failures in plain words", () => {
    expect(messageFor(new ApiCallError(429, "rate_limited", "x", 40))).toBe("Too many tries. Try again in 40 seconds.");
    expect(messageFor(new ApiCallError(429, "rate_limited", "x", 600))).toBe("Too many tries. Try again in 10 minutes.");
    expect(messageFor(new ApiCallError(0, "network", "x"))).toMatch(/can't reach Plansy/);
    expect(messageFor(new ApiCallError(500, "internal", "stack trace here"))).toBe("That didn't work on our side. Try again in a moment.");
  });
});

describe("where the app opens", () => {
  it("shows the first-open moment once, onboarding to a new account, Tonight otherwise", async () => {
    expect(await decideStart({ firstOpenSeen: false, signedInUserId: null, pendingFor: null })).toBe("/first-open");
    expect(await decideStart({ firstOpenSeen: true, signedInUserId: null, pendingFor: null })).toBe("/tonight");
    expect(await decideStart({ firstOpenSeen: true, signedInUserId: "u1", pendingFor: "u1" })).toBe("/name");
    expect(await decideStart({ firstOpenSeen: true, signedInUserId: "u1", pendingFor: "u1", hasName: true })).toBe("/taste");
    expect(await decideStart({ firstOpenSeen: true, signedInUserId: "u2", pendingFor: "u1", hasName: true })).toBe("/tonight");
    // No name means sign-up was not finished, whatever the mark says.
    expect(await decideStart({ firstOpenSeen: true, signedInUserId: "u1", pendingFor: null })).toBe("/name");
    expect(await decideStart({ firstOpenSeen: true, signedInUserId: "u1", pendingFor: null, deletionPending: true })).toBe("/settings?page=delete");
    // A pending deletion comes first: nothing else works for that account.
    expect(await decideStart({ firstOpenSeen: true, signedInUserId: "u1", pendingFor: "u1", deletionPending: true })).toBe("/settings?page=delete");
  });

  it("keeps a stable device ID and the flags", async () => {
    const kv = memoryKv();
    const a = await deviceId(kv, () => "aaaaaaaa-1111");
    const b = await deviceId(kv, () => "bbbbbbbb-2222");
    expect(a).toBe(b);
    const prefs = makePrefs(kv);
    expect(await prefs.firstOpenSeen()).toBe(false);
    await prefs.markFirstOpenSeen();
    await prefs.setOnboardingPending("u1");
    expect(await prefs.firstOpenSeen()).toBe(true);
    expect(await prefs.onboardingPendingFor()).toBe("u1");
    await prefs.setOnboardingPending(null);
    expect(await prefs.onboardingPendingFor()).toBeNull();
  });
});
