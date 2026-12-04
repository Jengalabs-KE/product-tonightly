/** Guest site address: two guests behind one web server do not share one rate-limit key. No database needed. */
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { callerIp, guestClientIp } from "../src/lib/http";
import { ipKey } from "../src/lib/limits";

async function ipOf(path: string, headers: Record<string, string>, secret: string | null): Promise<string | null> {
  let out: string | null = "unset";
  const app = new Hono();
  app.get("/*", (c) => { out = guestClientIp(c, secret); return c.text("ok"); });
  await app.request(path, { headers });
  return out;
}

describe("guestClientIp", () => {
  const S = "s3cret-shared-with-the-guest-site";
  it("two guests with different browser addresses get different keys", async () => {
    const a = await ipOf("/guest/plans/ABC", { "x-guest-gateway": S, "x-guest-client-ip": "198.51.100.1" }, S);
    const b = await ipOf("/guest/plans/ABC", { "x-guest-gateway": S, "x-guest-client-ip": "198.51.100.2" }, S);
    expect(a).toBe("198.51.100.1");
    expect(b).toBe("198.51.100.2");
  });
  it("is ignored without the right secret, with no secret set, or off the guest routes", async () => {
    const h = { "x-guest-client-ip": "198.51.100.1" };
    expect(await ipOf("/guest/plans/ABC", { ...h, "x-guest-gateway": "wrong" }, S)).toBeNull();
    expect(await ipOf("/guest/plans/ABC", h, S)).toBeNull();
    expect(await ipOf("/guest/plans/ABC", { ...h, "x-guest-gateway": S }, null)).toBeNull();
    expect(await ipOf("/plans", { ...h, "x-guest-gateway": S }, S)).toBeNull();
  });
  it("ignores an address that is not an IP", async () => {
    expect(await ipOf("/guest/plans/ABC", { "x-guest-gateway": S, "x-guest-client-ip": "not an ip" }, S)).toBeNull();
  });
  it("callerIp turns two trusted addresses into two rate-limit keys", async () => {
    const keys: string[] = [];
    const app = new Hono();
    app.get("/*", (c) => { keys.push(ipKey(callerIp(c, false, S))); return c.text("ok"); });
    for (const ip of ["198.51.100.1", "198.51.100.2"]) await app.request("/guest/plans/ABC", { headers: { "x-guest-gateway": S, "x-guest-client-ip": ip } });
    expect(new Set(keys).size).toBe(2);
  });
  it("callerIp without the secret still ignores the header", async () => {
    let ip = "";
    const app = new Hono();
    app.get("/*", (c) => { ip = callerIp(c, false); return c.text("ok"); });
    await app.request("/guest/plans/ABC", { headers: { "x-guest-client-ip": "198.51.100.9" } });
    expect(ip).toBe("unknown");
  });
});
