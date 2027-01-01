/**
 * pxread1: Tilly's page reader and services/discovery keep one hourly limit per page, in one table. Made-up pages from a
 * stand-in fetcher; the rows are written the way discovery writes them (services/discovery/src/discovery/store.py, `claim_page`).
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PoliteReader } from "../agents";
import { DbPageReads } from "../page-reads";
import { setAskRuntime } from "../runtime";
import { askEnv, type AskEnv } from "./helpers";
import { TillySubmissionReader } from "../reader";
import { pageKey, pathKey } from "../../../../../../services/agents/src/live/page-reads";

const SHARED = JSON.parse(readFileSync(new URL("../../../../../../services/discovery/tests/fixtures/page_reads.json", import.meta.url), "utf8")) as { asked: string; answered: string };

let env: AskEnv;
beforeAll(async () => {
  env = await askEnv();
});
afterAll(async () => {
  await env?.close();
});

const NOW = Date.parse("2026-12-10T10:00:00Z");
const page = () => `https://partner-${randomUUID().slice(0, 8)}.example/events/night`;

function reader(at: () => number) {
  const asked: string[] = [];
  const r = new PoliteReader({
    reads: new DbPageReads(env.deps),
    now: at,
    sleep: async () => undefined,
    resolve: async () => ["93.184.216.34"],
    fetchImpl: (async (u: string | URL) => {
      if (!String(u).endsWith("/robots.txt")) asked.push(String(u));
      return new Response(String(u).endsWith("/robots.txt") ? "" : "<p>Doors at seven</p>", { headers: { "content-type": "text/html" } });
    }) as typeof fetch,
  });
  return { asked, read: (url: string, pasted = false) => r.fetch(url, { timeoutMs: 5_000, pasted }).then(() => "read", (e: { code: string }) => e.code) };
}
const row = async (url: string) => (await env.admin.sql`select until, reason from public.discovery_host_blocks where host = ${pageKey(url)}`)[0];

describe("one limit for Tilly's reader and discovery", () => {
  it("a page discovery read forty minutes ago is not asked for; after the hour it is", async () => {
    const url = page();
    await env.admin.sql`insert into public.discovery_host_blocks (host, until, reason) values (${pageKey(url)}, ${new Date(NOW + 20 * 60_000)}, ${SHARED.answered})`;
    let at = NOW;
    const r = reader(() => at);
    expect(await r.read(url)).toBe("read_recently");
    expect(r.asked).toEqual([]);
    at += 20 * 60_000;
    expect(await r.read(url)).toBe("read");
    expect(r.asked).toEqual([url]);
  });

  it("Tilly's read leaves the row discovery looks for, with the hour and how it went", async () => {
    const url = page();
    await reader(() => NOW).read(url);
    const got = await row(url);
    expect(new Date(got!.until).getTime()).toBe(NOW + 60 * 60_000);
    expect(got!.reason).toBe(SHARED.answered);
  });

  it("of ten people who paste one page with ten additions at the same moment one reads", async () => {
    const url = page();
    const all = Array.from({ length: 10 }, () => reader(() => NOW));
    const got = await Promise.all(all.map((r, i) => r.read(`${url}?x=${i}`, true)));
    expect(got.filter((g) => g === "read")).toHaveLength(1);
    expect(all.flatMap((r) => r.asked)).toHaveLength(1);
  });

  it("a pasted link and another reader at the same moment: one reads", async () => {
    for (let i = 0; i < 8; i++) {
      const url = page();
      const all = [reader(() => NOW), reader(() => NOW)];
      const got = await Promise.all([all[0]!.read(`${url}?x=1`, true), all[1]!.read(url)]);
      expect(got.filter((g) => g === "read")).toHaveLength(1);
    }
  });

  it("every read leaves the mark for its path; marks that ran out go, those of hosts and of others stay", async () => {
    const [url, old, held] = [page(), page(), page()];
    const host = new URL(page()).hostname;
    await env.admin.sql`insert into public.discovery_host_blocks (host, until, reason) values
      (${pageKey(old)}, ${new Date(NOW - 1)}, 'page read'), (${pageKey(held)}, ${new Date(NOW + 60_000)}, 'page read'), (${host}, ${new Date(NOW - 1)}, 'HTTP 429')`;
    await reader(() => NOW).read(url);
    const [mark] = await env.admin.sql`select until from public.discovery_host_blocks where host = ${pathKey(url)}`;
    expect(new Date(mark!.until).getTime()).toBe(NOW + 60 * 60_000);
    const left = await env.admin.sql`select host from public.discovery_host_blocks where host in (${pageKey(old)}, ${pageKey(held)}, ${host})`;
    expect(left.map((r) => r.host).sort()).toEqual([host, pageKey(held)].sort());
  });

  it("a site that refused discovery is not asked, and one that refuses Tilly rests for discovery too", async () => {
    const [a, b] = [page(), page()];
    await env.admin.sql`insert into public.discovery_host_blocks (host, until, reason) values (${new URL(a).hostname}, ${new Date(NOW + 60_000)}, 'HTTP 403')`;
    const r = reader(() => NOW);
    expect(await r.read(a)).toBe("blocked");
    expect(r.asked).toEqual([]);
    const refusing = new PoliteReader({
      reads: new DbPageReads(env.deps), now: () => NOW, sleep: async () => undefined, resolve: async () => ["93.184.216.34"],
      fetchImpl: (async (u: string | URL) => new Response("", { status: String(u).endsWith("/robots.txt") ? 404 : 403 })) as typeof fetch,
    });
    await expect(refusing.fetch(b, { timeoutMs: 5_000 })).rejects.toMatchObject({ code: "blocked" });
    const [rest] = await env.admin.sql`select until, reason from public.discovery_host_blocks where host = ${new URL(b).hostname}`;
    expect([new Date(rest!.until).getTime(), rest!.reason]).toEqual([NOW + 24 * 60 * 60_000, "HTTP 403"]);
  });

  it("the reader for pasted links says that the link was pasted", async () => {
    const rt = await setAskRuntime(env.deps, { env: { TILLY_READER: "own" } as unknown as NodeJS.ProcessEnv });
    const pages = rt.tilly.tools.pages;
    const real = pages.fetch;
    const seen: unknown[] = [];
    pages.fetch = async (url: string, opts: { pasted?: boolean }) => {
      seen.push([url, opts.pasted]);
      throw new Error("no page is read here");
    };
    try {
      await new TillySubmissionReader(env.deps).read({ kind: "event", link: "https://partner.example/a?x=1", city: { name: "Nairobi" } } as never);
    } finally {
      pages.fetch = real;
    }
    expect(seen).toEqual([["https://partner.example/a?x=1", true]]);
  });

  it("of ten askers at the same moment one reads", async () => {
    const url = page();
    const all = Array.from({ length: 10 }, () => reader(() => NOW));
    const got = await Promise.all(all.map((r) => r.read(url)));
    expect(got.filter((g) => g === "read")).toHaveLength(1);
    expect(all.flatMap((r) => r.asked)).toEqual([url]);
  });

  it("the reader the API builds from its settings keeps it: a held page is refused before any request", async () => {
    const url = "https://example.com/pxread1-made-up";
    await env.admin.sql`insert into public.discovery_host_blocks (host, until, reason) values (${pageKey(url)}, now() + interval '30 minutes', ${SHARED.answered})
      on conflict (host) do update set until = excluded.until`;
    const seen: string[] = [];
    const take = DbPageReads.prototype.take;
    DbPageReads.prototype.take = async function (key, ...rest) {
      seen.push(key);
      return take.call(this, key, ...rest);
    };
    try {
      const rt = await setAskRuntime(env.deps, { env: { TILLY_READER: "own" } as unknown as NodeJS.ProcessEnv });
      const pages = rt.tilly.tools.pages as unknown as Record<string, unknown>;
      // No outside page is read here: the way out and the name look-up are replaced in the reader the API built.
      const inner = (pages.fetchImpl ? pages : Object.values(pages).find((v) => (v as Record<string, unknown>)?.fetchImpl)) as Record<string, unknown>;
      const asked: string[] = [];
      inner.fetchImpl = async (u: URL) => {
        asked.push(String(u));
        return new Response("", { headers: { "content-type": "text/plain" } });
      };
      inner.resolve = async () => ["93.184.216.34"];
      await expect(rt.tilly.tools.pages.fetch(url, { timeoutMs: 5_000 })).rejects.toMatchObject({ code: "read_recently" });
      expect(asked).toEqual(["https://example.com/robots.txt"]);
      expect(seen).toEqual([pageKey(url)]);
    } finally {
      DbPageReads.prototype.take = take;
    }
  });
});
