/** Major 1: this site's server tells the API which browser a guest is, so guests do not share one rate-limit address. */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ headers: new Map<string, string>() }));
vi.mock("next/headers", () => ({ headers: async () => ({ get: (n: string) => h.headers.get(n) ?? null }) }));

import { apiBackend } from "../_lib/guest/backend";

const TOKEN = "gst_fake_api_token_0123456789abcdef";
async function sentHeaders(): Promise<Record<string, string>> {
  let seen: Record<string, string> = {};
  const f = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
    seen = (init?.headers ?? {}) as Record<string, string>;
    return new Response("{}", { status: 404 });
  });
  await apiBackend(f as unknown as typeof fetch).card("ABCDEFGHJK", TOKEN);
  return seen;
}

afterEach(() => { vi.unstubAllEnvs(); h.headers.clear(); });

describe("guest address for the API's rate limit", () => {
  it("two guests from different browsers send different addresses, with the shared secret", async () => {
    vi.stubEnv("GUEST_SITE_SECRET", "shared-secret-for-test");
    h.headers.set("x-forwarded-for", "203.0.113.7, 198.51.100.1");
    const a = await sentHeaders();
    h.headers.set("x-forwarded-for", "203.0.113.7, 198.51.100.2");
    const b = await sentHeaders();
    expect(a["x-guest-client-ip"]).toBe("198.51.100.1");
    expect(b["x-guest-client-ip"]).toBe("198.51.100.2");
    expect(a["x-guest-site-secret"]).toBe("shared-secret-for-test");
  });
  it("sends nothing without a secret, so a site with no secret changes nothing", async () => {
    h.headers.set("x-forwarded-for", "198.51.100.1");
    const a = await sentHeaders();
    expect(a["x-guest-client-ip"]).toBeUndefined();
    expect(a["x-guest-site-secret"]).toBeUndefined();
    expect(a["x-guest-token"]).toBe(TOKEN);
  });
});
