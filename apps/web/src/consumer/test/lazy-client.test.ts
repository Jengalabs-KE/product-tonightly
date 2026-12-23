// A change sent as the page closes must still arrive (the swipe card's vote on pagehide).
import { describe, expect, it, vi } from "vitest";
import { createLazyClient, SIGN_OUT_MS } from "../lib/lazy-client";

const PLAN = "00000000-0000-4000-8000-000000000001";

describe("createLazyClient", () => {
  it("keeps a change alive past the page, and leaves a read as it was", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    const api = createLazyClient({ baseUrl: "http://api.test", fetch: f as unknown as typeof fetch });
    await api.call("castVote", { params: { planId: PLAN, pitchId: PLAN }, body: { value: "in", via: "swipe" } });
    await api.call("getPlan", { params: { planId: PLAN } });
    const sent = f.mock.calls.map((c) => (c as unknown as [string, RequestInit])[1]);
    expect(sent.map((i) => [i.method, i.keepalive ?? false])).toEqual([["PUT", true], ["GET", false]]);
  });

  // Each of these uses up a token or a code and hands back a session. If the page is gone, nobody stores it.
  it.each([
    ["refresh", { refreshToken: "r".repeat(24) }],
    ["otpVerify", { phone: "+254000123456", code: "123456", deviceId: "d1", platform: "web" }],
    ["googleSignIn", {}],
    ["appleSignIn", {}],
  ] as const)("does not keep %s alive past the page", async (name, body) => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    const api = createLazyClient({ baseUrl: "http://api.test/", fetch: f as unknown as typeof fetch });
    await api.call(name, { body } as never);
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect([init.method, "keepalive" in init]).toEqual(["POST", false]);
  });
});

// "Sign out here" must stay done: a renewal that was still on its way when sign-out gave up is thrown away.
describe("sign-out on a hanging line", () => {
  const ok = () => new Response("{}", { status: 200 });

  it.each([
    ["answers", (r: { resolve: (x: Response) => void }) => r.resolve(ok())],
    ["fails", (r: { reject: (e: Error) => void }) => r.reject(new TypeError("connection lost"))],
  ])("gives up after the limit, and a late renewal that %s counts as ended", async (_name, finish) => {
    vi.useFakeTimers();
    let held!: { resolve: (x: Response) => void; reject: (e: Error) => void };
    const f = vi.fn((url: string) => (url.endsWith("/auth/refresh")
      ? new Promise<Response>((resolve, reject) => { held = { resolve, reject }; })
      : new Promise<Response>(() => undefined)));
    const api = createLazyClient({ baseUrl: "http://api.test", fetch: f as unknown as typeof fetch });
    const renewal = api.call("refresh", { body: { refreshToken: "r".repeat(24) } }).then(() => null, (e: unknown) => e);
    await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    const out = api.call("signOut").then(() => null, (e: unknown) => e);
    await vi.advanceTimersByTimeAsync(SIGN_OUT_MS);
    expect(await out).toMatchObject({ code: "network" });
    finish(held);
    expect(await renewal).toMatchObject({ status: 401, code: "session_ended" });
    vi.useRealTimers();
  });
});
