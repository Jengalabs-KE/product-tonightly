/**
 * Opt-outs are compared as plain text, never as patterns, and in the page reader's own spelling. Stand-in hosts only: no network, no key.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PoliteReader } from "../agents";
import { isOptedOut } from "../runtime";
import { askEnv, type AskEnv } from "./helpers";

let env: AskEnv;

beforeAll(async () => {
  env = await askEnv();
});
afterAll(async () => {
  await env?.close();
});

describe("an opt-out with a pattern sign in it is read as plain text", () => {
  async function optOut(scope: "url" | "domain", pattern: string) {
    await env.admin.sql`insert into public.source_optouts (pattern, scope) values (${pattern}, ${scope}) on conflict (pattern) do nothing`;
  }
  const blocked = (url: string) => isOptedOut(env.deps, new URL(url).hostname, url);

  it("a backslash in an opted-out URL still blocks it: it is never read", async () => {
    await optOut("url", "https://signs.example/a\\b");
    expect(await isOptedOut(env.deps, "signs.example", "https://signs.example/a\\b")).toBe(true);
    expect(await isOptedOut(env.deps, "signs.example", "https://signs.example/a\\b/menu")).toBe(true);
  });

  it("_ and % stand for themselves", async () => {
    await optOut("url", "https://signs.example/the_bar");
    await optOut("url", "https://signs.example/50%off");
    expect(await blocked("https://signs.example/the_bar/menu")).toBe(true);
    expect(await blocked("https://signs.example/50%off/menu")).toBe(true);
    expect(await blocked("https://signs.example/thexbar/menu")).toBe(false);
    expect(await blocked("https://signs.example/50-days-off/menu")).toBe(false);
  });

  it("a domain opt-out covers its subdomains, and a _ in it is only a _", async () => {
    await optOut("domain", "my_signs.example");
    expect(await isOptedOut(env.deps, "my_signs.example")).toBe(true);
    expect(await isOptedOut(env.deps, "a.my_signs.example")).toBe(true);
    expect(await isOptedOut(env.deps, "a.myxsigns.example")).toBe(false);
  });
});

describe("the page reader never fetches an address staff opted out", () => {
  // As typed in the admin console, and a page the reader is asked for. Every spelling: services/agents/test/opt-out.test.ts.
  const CASES: ["url" | "domain", string, string][] = [
    ["url", "https://r1.example/a\\b", "https://r1.example/a\\b"],
    ["url", "https://r2.example/Café", "https://r2.example/Caf%C3%A9"],
    ["url", "https://r3.example/my bar", "https://r3.example/my%20bar"],
    ["url", "https://r4.example/bar/?ref=1", "https://r4.example/bar"],
    ["url", "https://r5.example:443/bar", "https://r5.example/bar"],
    ["url", "https://r6.example/*", "https://r6.example/bar"],
    ["url", "https://r7.example/50%off", "https://r7.example/50%25off"],
    ["domain", "r8.example.", "https://r8.example/bar"],
    ["domain", "café9.example", "https://café9.example/bar"],
    ["domain", "*.r10.example", "https://www.r10.example/bar"],
  ];

  // Opt-outs are never deleted, so each run gets its own made-up sites.
  const run = randomUUID().slice(0, 8);
  const own = (address: string) => address.replace(".example", `-${run}.example`);

  function reader() {
    const seen: string[] = [];
    const r = new PoliteReader({
      isOptedOut: (host, url) => isOptedOut(env.deps, host, url),
      fetchImpl: (async (u: string | URL) => {
        seen.push(String(u));
        return new Response(String(u).endsWith("/robots.txt") ? "" : "page", { headers: { "content-type": "text/plain" } });
      }) as typeof fetch,
      resolve: async () => ["203.0.113.10"],
      minIntervalMs: 0,
    });
    return { r, seen };
  }

  it.each(CASES)("%s %s", async (scope, rawTyped, rawPage) => {
    const [typed, page] = [own(rawTyped), own(rawPage)];
    const open = reader();
    await expect(open.r.fetch(page, { timeoutMs: 5_000 })).resolves.toBeTruthy();
    await env.admin.sql`select private.admin_add_optout(${typed}, ${scope}, null)`;
    const { r, seen } = reader();
    await expect(r.fetch(page, { timeoutMs: 5_000 })).rejects.toThrow(/opted out/);
    expect(seen).toEqual([]);
  });

  it("honours an opt-out that is only on the discovery list", async () => {
    await env.admin.sql`insert into public.discovery_optouts (kind, value, reason) values ('urls', ${own("https://r11.example/my bar/")}, 'test'), ('domains', ${own("r12.example.")}, 'test')`;
    await expect(reader().r.fetch(own("https://r11.example/my%20bar"), { timeoutMs: 5_000 })).rejects.toThrow(/opted out/);
    await expect(reader().r.fetch(own("https://a.r12.example/"), { timeoutMs: 5_000 })).rejects.toThrow(/opted out/);
    await expect(reader().r.fetch(own("https://r11.example/other"), { timeoutMs: 5_000 })).resolves.toBeTruthy();
  });
});
