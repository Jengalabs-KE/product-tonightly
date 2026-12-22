// A change sent as the page closes must still arrive (the swipe card's vote on pagehide).
import { describe, expect, it, vi } from "vitest";
import { createLazyClient } from "../lib/lazy-client";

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
