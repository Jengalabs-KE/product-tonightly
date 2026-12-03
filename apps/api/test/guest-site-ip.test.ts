/** Guest site address: two guests behind one web server do not share one rate-limit key. No database needed. */
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { callerIp, guestSiteIp } from "../src/lib/http";

async function ipOf(path: string, headers: Record<string, string>, secret: string | undefined): Promise<string | null> {
  let out: string | null = "unset";
  const app = new Hono();
  app.get("/*", (c) => { out = guestSiteIp(c, secret); return c.text("ok"); });
  await app.request(path, { headers });
  return out;
}

describe("guestSiteIp", () => {
  const S = "s3cret-shared-with-the-guest-site";
  it("two guests with different browser addresses get different keys", async () => {
    const a = await ipOf("/guest/plans/ABC", { "x-guest-site-secret": S, "x-guest-client-ip": "198.51.100.1" }, S);
    const b = await ipOf("/guest/plans/ABC", { "x-guest-site-secret": S, "x-guest-client-ip": "198.51.100.2" }, S);
    expect(a).toBe("198.51.100.1");
    expect(b).toBe("198.51.100.2");
  });
  it("is ignored without the right secret, with no secret set, or off the guest routes", async () => {
    const h = { "x-guest-client-ip": "198.51.100.1" };
    expect(await ipOf("/guest/plans/ABC", { ...h, "x-guest-site-secret": "wrong" }, S)).toBeNull();
    expect(await ipOf("/guest/plans/ABC", h, S)).toBeNull();
    expect(await ipOf("/guest/plans/ABC", { ...h, "x-guest-site-secret": S }, undefined)).toBeNull();
    expect(await ipOf("/plans", { ...h, "x-guest-site-secret": S }, S)).toBeNull();
  });
  it("callerIp without the secret still ignores the header", async () => {
    let ip = "";
    const app = new Hono();
    app.get("/*", (c) => { ip = callerIp(c, false); return c.text("ok"); });
    await app.request("/guest/plans/ABC", { headers: { "x-guest-client-ip": "198.51.100.9" } });
    expect(ip).toBe("unknown");
  });
});
