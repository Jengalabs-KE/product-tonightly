// Whose plan alerts come to this phone, through the app's own start, sign-in and sign-out. Made-up people and numbers.
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as Notifications from "expo-notifications";
import { memoryKv } from "../kv.web";
import { bootShell } from "../Shell";

vi.mock("expo-notifications", () => ({
  cancelScheduledNotificationAsync: vi.fn(async () => undefined),
  cancelAllScheduledNotificationsAsync: vi.fn(async () => undefined),
  dismissAllNotificationsAsync: vi.fn(async () => undefined),
  unregisterForNotificationsAsync: vi.fn(),
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
  getExpoPushTokenAsync: vi.fn(),
}));
// The phone's own file: in tests the .web.ts twin wins otherwise.
vi.mock("../notifications", async () => await vi.importActual("../notifications.ts"));

const A = { id: "aaaaaaaa-0000-4000-8000-000000000001", phone: "+254000000001" };
const B = { id: "bbbbbbbb-0000-4000-8000-000000000002", phone: "+254000000002" };

/** Two accounts, and the API's list of push addresses (one owner per address, as in users/routes.ts). */
function makeApi(said: Record<string, boolean>) {
  let n = 0;
  const live = new Map<string, string>();
  const devices = new Map<string, { id: string; owner: string }>();
  const state = { down: false, holdRegister: null as Promise<void> | null };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    if (state.down) throw new TypeError("no connection");
    const path = new URL(url).pathname;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string>) : {};
    const method = init?.method ?? "GET";
    const token = (init?.headers as Record<string, string>).authorization?.replace("Bearer ", "") ?? "";
    if (path === "/auth/otp/verify") {
      const id = body.phone === A.phone ? A.id : B.id;
      live.set(`access-${++n}`, id);
      return json(200, { accessToken: `access-${n}`, refreshToken: `refresh-${n}`, expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionId: `s-${n}`, isNewAccount: false, user: { id, firstName: "Made-up" } });
    }
    if (path === "/auth/refresh") {
      const id = JSON.parse(kv.data["tonightly.session"]!).user.id as string;
      live.set(`access-${++n}`, id);
      return json(200, { accessToken: `access-${n}`, refreshToken: `refresh-${n}`, expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionId: `s-${n}`, isNewAccount: false, user: { id, firstName: "Made-up" } });
    }
    const who = live.get(token);
    if (!who) return json(401, { error: { code: "unauthorised", message: "Sign in first." } });
    if (path === "/auth/sign-out") live.delete(token);
    if (path === "/me/consents") return json(200, { consents: who in said ? [{ type: "notifications", granted: said[who] }] : [] });
    if (path === "/me/devices" && method === "POST") {
      if (state.holdRegister) await state.holdRegister;
      const d = { id: `dddddddd-0000-4000-8000-00000000000${++n % 10}`, owner: who };
      devices.set(body.pushToken!, d);
      return json(200, { device: { id: d.id, platform: "ios", appVersion: null, lastSeen: new Date().toISOString() } });
    }
    if (path.startsWith("/me/devices/")) for (const [t, d] of devices) if (path.endsWith(d.id) && d.owner === who) devices.delete(t);
    return json(200, { ok: true });
  }) as typeof fetch;
  const kv = memoryKv();
  const start = () => bootShell({ kv, fetch: fetchImpl, baseUrl: "http://api.test" });
  return { kv, state, start, owners: () => [...devices.values()].map((d) => d.owner) };
}

const m = vi.mocked(Notifications);
const quiet = () => new Promise((r) => setTimeout(r, 40));
beforeEach(() => {
  vi.clearAllMocks();
  m.unregisterForNotificationsAsync.mockReset().mockResolvedValue(undefined as never);
  m.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
  m.getExpoPushTokenAsync.mockResolvedValue({ data: "ExponentPushToken[made-up]" } as never);
});

describe("the last person's push alerts stop", () => {
  it("a sign-out takes the phone off their list at the API", async () => {
    const api = makeApi({ [A.id]: true });
    const { session } = await api.start();
    await session.verifyPhone(A.phone, "1");
    await vi.waitFor(() => expect(api.owners()).toEqual([A.id]));
    await quiet();
    await session.signOut();
    expect(api.owners()).toEqual([]);
    expect(Object.keys(api.kv.data).filter((k) => k.includes("push"))).toEqual([]);
  });

  it("a stop that failed is tried again at the next start, until it works", async () => {
    const api = makeApi({});
    const { session } = await api.start();
    await session.verifyPhone(A.phone, "1");
    m.unregisterForNotificationsAsync.mockRejectedValue(new Error("no connection"));
    api.state.down = true;
    await session.signOut();
    expect(session.getState().status).toBe("signedOut");
    await api.start();
    await quiet();
    m.unregisterForNotificationsAsync.mockReset().mockResolvedValue(undefined as never);
    await api.start();
    await vi.waitFor(() => expect(m.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1));
    await quiet();
    await api.start();
    await quiet();
    expect(m.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
  });

  it("a stop that failed is tried again when the next person signs in, who said no", async () => {
    const api = makeApi({ [B.id]: false });
    const { session } = await api.start();
    await session.verifyPhone(A.phone, "1");
    await quiet();
    m.unregisterForNotificationsAsync.mockRejectedValueOnce(new Error("no connection"));
    await session.signOut();
    expect(m.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    await session.verifyPhone(B.phone, "1");
    await vi.waitFor(() => expect(m.unregisterForNotificationsAsync).toHaveBeenCalledTimes(2));
    expect(api.owners()).toEqual([]);
  });

  it("a registration still on its way at the sign-out is taken back", async () => {
    const api = makeApi({ [A.id]: true });
    let go!: () => void;
    api.state.holdRegister = new Promise<void>((r) => (go = r));
    const { session } = await api.start();
    await session.verifyPhone(A.phone, "1");
    await vi.waitFor(() => expect(m.getExpoPushTokenAsync).toHaveBeenCalled());
    const out = session.signOut();
    go();
    await out;
    expect(api.owners()).toEqual([]);
  });

  it("a stop that hangs does not keep the rest of their data on the phone", async () => {
    const api = makeApi({});
    const { session, kv } = await api.start();
    await session.verifyPhone(A.phone, "1");
    await kv.set(`tonightly.night.contact.${A.id}`, "x");
    let free!: () => void;
    m.unregisterForNotificationsAsync.mockReturnValue(new Promise<void>((r) => (free = r)) as never);
    const out = session.signOut();
    await vi.waitFor(() => expect(Object.keys(api.kv.data).filter((k) => k.includes(A.id))).toEqual([]), 1000);
    free();
    await out;
  });
});

describe("the person who signs in gets their own push alerts", () => {
  it("the same person signing in again is put back on their list, without being asked", async () => {
    const api = makeApi({ [A.id]: true });
    const { session } = await api.start();
    await session.verifyPhone(A.phone, "1");
    await session.signOut();
    await session.verifyPhone(A.phone, "1");
    await vi.waitFor(() => expect(api.owners()).toEqual([A.id]));
    expect(m.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("also at app start, when they are signed in already", async () => {
    const api = makeApi({ [A.id]: true });
    m.getPermissionsAsync.mockResolvedValue({ granted: false } as never);
    const { session } = await api.start();
    await session.verifyPhone(A.phone, "1");
    await quiet();
    expect(api.owners()).toEqual([]);
    m.getPermissionsAsync.mockResolvedValue({ granted: true } as never); // allowed since, in the phone's settings
    await api.start();
    await vi.waitFor(() => expect(api.owners()).toEqual([A.id]));
  });

  it("not when they said no, never answered, or the phone does not allow it", async () => {
    for (const [said, granted] of [[{ [A.id]: false }, true], [{}, true], [{ [A.id]: true }, false]] as const) {
      const api = makeApi(said);
      m.getPermissionsAsync.mockResolvedValue({ granted } as never);
      const { session } = await api.start();
      await session.verifyPhone(A.phone, "1");
      await quiet();
      expect(api.owners()).toEqual([]);
    }
    expect(m.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(m.getExpoPushTokenAsync).not.toHaveBeenCalled(); // asking for the address starts pushes again
  });
});
