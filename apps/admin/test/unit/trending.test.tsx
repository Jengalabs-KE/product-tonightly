/**
 * Trending now in the console (pltrend review round 1, finding 2): the /trending page, who may open
 * it, one-tap publish and "Run now". The session, the auth server and the API are stood in here; the
 * database rules are in test/db/trending.test.ts and the API's in apps/api/test/contract/trending.test.ts.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffRole } from "../../src/contract/admin.ts";
import { canOpen, canRunTrendingNow, screensFor, SCREENS } from "../../src/lib/roles.ts";

// This project's test build turns JSX into React.createElement calls (tsconfig "jsx": "preserve" has
// no automatic runtime here), so the pages and components need React in scope while they render.
(globalThis as { React?: unknown }).React = React;

const state = vi.hoisted(() => ({ roles: ["curator"] as string[], aal: "aal1" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: unknown }) => <a href={href} {...rest}>{children as never}</a> }));
// The real rule (lib/roles.ts canOpen), with a signed-in staff member of the roles a test sets.
vi.mock("../../src/server/session.ts", async () => {
  const { canOpen: open } = await import("../../src/lib/roles.ts");
  return {
    requireStaff: async (screen?: string) => {
      if (screen && !open(screen as never, state.roles as never)) throw new Error("NEXT_NOT_FOUND");
      return { userId: "00000000-0000-4000-8000-0000000000a1", firstName: "Test", roles: state.roles, accessToken: "staff-token", aal: state.aal };
    },
  };
});

const { default: TrendingPage } = await import("../../app/(console)/trending/page.tsx");
const { decideTrending, listTrending, refreshTrending } = await import("../../src/server/trending.ts");
const { runSummary } = await import("../../src/components/TrendingRunNow.tsx");

const ENTRY = "6f0e2c1a-0000-4000-8000-0000000000e1";
const ITEM = "6f0e2c1a-0000-4000-8000-0000000000b1";
const waiting = {
  id: ENTRY, kind: "place", itemId: ITEM, cityId: "6f0e2c1a-0000-4000-8000-0000000000c1", title: "Test Trend Bar", rank: 1, score: 9.5,
  why: "entered", reasonText: "New on the list at #1 · 5 ticket or menu taps, 5 saves", reasons: [{ signal: "link_out", count: 5 }, { signal: "save", count: 5 }],
  status: "waiting", onList: true, createdAt: "2026-12-03T10:00:00.000Z", decidedAt: null, decidedHow: null, publishedAt: null,
};

/** A small stand-in for the API's three staff routes and GET /trending. It keeps what was published. */
function fakeApi() {
  const calls: { method: string; path: string; auth: string | null; body: unknown }[] = [];
  const entries = [structuredClone(waiting)];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    calls.push({ method, path: `${u.pathname}${u.search}`, auth: headers.get("authorization"), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === "GET" && u.pathname === "/staff/trending") {
      return json(200, { entries: entries.filter((e) => e.status === (u.searchParams.get("status") ?? "waiting")) });
    }
    const m = u.pathname.match(/^\/staff\/trending\/([^/]+)\/decision$/);
    if (method === "POST" && m) {
      const e = entries.find((x) => x.id === m[1]);
      if (!e) return json(404, { error: { code: "not_found", message: "That Trending item is not in the queue." } });
      const decision = (JSON.parse(String(init?.body)) as { decision: string }).decision;
      if (decision === "publish" && e.status !== "waiting") return json(409, { error: { code: "conflict", message: "this item is already decided (published)" } });
      e.status = decision === "publish" ? "published" : decision === "reject" ? "rejected" : "withdrawn";
      return json(200, { id: e.id, status: e.status });
    }
    if (method === "POST" && u.pathname === "/staff/trending/refresh") return json(200, { hour: "2026-12-03T10:00:00.000Z", items: 1, queued: 1, published: 0, ended: 0, runs: 1 });
    if (method === "GET" && u.pathname === "/trending") {
      return json(200, { kind: "place", cityId: waiting.cityId, items: entries.filter((e) => e.status === "published").map((e) => ({ kind: e.kind, rank: e.rank, id: e.itemId })) });
    }
    return json(404, { error: { code: "not_found", message: "No such endpoint." } });
  }) as typeof fetch;
  return { calls, entries, fetch: fetchImpl };
}

let api: ReturnType<typeof fakeApi>;
const realFetch = globalThis.fetch;
beforeEach(() => {
  api = fakeApi();
  globalThis.fetch = api.fetch;
  process.env.ADMIN_API_URL = "http://api.test/";
  delete process.env.ADMIN_LOCAL_DB_URL;
  process.env.ADMIN_REQUIRE_MFA = "false";
  state.roles = ["curator"];
  state.aal = "aal1";
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.ADMIN_API_URL;
  delete process.env.ADMIN_REQUIRE_MFA;
});

const page = async (sp: Record<string, string | undefined> = {}) => renderToStaticMarkup(await TrendingPage({ searchParams: Promise.resolve(sp) }));

describe("who may open Trending now", () => {
  it("curator, ops and founder have the screen; a moderator and someone with no role do not", () => {
    expect(SCREENS.trending).toMatchObject({ path: "/trending", title: "Trending now" });
    for (const role of ["curator", "ops", "founder"] as StaffRole[]) {
      expect(canOpen("trending", [role])).toBe(true);
      expect(screensFor([role])).toContain("trending");
    }
    expect(canOpen("trending", ["moderator"])).toBe(false);
    expect(screensFor(["moderator"])).toEqual(["home", "moderation"]);
    expect(canOpen("trending", [])).toBe(false);
  });

  it("Run now is for ops and the founder only", () => {
    expect(canRunTrendingNow(["ops"])).toBe(true);
    expect(canRunTrendingNow(["founder"])).toBe(true);
    expect(canRunTrendingNow(["curator"])).toBe(false);
    expect(canRunTrendingNow(["moderator"])).toBe(false);
  });
});

describe("the /trending page", () => {
  it.each(["curator", "ops", "founder"])("a %s opens it and sees the waiting item with its reasons and a Publish button", async (role) => {
    state.roles = [role];
    const html = await page();
    expect(html).toContain("<h1>Trending now</h1>");
    expect(html).toContain(`data-testid="trending-${ENTRY}"`);
    expect(html).toContain("Test Trend Bar");
    expect(html).toContain("New on the list at #1 · 5 ticket or menu taps, 5 saves");
    expect(html).toContain('data-testid="trending-publish"');
    expect(html).toContain(`href="/places/${ITEM}"`);
    // The page read the queue from the API, as this staff member.
    expect(api.calls).toEqual([{ method: "GET", path: "/staff/trending?status=waiting", auth: "Bearer staff-token", body: undefined }]);
  });

  it("a moderator cannot open it (404), and the queue is never read for them", async () => {
    state.roles = ["moderator"];
    await expect(page()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(api.calls).toEqual([]);
    await expect(listTrending()).rejects.toThrow("Your role cannot open the Trending queue.");
    expect(api.calls).toEqual([]);
  });

  it("shows Run now to ops and the founder, not to a curator", async () => {
    expect(await page()).not.toContain('data-testid="trending-run-now"');
    state.roles = ["ops"];
    expect(await page()).toContain('data-testid="trending-run-now"');
    state.roles = ["founder"];
    expect(await page()).toContain('data-testid="trending-run-now"');
  });

  it("a cold start says the list is empty, never made-up items", async () => {
    api.entries.length = 0;
    const html = await page();
    expect(html).toContain('data-testid="trending-empty"');
    expect(html).toContain("Nothing new is trending. The list fills from real activity only.");
    expect(html).not.toContain('data-testid="trending-queue"');
  });

  it("the Published tab lists published items with Take down; an unknown status falls back to Waiting", async () => {
    api.entries[0]!.status = "published";
    const html = await page({ status: "published" });
    expect(html).toContain("Take down");
    expect(html).not.toContain('data-testid="trending-publish"');
    await page({ status: "nonsense" });
    expect(api.calls.at(-1)!.path).toBe("/staff/trending?status=waiting");
  });

  it("says so when the queue cannot be read, instead of an empty list", async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { code: "unavailable", message: "Down for a moment." } }), { status: 503 })) as typeof fetch;
    const html = await page();
    expect(html).toContain('data-testid="trending-failed"');
    expect(html).toContain("Could not read the Trending queue: Down for a moment.");
    expect(html).not.toContain('data-testid="trending-empty"');
  });
});

describe("one-tap publish from the console", () => {
  it("Publish sends the decision as the staff member; the item leaves Waiting and shows in GET /trending", async () => {
    expect(await (await api.fetch("http://api.test/trending?kind=place")).json()).toMatchObject({ items: [] });
    const r = await decideTrending({ entryId: ENTRY, decision: "publish" });
    expect(r).toEqual({ ok: true, result: { id: ENTRY, status: "published" } });
    expect(api.calls.at(-1)).toEqual({ method: "POST", path: `/staff/trending/${ENTRY}/decision`, auth: "Bearer staff-token", body: { decision: "publish" } });
    expect(await listTrending()).toEqual([]);
    expect((await listTrending({ status: "published" })).map((e) => e.id)).toEqual([ENTRY]);
    expect(await (await api.fetch("http://api.test/trending?kind=place")).json()).toMatchObject({ items: [{ kind: "place", rank: 1, id: ITEM }] });
    // A second tap is refused with the API's words.
    const again = await decideTrending({ entryId: ENTRY, decision: "publish" });
    expect(again).toEqual({ ok: false, error: { code: "conflict", message: "this item is already decided (published)" } });
  });

  it("Reject and Take down need a reason before anything is sent; a moderator is refused", async () => {
    expect(await decideTrending({ entryId: ENTRY, decision: "reject" })).toMatchObject({ ok: false, error: { code: "invalid" } });
    expect(await decideTrending({ entryId: ENTRY, decision: "withdraw", reason: "x" })).toMatchObject({ ok: false, error: { code: "invalid" } });
    state.roles = ["moderator"];
    expect(await decideTrending({ entryId: ENTRY, decision: "publish" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(api.calls).toEqual([]);
  });
});

describe("Run now", () => {
  it("ops and founder run the job through POST /staff/trending/refresh", async () => {
    for (const role of ["ops", "founder"]) {
      state.roles = [role];
      const r = await refreshTrending();
      expect(r).toMatchObject({ ok: true, result: { items: 1, queued: 1 } });
      expect(api.calls.at(-1)).toEqual({ method: "POST", path: "/staff/trending/refresh", auth: "Bearer staff-token", body: undefined });
    }
  });

  it("a curator is refused before the API is called", async () => {
    expect(await refreshTrending()).toEqual({ ok: false, error: { code: "forbidden", message: "Your role cannot do that." } });
    expect(api.calls).toEqual([]);
  });

  it("needs the second factor when it is required, and the API when there is none", async () => {
    state.roles = ["ops"];
    process.env.ADMIN_REQUIRE_MFA = "true";
    expect(await refreshTrending()).toMatchObject({ ok: false, error: { code: "unauthenticated" } });
    process.env.ADMIN_REQUIRE_MFA = "false";
    delete process.env.ADMIN_API_URL;
    expect(await refreshTrending()).toMatchObject({ ok: false, error: { code: "unavailable" } });
    expect(api.calls).toEqual([]);
  });

  it("reports a run in plain words", () => {
    expect(runSummary({ items: 4, queued: 2, published: 0, ended: 1 })).toBe("Done. 4 on the list, 2 new in the queue, 1 ended.");
    expect(runSummary({ skipped: "a newer hour has already run" })).toBe("Nothing to do: a newer hour has already run.");
    expect(runSummary(null)).toBe("Done. 0 on the list, 0 new in the queue, 0 ended.");
  });
});
