/** Guest site address: two guests behind one web server do not share one rate-limit key. No database needed. */
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { callerIp, guestClientIp } from "../src/lib/http";
import { GUEST_LINK_MISSES, GUEST_LINK_MISSES_SHARED, ipKey, isSharedAddress, linkMissLimit } from "../src/lib/limits";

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

describe("callerIp behind our front door", () => {
  async function ip(headers: Record<string, string>, trustProxy: boolean, socket = "172.18.0.4"): Promise<string> {
    let out = "unset";
    const app = new Hono();
    app.get("/*", (c) => { out = callerIp(c, trustProxy, "s".repeat(40)); return c.text("ok"); });
    await app.request("/plans/link/ABCDEF12", { headers }, { incoming: { socket: { remoteAddress: socket } } });
    return out;
  }
  it("takes the address the front door wrote, never one to its left", async () => {
    expect(await ip({ "x-forwarded-for": "198.51.100.4" }, true)).toBe("198.51.100.4");
    expect(await ip({ "x-forwarded-for": "203.0.113.9, 198.51.100.4" }, true)).toBe("198.51.100.4");
  });
  it("ignores a forwarded address when no front door is set up, and any that is not an address", async () => {
    expect(await ip({ "x-forwarded-for": "203.0.113.9" }, false, "198.51.100.4")).toBe("198.51.100.4");
    for (const junk of ["", "unknown", "203.0.113.9, made-up", "1.2.3"]) expect(await ip({ "x-forwarded-for": junk }, true)).toBe("172.18.0.4");
  });
  it("ignores other address headers", async () => {
    const h = { "x-real-ip": "203.0.113.9", forwarded: "for=203.0.113.9", "cf-connecting-ip": "203.0.113.9", "x-guest-client-ip": "203.0.113.9" };
    expect(await ip({ ...h, "x-forwarded-for": "198.51.100.4" }, true)).toBe("198.51.100.4");
  });
});

describe("which wrong-code limit an address gets", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.254", "192.168.1.1", "169.254.1.1", "::1", "fd00::5", "fe80::1", "::ffff:172.18.0.4", "unknown", ""])("%s is one of ours: the shared limit", (a) => {
    expect(isSharedAddress(a)).toBe(true);
    expect(linkMissLimit(a)).toBe(GUEST_LINK_MISSES_SHARED);
  });
  it.each(["198.51.100.4", "172.32.0.1", "172.15.0.1", "11.0.0.1", "192.169.0.1", "2001:db8::7", "::ffff:198.51.100.4"])("%s is a visitor's: the visitor limit", (a) => {
    expect(isSharedAddress(a)).toBe(false);
    expect(linkMissLimit(a)).toBe(GUEST_LINK_MISSES);
  });
  it("the shared limit has room for many visitors", () => {
    expect(GUEST_LINK_MISSES_SHARED.max).toBeGreaterThanOrEqual(GUEST_LINK_MISSES.max * 50);
  });
});
