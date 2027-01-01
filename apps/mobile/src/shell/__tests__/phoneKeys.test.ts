// pxforget: the one list of what this app keeps on the phone (shell/phoneKeys.ts) is whole, and each key on it does
// what the list says when a session ends.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as Notifications from "expo-notifications";
import { describe, expect, it, vi } from "vitest";
import { memoryKv } from "../kv.web";
import { LeavingKv } from "../leaving";
// The native file by its full name: in tests the .web.ts twin wins otherwise.
import { clearAlerts, unregisterPush } from "../notifications.ts";
import { makeClient } from "../api";
import { phoneData, phoneKeys } from "../phoneKeys";
import { SessionStore } from "../session";
import { fakeApi } from "./fakeApi";

vi.mock("expo-notifications", () => ({
  cancelScheduledNotificationAsync: vi.fn(async () => undefined),
  cancelAllScheduledNotificationsAsync: vi.fn(async () => { throw new Error("busy"); }),
  dismissAllNotificationsAsync: vi.fn(async () => undefined),
  unregisterForNotificationsAsync: vi.fn(async () => undefined),
}));

const ROOT = join(__dirname, "../../..");
const files = ["src", "app"].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|(^|[\\/])dev[\\/]/.test(f))
    .map((f) => ({ file: relative(ROOT, join(ROOT, dir, f)), text: readFileSync(join(ROOT, dir, f), "utf8").replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, "$1") })),
);

const U = "UUU";
const P = "PPP";
const listed = phoneKeys().map((k) => k.key(U, P));

/** The first argument of a call, from the text after its opening bracket. */
function firstArg(text: string): string {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c) && depth-- === 0) return text.slice(0, i).trim();
    else if (c === "," && depth === 0) return text.slice(0, i).trim();
  }
  return text;
}

/**
 * Every place that writes to the phone's store: file, and the key as it is written there. A new line here means a new
 * key or a new writer: put the key in shell/phoneKeys.ts first (it then goes at sign-out), then add the line.
 */
const WRITERS = [
  "src/features/ask/aiConsent.ts: aiKey(d.who)",
  "src/features/ask/model/caps.ts: askKeys.caps(who)",
  "src/features/ask/voice/micConsent.ts: askKeys.mic(d.who)",
  "src/features/explore/hub/location.ts: areaKey(who)",
  "src/features/explore/saveLink/kept.ts: SAVE_LINK_KEY",
  "src/features/night/data/notTold.ts: KEY",
  "src/features/night/data/squareUp.ts: nightKeys.squareUp(owner, su.planId)",
  "src/features/night/data/store.ts: nightKeys.card(card.myId, card.planId)",
  "src/features/night/data/store.ts: nightKeys.contact(userId)",
  "src/features/night/data/store.ts: nightKeys.homeSafe(userId, planId)",
  "src/features/night/data/store.ts: key",
  "src/features/night/data/store.ts: nightKeys.index(userId)",
  "src/features/night/data/store.ts: nightKeys.travel(userId, planId)",
  "src/features/onboarding/Onboarding.tsx: accountKeys.onboardingDraft(userId)",
  "src/features/onboarding/phoneKept.ts: PHONE_SAVES_KEY",
  "src/features/onboarding/phonePlans.ts: found.key",
  "src/features/onboarding/phonePlans.ts: free.key",
  "src/features/onboarding/phonePlans.ts: key",
  "src/features/onboarding/save.ts: accountKeys.localAnswers(d.userId)",
  "src/features/onboarding/terms.ts: termsKey(userId)",
  "src/features/plan/data/outbox.ts: indexKey(userId)",
  "src/features/plan/data/outbox.ts: key(userId, planId)",
  "src/features/plan/data/remindSheet.ts: remindSheetKey(userId)",
  "src/features/settings/Account.tsx: accountKeys.localAnswers(userId)",
  "src/features/settings/appearance.ts: REDUCE_MOTION_KEY",
  "src/features/settings/appearance.ts: THEME_KEY",
  "src/features/settings/lowData.ts: KEY",
  "src/features/suggest/afterSave/controller.ts: afterSaveKeys.lastTray(this.o.who)",
  "src/features/suggest/afterSave/controller.ts: afterSaveKeys.settings(this.o.who)",
  "src/features/tonight/TonightScreen.tsx: heldKey",
  "src/shell/arrival.ts: RETURN_KEY",
  "src/shell/device.ts: KEY",
  "src/shell/leaving.ts: LEAVING_KEY",
  "src/shell/leaving.ts: key",
  "src/shell/prefs.ts: FIRST_OPEN_KEY",
  "src/shell/prefs.ts: PENDING_KEY",
  "src/shell/push.ts: PUSH_KEY",
  "src/shell/push.ts: PUSH_STOP_KEY",
  "src/shell/session.ts: KEY",
];

describe("every key on the phone is on the list", () => {
  it("each key written out in the code", () => {
    const missing: string[] = [];
    let seen = 0;
    for (const { file, text } of files) {
      for (const m of text.matchAll(/(["'`])((?:tonightly|plansy)\.[^"'`]*)\1/g)) {
        seen++;
        // `…${userId}.${planId}` → a pattern in which each filled-in part may be anything.
        const parts = m[2]!.split(/\$\{[^}]*\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
        const shape = new RegExp(`^${parts.join("[^.]+")}`);
        if (!listed.some((k) => shape.test(k))) missing.push(`${file}: ${m[2]}`);
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });

  it("each place that writes to the store", () => {
    const found = new Set<string>();
    for (const { file, text } of files) for (const m of text.matchAll(/\b(?:\w*[kK]v|\w*[sS]tore|base)\??\.set\(|(?<!function )\bkeepForPlan\((?:[^,]+,){3}/g)) found.add(`${file}: ${firstArg(text.slice(m.index + m[0].length))}`);
    expect([...found].sort()).toEqual([...WRITERS].sort());
  });

  it("nothing goes round the store: the phone's storage is touched in shell/kv only", () => {
    const direct = files.filter(({ text }) => /\blocalStorage\b|\bsessionStorage\b|expo-secure-store|async-storage|expo-sqlite|\bmmkv\b/i.test(text)).map((f) => f.file);
    expect(direct.sort()).toEqual(["src/shell/kv.ts", "src/shell/kv.web.ts"]);
  });

  it("no key is listed twice, and one with an account in it never says it stays", () => {
    expect(new Set(listed).size).toBe(listed.length);
    for (const k of phoneKeys()) {
      const key = k.key(U, P);
      expect([k.what, key.includes(U), key.includes(P)]).toEqual([k.what, k.scope === "account" || k.scope === "plan", k.scope === "plan"]);
    }
  });
});

describe("each key does what the list says", () => {
  it("one person's keys go; the phone's own, and another account's, stay", async () => {
    const api = fakeApi({ firstName: "Amani" });
    const kv = memoryKv();
    const deps = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test" };
    const alerts = vi.fn(async () => undefined);
    const store = new SessionStore({ kv: LeavingKv.of(kv, phoneData), deviceId: deps.deviceId, platform: "ios", makeClient: (t) => makeClient(t, deps), clearAlerts: alerts });
    await store.restore();
    await store.startPhone(api.phone);
    const { user } = await store.verifyPhone(api.phone, "123456");
    const other = "dddddddd-0000-4000-8000-000000000004";
    const fill = (id: string, scopes: string[]) => {
      for (const k of phoneKeys()) {
        if (!scopes.includes(k.scope) || k.what.startsWith("the sign-in") || k.key(id, P) === "tonightly.leaving") continue;
        kv.data[k.key(id, P)] = k.scope === "owner" ? id : k.what.startsWith("list of") ? JSON.stringify([P]) : "x";
      }
    };
    fill(user.id, ["account", "plan", "owner", "shared", "phone"]);
    fill(other, ["account", "plan"]);
    const stays = phoneKeys().filter((k) => k.scope === "phone").map((k) => k.key("", "")).filter((k) => k !== "tonightly.leaving");
    const others = Object.keys(kv.data).filter((k) => k.includes(other));
    await store.signOut();
    expect(Object.keys(kv.data).sort()).toEqual([...stays, ...others].sort());
    expect(alerts).toHaveBeenCalledTimes(1);
  });

  it("on a phone: alerts set and showing go, each tried even when one fails, and pushes stop", async () => {
    await clearAlerts();
    expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
    await unregisterPush();
    expect(Notifications.unregisterForNotificationsAsync).toHaveBeenCalled();
  });

  it("a finished clearing does not cancel the alerts of whoever is signed in by then", async () => {
    const other = "dddddddd-0000-4000-8000-000000000004";
    const kv = memoryKv({
      "tonightly.leaving": JSON.stringify({ ids: [other], keys: [] }),
      [`tonightly.night.contact.${other}`]: "x",
      "tonightly.session": JSON.stringify({ refreshToken: "r", sessionId: "s", user: { id: "me" } }),
    });
    const alerts = vi.fn(async () => undefined);
    const store = new SessionStore({ kv: LeavingKv.of(kv, phoneData), deviceId: "d", platform: "ios", makeClient: () => ({ call: async () => { throw new Error("no"); } }) as never, clearAlerts: alerts });
    await store.restore();
    expect(store.getState().status).toBe("signedIn");
    expect(alerts).not.toHaveBeenCalled();
    expect(Object.keys(kv.data)).toEqual(["tonightly.session"]);
  });

  it("a phone that never answers holds up neither the sign-out nor the next start, and nothing is shown", async () => {
    const api = fakeApi({ firstName: "Amani" });
    const mem = memoryKv();
    const key = (id: string) => `tonightly.night.contact.${id}`;
    const kv = { get: mem.get, set: mem.set, remove: (k: string) => (k.includes("contact") ? new Promise<void>(() => undefined) : mem.remove(k)) };
    const make = () => {
      const wrapped = LeavingKv.of(kv, phoneData);
      return { wrapped, store: new SessionStore({ kv: wrapped, deviceId: "device-abc-123", platform: "ios", clearLimitMs: 20, clearAlerts: async () => undefined, makeClient: (t) => makeClient(t, { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test" }) }) };
    };
    const a = make();
    await a.store.restore();
    await a.store.startPhone(api.phone);
    const { user } = await a.store.verifyPhone(api.phone, "123456");
    await a.wrapped.set(key(user.id), "x");
    await a.store.signOut();
    expect(a.store.getState().status).toBe("signedOut");
    const b = make();
    await b.store.restore();
    expect(b.store.getState().status).toBe("signedOut");
    expect(mem.data[key(user.id)]).toBe("x");
    expect(await b.wrapped.get(key(user.id))).toBeNull();
  });

  it.each(["the same person", "someone else"])("a clearing that wakes up late leaves %s, signed in by then, alone", async (who) => {
    const api = fakeApi({ firstName: "Amani" });
    const kv = memoryKv();
    const wrapped = LeavingKv.of(kv, phoneData);
    let wake!: () => void;
    const stopPush = vi.fn(async () => undefined);
    const store = new SessionStore({ kv: wrapped, deviceId: "device-abc-123", platform: "ios", clearLimitMs: 20, clearAlerts: async () => undefined, stopPush, onLeaving: () => new Promise<void>((r) => (wake = r)), makeClient: (t) => makeClient(t, { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test" }) });
    const other = "dddddddd-0000-4000-8000-000000000004";
    // The stand-in API has one account, so an earlier person is written by hand.
    if (who === "someone else") kv.data["tonightly.session"] = JSON.stringify({ refreshToken: "r", sessionId: "s", user: { id: other, firstName: "Otieno" } });
    await store.restore();
    await store.startPhone(api.phone);
    if (who === "the same person") await store.verifyPhone(api.phone, "123456");
    const old = who === "someone else" ? other : store.accountId()!;
    await wrapped.set(`tonightly.night.contact.${old}`, "x");
    api.endAll();
    await store.refresh();
    expect(store.getState().status).toBe("signedOut");
    await store.startPhone(api.phone);
    const { user } = await store.verifyPhone(api.phone, "123456");
    expect(kv.data[`tonightly.night.contact.${old}`]).toBeUndefined();
    await wrapped.set(`tonightly.night.contact.${user.id}`, "new");
    wake();
    await new Promise((r) => setTimeout(r, 30));
    expect(JSON.parse(kv.data["tonightly.session"]!).user.id).toBe(user.id);
    expect(await wrapped.get(`tonightly.night.contact.${user.id}`)).toBe("new");
    expect(stopPush).not.toHaveBeenCalled();
  });

  it("a damaged note is no reason to stop", async () => {
    const kv = LeavingKv.of(memoryKv({ "tonightly.leaving": "{nope" }));
    await kv.load();
    expect(kv.unfinished).toBe(false);
  });
});
