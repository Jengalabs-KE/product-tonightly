// iOS keeps the keychain after the app is deleted: a new install must not open signed in as whoever was
// there before. The app's own files do go with it, so a missing mark in them means a new install.
import { Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient } from "../api";
import { SessionStore } from "../session";
import { bootShell } from "../Shell";
import { fakeApi } from "./fakeApi";

const disk = vi.hoisted(() => ({ files: new Map<string, string>(), full: false }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///documents/",
  cacheDirectory: "file:///cache/",
  deleteAsync: vi.fn(async () => undefined),
  getInfoAsync: vi.fn(async (uri: string) => ({ exists: disk.files.has(uri) })),
  writeAsStringAsync: vi.fn(async (uri: string, text: string) => {
    if (disk.full) throw new Error("no space");
    disk.files.set(uri, text);
  }),
}));

const os = Platform.OS;
beforeEach(() => {
  disk.files.clear();
  disk.full = false;
  localStorage.clear();
});
afterEach(() => {
  (Platform as { OS: string }).OS = os;
  vi.unstubAllGlobals();
});

/** A phone someone signed in on, whose keychain (here localStorage) then outlives the app's files. */
async function signedInBefore() {
  const api = fakeApi({ newAccount: false, firstName: "Amani" });
  vi.stubGlobal("fetch", api.fetch);
  const { kv } = await import("../kv");
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test" };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.phone);
  await session.verifyPhone(api.phone, "123456");
  await kv.set("tonightly.first-open-seen", "1");
  api.calls.length = 0;
  return { api, boot: () => bootShell({ fetch: api.fetch, baseUrl: "http://api.test" }) };
}

describe("a new install on an iPhone", () => {
  it("starts signed out and as new, and ends the old session on the API", async () => {
    const phone = await signedInBefore();
    (Platform as { OS: string }).OS = "ios";
    const shell = await phone.boot();
    expect(shell.session.getState().status).toBe("signedOut");
    expect(await shell.prefs.firstOpenSeen()).toBe(false);
    expect(localStorage.getItem("tonightly.session")).toBeNull();
    await vi.waitFor(() => expect(phone.api.callsTo("/auth/sign-out")).toHaveLength(1));
  });

  it("happens once: the next start keeps the sign-in", async () => {
    const phone = await signedInBefore();
    (Platform as { OS: string }).OS = "ios";
    await (await phone.boot()).session.startPhone(phone.api.phone);
    const shell = await phone.boot();
    await shell.session.verifyPhone(phone.api.phone, "123456");
    expect((await phone.boot()).session.getState().status).toBe("signedIn");
  });

  it("is not guessed at when the app's files cannot be written: nobody is signed out", async () => {
    const phone = await signedInBefore();
    (Platform as { OS: string }).OS = "ios";
    disk.full = true;
    expect((await phone.boot()).session.getState().status).toBe("signedIn");
  });

  it("leaves other phones alone: Android removes the keys itself", async () => {
    const phone = await signedInBefore();
    (Platform as { OS: string }).OS = "android";
    expect((await phone.boot()).session.getState().status).toBe("signedIn");
  });
});
