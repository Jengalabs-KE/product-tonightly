/**
 * Opt-outs are compared as plain text, never as patterns. Stand-in hosts only: no network, no key.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
