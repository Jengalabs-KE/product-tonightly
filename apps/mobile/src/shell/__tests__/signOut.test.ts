/**
 * What happens to the night when a session ends on a phone two people share. Through the app's own start and sign-out
 * (`bootShell`), with two made-up accounts on one made-up API.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Platform } from "react-native";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeHubCaller } from "@/src/features/explore/hub/call";
import { makeB17Client } from "@/src/features/me/data/caller";
import { stopHomeSafeRetries, tellCrewOutcome } from "@/src/features/night/data/homeSafeTell";
import { loadContact, loadHomeSafe, nightKeys, saveContact, saveHomeSafe, saveTravel } from "@/src/features/night/data/store";
import { flushOutbox, queueVote } from "@/src/features/plan/data/outbox";
import { makeSeenClient } from "@/src/features/seen/client";
import { memoryKv } from "../kv.web";
import { signedInAs } from "../session";
import { bootShell } from "../Shell";

const alerts = vi.hoisted(() => ({ cancel: vi.fn(async (_id: string) => undefined) }));
vi.mock("expo-notifications", () => ({ cancelScheduledNotificationAsync: alerts.cancel }));

const A = { id: "aaaaaaaa-0000-4000-8000-000000000001", phone: "+254000000001" };
const B = { id: "bbbbbbbb-0000-4000-8000-000000000002", phone: "+254000000002" };
const PLAN = "cccccccc-0000-4000-8000-000000000001";
const HOME = { on: true, at: 1, homeAt: 2, snoozedAt: null, told: false };

/** Sign-in for the two accounts. Every other route answers `{}`, unless a test holds it. */
function sharedApi() {
  let n = 0;
  const live = new Map<string, string>(); // access token -> account
  const refresh = new Map<string, string>();
  const got: Array<{ path: string; as: string | undefined }> = [];
  let hold: { path: RegExp; wait: Promise<void> } | null = null;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const session = (id: string) => {
    const [a, r] = [`access-${++n}`, `refresh-${n}`];
    live.set(a, id);
    refresh.set(r, id);
    return { accessToken: a, refreshToken: r, expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionId: `s-${n}`, isNewAccount: false, user: { id, firstName: "Made-up" } };
  };
  const refuse = () => json(401, { error: { code: "unauthorised", message: "Sign in first." } });
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string>) : {};
    const token = (init?.headers as Record<string, string>).authorization?.replace("Bearer ", "");
    if (path === "/auth/otp/verify") return json(200, session(body.phone === A.phone ? A.id : B.id));
    if (path === "/auth/refresh") {
      if (hold?.path.test(path)) await hold.wait;
      const id = refresh.get(body.refreshToken!);
      refresh.delete(body.refreshToken!);
      return id ? json(200, session(id)) : json(401, { error: { code: "session_ended", message: "You were signed out. Sign in again." } });
    }
    if (path.startsWith("/auth/") || path.startsWith("/events")) return json(200, { ok: true });
    got.push({ path, as: token ? live.get(token) : undefined });
    if (hold?.path.test(path)) await hold.wait;
    // Read after the wait: the sign-in may have ended while the call was on its way.
    return token && live.has(token) ? json(200, {}) : refuse();
  }) as typeof fetch;
  return {
    fetch: fetchImpl,
    got,
    endAll(id: string) {
      for (const m of [live, refresh]) for (const [t, who] of m) if (who === id) m.delete(t);
    },
    /** This token ran out; the session itself goes on. */
    expireToken: (t: string) => void live.delete(t),
    hold(path: RegExp): () => void {
      let open!: () => void;
      hold = { path, wait: new Promise<void>((r) => (open = r)) };
      return () => {
        hold = null;
        open();
      };
    },
  };
}

async function phone() {
  const api = sharedApi();
  const data = memoryKv();
  const deps = await bootShell({ kv: data, fetch: api.fetch, baseUrl: "http://api.test" });
  const { session, kv } = deps;
  await session.verifyPhone(A.phone, "123456");
  return { api, data, deps, session, kv, keptFor: (id: string) => Object.keys(data.data).filter((k) => k.includes(id)) };
}

async function aNight(kv: Awaited<ReturnType<typeof phone>>["kv"], id: string) {
  await saveContact(kv, id, { name: "Made-up Contact", phone: "+254000000009" });
  await saveHomeSafe(kv, id, PLAN, HOME);
  await saveTravel(kv, id, PLAN, 20);
  await kv.set(nightKeys.card(id, PLAN), "{}");
  await kv.set(nightKeys.squareUp(id, PLAN), "{}");
  await queueVote(kv, id, PLAN, "p1", { value: "in", via: "list", at: 1 });
}

const os = Platform.OS;
beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  Platform.OS = os;
  stopHomeSafeRetries();
});

describe("signing out clears the night from the phone", () => {
  it("the contact, cards, checks, trip time and unsent votes go, their alerts are cancelled, and nobody else's go", async () => {
    const { session, kv, keptFor } = await phone();
    await aNight(kv, A.id);
    await saveContact(kv, B.id, { name: "Another Contact", phone: "+254000000008" });
    expect(keptFor(A.id).length).toBeGreaterThan(5);
    Platform.OS = "ios";
    await session.signOut();
    expect(keptFor(A.id)).toEqual([]);
    expect(alerts.cancel).toHaveBeenCalledWith(`homesafe-${PLAN}-0`);
    expect(alerts.cancel).toHaveBeenCalledWith(`homesafe-${PLAN}-1`);
    expect(await loadContact(kv, B.id)).not.toBeNull();
  });

  it("also when the server ends the session, and when someone else signs in over it", async () => {
    const one = await phone();
    await aNight(one.kv, A.id);
    one.api.endAll(A.id);
    await one.session.refresh();
    expect(one.session.getState().status).toBe("signedOut");
    expect(one.keptFor(A.id)).toEqual([]);

    const two = await phone();
    await aNight(two.kv, A.id);
    await two.session.verifyPhone(B.phone, "123456");
    expect(two.keptFor(A.id)).toEqual([]);
  });

  it("an answer that comes after sign-out writes nothing back, and the same person's next night is kept", async () => {
    const { session, kv, keptFor } = await phone();
    await aNight(kv, A.id);
    await session.signOut();
    await saveHomeSafe(kv, A.id, PLAN, HOME);
    await saveContact(kv, A.id, { name: "Made-up Contact", phone: "+254000000009" });
    expect(keptFor(A.id)).toEqual([]);
    await session.verifyPhone(A.phone, "123456");
    await saveHomeSafe(kv, A.id, PLAN, HOME);
    expect((await loadHomeSafe(kv, A.id, PLAN)).homeAt).toBe(2);
  });

  it("a save still on its way at sign-out is cleared too", async () => {
    const api = sharedApi();
    const data = memoryKv();
    let slow: (() => void) | null = null;
    const store = { ...data, set: async (k: string, v: string) => {
      if (k === nightKeys.contact(A.id)) await new Promise<void>((r) => (slow = r));
      return data.set(k, v);
    } };
    const { session, kv } = await bootShell({ kv: store, fetch: api.fetch, baseUrl: "http://api.test" });
    await session.verifyPhone(A.phone, "123456");
    const saving = saveContact(kv, A.id, { name: "Made-up Contact", phone: "+254000000009" });
    const out = session.signOut();
    await vi.waitFor(() => expect(data.data["tonightly.session"]).toBeUndefined());
    slow!();
    await Promise.all([saving, out]);
    expect(Object.keys(data.data).filter((k) => k.includes(A.id))).toEqual([]);
  });
});

describe("an \"I'm home\" still waiting when the server ends the session", () => {
  const sent = (api: Awaited<ReturnType<typeof phone>>["api"]) => api.got.filter((c) => c.path.includes("home-safe")).map((c) => c.as);
  /** The tap never got through, and then the server ended the session. */
  async function ended(home = { ...HOME, homeAt: Date.now() }) {
    const p = await phone();
    await aNight(p.kv, A.id);
    await saveHomeSafe(p.kv, A.id, PLAN, home);
    p.api.endAll(A.id);
    await p.session.refresh();
    expect(p.session.getState().status).toBe("signedOut");
    return p;
  }

  it("is sent when the same person signs in again, once, with no night screen open", async () => {
    const { api, session, kv, data } = await ended();
    await session.verifyPhone(A.phone, "123456");
    await vi.waitFor(() => expect(sent(api)).toEqual([A.id]));
    await vi.waitFor(async () => expect((await loadHomeSafe(kv, A.id, PLAN)).told).toBe(true));
    expect(data.data["tonightly.night.not-told"]).toBeUndefined();
  });

  it("keeps only the plan and the time of the tap, also after the app was closed", async () => {
    const { api, data } = await ended();
    const kept = JSON.parse(data.data["tonightly.night.not-told"]!) as Record<string, unknown>;
    expect(kept).toEqual({ userId: A.id, homes: [{ planId: PLAN, at: expect.any(Number) }], checkOff: false });
    stopHomeSafeRetries();
    const again = await bootShell({ kv: data, fetch: api.fetch, baseUrl: "http://api.test" });
    await again.session.verifyPhone(A.phone, "123456");
    await vi.waitFor(() => expect(sent(api)).toEqual([A.id]));
  });

  it("is deleted, never sent, when someone else signs in", async () => {
    const { api, session, data } = await ended();
    await session.verifyPhone(B.phone, "123456");
    expect(data.data["tonightly.night.not-told"]).toBeUndefined();
    await session.signOut();
    await session.verifyPhone(A.phone, "123456");
    await new Promise((r) => setTimeout(r, 20));
    expect(sent(api)).toEqual([]);
  });

  it("is not sent once the night is long over, and stays on the phone so the person can be told", async () => {
    const { api, session, data } = await ended({ ...HOME, homeAt: Date.now() - 13 * 3600_000 });
    await session.verifyPhone(A.phone, "123456");
    await new Promise((r) => setTimeout(r, 20));
    expect(sent(api)).toEqual([]);
    expect(data.data["tonightly.night.not-told"]).toContain(PLAN);
  });

  it("nothing is kept when the person chose to sign out", async () => {
    const { session, kv, data } = await phone();
    await aNight(kv, A.id);
    await session.signOut();
    expect(data.data["tonightly.night.not-told"]).toBeUndefined();
  });

  it("a \"Home safe?\" check that was set is remembered as switched off", async () => {
    const { data } = await ended({ ...HOME, at: Date.now() + 3600_000, homeAt: null as unknown as number });
    expect(JSON.parse(data.data["tonightly.night.not-told"]!)).toEqual({ userId: A.id, homes: [], checkOff: true });
  });
});

it("the small flags load nothing of the phone's own packages, so the API tests that use them still load and type check", () => {
  const source = readFileSync(join(__dirname, "../prefs.ts"), "utf8");
  expect(source.match(/^import (?!type).*/gm)).toBeNull();
});

describe("a message is only ever sent as the person who sent it", () => {
  it("a slow 'I'm home' whose sign-in has ended is not sent again as the next person, nor recorded as told", async () => {
    const { api, deps, session, kv, keptFor } = await phone();
    await saveHomeSafe(kv, A.id, PLAN, { ...HOME, homeAt: Date.now() });
    const open = api.hold(/home-safe/);
    const told = tellCrewOutcome(deps.api, kv, A.id, PLAN, signedInAs(session, A.id));
    await vi.waitFor(() => expect(api.got).toHaveLength(1));
    await session.signOut();
    api.endAll(A.id);
    await session.verifyPhone(B.phone, "123456");
    open();
    expect(await told).toBe("waiting");
    expect(api.got.map((c) => c.as)).toEqual([A.id]);
    expect(keptFor(A.id)).toEqual([]);
  });

  it("a call still waiting for its sign-in to refresh is not sent as the next person", async () => {
    const { api, deps, session } = await phone();
    session.invalidateAccess();
    const open = api.hold(/refresh/);
    const call = deps.api.call("nightHere", { params: { planId: PLAN } }).then(() => "sent", () => "not sent");
    await session.verifyPhone(B.phone, "123456");
    open();
    expect(await call).toBe("not sent");
    expect(api.got).toEqual([]);
  });

  it("the same person still gets the one retry", async () => {
    const { api, deps, session } = await phone();
    const token = await session.getAccessToken();
    const open = api.hold(/night/);
    const call = deps.api.call("nightHere", { params: { planId: PLAN } });
    await vi.waitFor(() => expect(api.got).toHaveLength(1));
    api.expireToken(token!);
    open();
    await call;
    expect(api.got).toHaveLength(2);
  });

  it.each(["Me", "Seen", "Explore"])("the same holds for the calls of %s", async (which) => {
    const { api, session } = await phone();
    vi.stubGlobal("fetch", api.fetch);
    try {
      const [d, url] = ["device-abc-123", "http://api.test"];
      const send = which === "Me" ? () => makeB17Client(session, d, url).call("getAccountDeletion")
        : which === "Seen" ? () => makeSeenClient(session, d, url).call("createInviteLink")
          : () => makeHubCaller({ session, deviceId: d, baseUrl: url })("listPlaceTakes", { params: { placeId: PLAN } });
      const open = api.hold(/./);
      const call = Promise.resolve(send()).then(() => "sent", (e: unknown) => e);
      await vi.waitFor(() => expect(api.got).toHaveLength(1));
      api.endAll(A.id);
      await session.verifyPhone(B.phone, "123456");
      open();
      expect(await call).toMatchObject({ status: 401 });
      expect(api.got.map((c) => c.as)).toEqual([A.id]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("votes still queued stop when the person signs out part-way, and are not cast by the next one", async () => {
    const { api, deps, session, kv, keptFor } = await phone();
    await queueVote(kv, A.id, PLAN, "p1", { value: "in", via: "list", at: 1 });
    await queueVote(kv, A.id, PLAN, "p2", { value: "pass", via: "list", at: 2 });
    const open = api.hold(/vote/);
    const flushing = flushOutbox(deps.api, kv, A.id, PLAN, undefined, signedInAs(session, A.id));
    await vi.waitFor(() => expect(api.got).toHaveLength(1));
    await session.signOut();
    await session.verifyPhone(B.phone, "123456");
    open();
    await flushing;
    expect(api.got.map((c) => c.as)).toEqual([A.id]);
    expect(keptFor(A.id)).toEqual([]);
  });
});
