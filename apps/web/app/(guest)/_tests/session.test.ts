import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@tonightly/contracts";
import { _resetApiForTests, call, getToken } from "../_lib/api";
import { _resetStoreForTests, clearSession, deviceId, readSession, saveSession } from "../_lib/store";

const UID = "11111111-1111-4111-8111-111111111111";
function session(n: number, over: Partial<Session> = {}): Session {
  const now = Date.now();
  return {
    accessToken: `access-${n}`,
    refreshToken: `refresh-token-number-${n}-xxxxxxxx`,
    expiresAt: new Date(now + 15 * 60_000).toISOString(),
    sessionEndsAt: new Date(now + 7 * 86_400_000).toISOString(),
    sessionId: "22222222-2222-4222-8222-222222222222",
    isNewAccount: false,
    user: { id: UID, kind: "guest", firstName: "Imani", handle: null, photoPath: null, cityId: null, language: "en", declared18Plus: false, hasPhone: true, staffRoles: [], createdAt: new Date(now).toISOString() },
    ...over,
  };
}

function fakeStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), _m: m };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let storage: ReturnType<typeof fakeStorage>;
beforeEach(() => {
  storage = fakeStorage();
  vi.stubGlobal("window", { localStorage: storage });
  _resetStoreForTests();
  _resetApiForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the stored session", () => {
  it("keeps the refresh token, never the access token", () => {
    saveSession(session(1));
    const raw = storage._m.get("tn.guest.session.v1")!;
    expect(raw).toContain("refresh-token-number-1");
    expect(raw).not.toContain("access-1");
    expect(readSession()?.userId).toBe(UID);
  });
  it("ends when the guest session ends", () => {
    saveSession(session(1, { sessionEndsAt: new Date(Date.now() - 1000).toISOString() }));
    expect(readSession()).toBeNull();
  });
  it("ignores junk and clears", () => {
    storage.setItem("tn.guest.session.v1", "{oops");
    expect(readSession()).toBeNull();
    saveSession(session(1));
    clearSession();
    expect(readSession()).toBeNull();
  });
  it("uses the newest session from memory when storage is full", () => {
    saveSession(session(1));
    storage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    saveSession(session(2));
    expect(readSession()?.refreshToken).toBe("refresh-token-number-2-xxxxxxxx");
  });
  it("keeps one device ID per browser", () => {
    const a = deviceId();
    expect(a).toMatch(/^web-[0-9a-f]{32}$/);
    expect(deviceId()).toBe(a);
  });
});

describe("tokens", () => {
  it("uses the access token while it is fresh", async () => {
    saveSession(session(1));
    expect(await getToken()).toBe("access-1");
  });

  it("refreshes once for many callers, and stores the new refresh token", async () => {
    saveSession(session(1, { expiresAt: new Date(Date.now() + 10_000).toISOString() })); // under 30 s left
    const fetchMock = vi.fn(async () => json(200, session(2)));
    vi.stubGlobal("fetch", fetchMock);
    const [a, b] = await Promise.all([getToken(), getToken()]);
    expect(a).toBe("access-2");
    expect(b).toBe("access-2");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readSession()?.refreshToken).toBe("refresh-token-number-2-xxxxxxxx");
  });

  it("signs out when the refresh token is refused", async () => {
    saveSession(session(1, { expiresAt: new Date(Date.now() - 1000).toISOString() }));
    vi.stubGlobal("fetch", vi.fn(async () => json(401, { error: { code: "session_ended", message: "Sign in again." } })));
    expect(await getToken()).toBeNull();
    expect(readSession()).toBeNull();
  });

  it("keeps the session when the network drops during a refresh", async () => {
    saveSession(session(1, { expiresAt: new Date(Date.now() - 1000).toISOString() }));
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    await expect(getToken()).rejects.toMatchObject({ code: "network" });
    expect(readSession()).not.toBeNull();
  });

  it("waits for the other tab's newer token after a 409, then uses it once", async () => {
    saveSession(session(1, { expiresAt: new Date(Date.now() - 1000).toISOString() }));
    const sent: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { refreshToken: string };
      sent.push(body.refreshToken);
      if (sent.length === 1) {
        // Another tab rotated the token while this request was out.
        storage.setItem("tn.guest.session.v1", JSON.stringify({ ...JSON.parse(storage.getItem("tn.guest.session.v1")!), refreshToken: "refresh-token-number-9-xxxxxxxx" }));
        return json(409, { error: { code: "conflict", message: "This sign-in was just refreshed. Use the newest token." } });
      }
      return json(200, session(10));
    }));
    expect(await getToken()).toBe("access-10");
    expect(sent).toEqual(["refresh-token-number-1-xxxxxxxx", "refresh-token-number-9-xxxxxxxx"]);
  });

  it("sends the device ID on every call", async () => {
    saveSession(session(1));
    const fetchMock = vi.fn(async () => json(200, { votes: [] }));
    vi.stubGlobal("fetch", fetchMock);
    await call("myVotes", { params: { planId: "33333333-3333-4333-8333-333333333333" } });
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)["x-device-id"]).toMatch(/^web-/);
  });

  it("a vote still arrives if the page closes; the renewal before it does not outlive the page", async () => {
    saveSession(session(1, { expiresAt: new Date(Date.now() - 1000).toISOString() }));
    const id = "33333333-3333-4333-8333-333333333333";
    const sent: Array<[string, boolean]> = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      sent.push([new URL(url).pathname, init.keepalive ?? false]);
      return json(200, url.endsWith("/auth/refresh") ? session(2) : { pitchId: id, value: "in", downgradedPitchId: null });
    }));
    await call("castVote", { params: { planId: id, pitchId: id }, body: { value: "in", via: "swipe" } }).catch(() => undefined);
    expect(sent).toEqual([["/auth/refresh", false], [expect.stringContaining(id), true]]);
  });

  it("retries a refused call once after a refresh", async () => {
    saveSession(session(1));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { error: { code: "unauthorised", message: "Sign in." } }))
      .mockResolvedValueOnce(json(200, session(2)))
      .mockResolvedValueOnce(json(200, { votes: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await call("myVotes", { params: { planId: "33333333-3333-4333-8333-333333333333" } });
    expect(r).toEqual({ votes: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const lastInit = fetchMock.mock.calls[2]![1] as RequestInit;
    expect((lastInit.headers as Record<string, string>).authorization).toBe("Bearer access-2");
  });
});
