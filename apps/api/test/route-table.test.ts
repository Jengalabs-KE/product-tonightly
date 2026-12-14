/**
 * The route table (B42): every module's routes are mounted once, and nothing is mounted twice.
 *
 * - Every route in packages/contracts and in each module's own contract table (Takes) is on the app,
 *   exactly once, and the app has no route that is in neither.
 * - Every folder under src/modules with routes is mounted, or listed in PENDING_MODULES with a reason.
 *   A module whose handlers are left out of the table makes this test fail (checked below on purpose).
 */
import { routes, type RouteDef } from "@tonightly/contracts";
import { Hono } from "hono";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allHandlers, buildApp, extraRouteTables, PENDING_MODULES } from "../src/app";
import { mountRoutes, type Handlers } from "../src/lib/http";
import { saveHandlers } from "../src/modules/saves/routes";
import { mountTakes } from "../src/modules/takes";
import type { Deps } from "../src/deps";

const MODULES = join(__dirname, "../src/modules");
const key = (d: { method: string; path: string }) => `${d.method.toUpperCase()} ${d.path}`;

/** What the app serves, one line per method and path (middleware left out). */
function mountedOf(app: Hono): string[] {
  return app.routes.filter((r) => r.method !== "ALL").map(key);
}

/** Every route the app should serve: the shared contract, then each module's own table. */
function expectedRoutes(): string[] {
  const tables: Record<string, RouteDef>[] = [routes as unknown as Record<string, RouteDef>, ...Object.values(extraRouteTables) as unknown as Record<string, RouteDef>[]];
  return tables.flatMap((t) => Object.values(t).map(key));
}

describe("repeat draft route (plg3m3)", () => {
  it("GET /plans/:planId/repeat is in the contract and served by the app, for signed-in users", () => {
    const def = (routes as unknown as Record<string, RouteDef>).repeatDraft;
    expect(def).toMatchObject({ method: "GET", path: "/plans/:planId/repeat", access: "user" });
    expect(mountedOf(buildApp({} as Deps))).toContain("GET /plans/:planId/repeat");
  });
});

type ModuleExports = Record<string, unknown>;

/** Each module folder with routes, and the handler objects or route tables it exports. */
async function moduleTables(): Promise<{ name: string; handlers: Record<string, unknown>[]; tables: Record<string, RouteDef>[]; files: string[] }[]> {
  const out = [];
  for (const name of readdirSync(MODULES).sort()) {
    const dir = join(MODULES, name);
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
    if (files.length === 0 || name in PENDING_MODULES) {
      out.push({ name, handlers: [], tables: [], files });
      continue;
    }
    const handlers: Record<string, unknown>[] = [];
    const tables: Record<string, RouteDef>[] = [];
    for (const file of ["routes.ts", "discovery.ts", "index.ts", "contract.ts"]) {
      if (!existsSync(join(dir, file))) continue;
      const mod = (await import(join(dir, file))) as ModuleExports;
      for (const [exp, v] of Object.entries(mod)) {
        if (!v || typeof v !== "object") continue;
        if (/Handlers$/.test(exp)) handlers.push(v as Record<string, unknown>);
        if (/Routes$/.test(exp)) tables.push(v as Record<string, RouteDef>);
      }
    }
    out.push({ name, handlers, tables, files });
  }
  return out;
}

/** Every reason the route table is wrong; empty when it is right. */
async function problems(app: Hono, handlers: Handlers): Promise<string[]> {
  const found: string[] = [];
  const mounted = mountedOf(app);
  const seen = new Map<string, number>();
  for (const m of mounted) seen.set(m, (seen.get(m) ?? 0) + 1);
  for (const [m, n] of seen) if (n > 1) found.push(`mounted ${n} times: ${m}`);
  const expected = expectedRoutes();
  for (const e of new Set(expected)) if (!seen.has(e)) found.push(`not mounted: ${e}`);
  const known = new Set(expected);
  for (const m of seen.keys()) if (!known.has(m)) found.push(`mounted but in no contract: ${m}`);

  for (const mod of await moduleTables()) {
    if (mod.name in PENDING_MODULES) continue;
    // A handler object counts as mounted only if the table holds that very function.
    for (const h of mod.handlers)
      for (const [route, fn] of Object.entries(h))
        if ((handlers as Record<string, unknown>)[route] !== fn && !Object.values(extraRouteTables).some((t) => route in t))
          found.push(`module ${mod.name}: handler ${route} is not in the route table`);
    for (const t of mod.tables) for (const def of Object.values(t)) if (!seen.has(key(def))) found.push(`module ${mod.name}: ${key(def)} is not mounted`);
    const hasRouteFiles = mod.files.some((f) => ["routes.ts", "contract.ts"].includes(f));
    if (hasRouteFiles && mod.handlers.length === 0 && mod.tables.length === 0) found.push(`module ${mod.name}: has route files but exports no handlers or route table`);
  }
  return found;
}

// The route table is built without touching the database: no request is made here.
const fakeDeps = { config: {}, db: {}, log: { error() {}, info() {} } } as unknown as Deps;

describe("route table", () => {
  it("lists every mounted route once, and every module with routes is mounted", async () => {
    const app = buildApp(fakeDeps);
    const mounted = mountedOf(app).sort();
    expect(await problems(app, allHandlers)).toEqual([]);
    expect(mounted).toEqual([...expectedRoutes()].sort());
    // The list itself, for the hand-over and for review.
    console.info(`route table: ${mounted.length} routes\n` + mounted.join("\n"));
  });

  it("search, feeds, saves, follows and Takes are in the table", () => {
    const mounted = new Set(mountedOf(buildApp(fakeDeps)));
    for (const r of [
      "GET /search", "GET /today", "GET /feeds/:feed", "GET /places",
      "GET /me/saves", "PUT /me/saves", "DELETE /me/saves/:saveId",
      "POST /users/:userId/follow", "DELETE /users/:userId/follow", "GET /me/following", "GET /me/followers",
      "POST /takes", "GET /takes/:takeId", "GET /places/:placeId/takes", "GET /places/:placeId/ratings",
    ]) expect(mounted.has(r), r).toBe(true);
  });

  it("step 2: notify, the night, Square up, uploads, people you planned with and Ask are in the table", () => {
    const mounted = new Set(mountedOf(buildApp(fakeDeps)));
    for (const r of [
      "GET /me/notification-settings", "PUT /me/notification-settings/:type", "GET /me/activity",
      "POST /me/notifications/:notificationId/opened", "GET /staff/notify/dry-run",
      "GET /plans/:planId/night", "POST /plans/:planId/night/here", "POST /plans/:planId/night/home-safe", "PUT /plans/:planId/night/went",
      "GET /plans/:planId/square-up", "POST /plans/:planId/square-up", "POST /plans/:planId/square-up/shares/:userId",
      "POST /plans/:planId/square-up/posted", "DELETE /plans/:planId/square-up",
      "POST /me/uploads", "GET /me/planned-with",
      "POST /ask", "GET /ask/quota", "POST /ask/:runId/feedback", "POST /ask/voice-uploads", "POST /ask/take-drafts", "POST /plans/:planId/tilly-picks",
    ]) expect(mounted.has(r), r).toBe(true);
  });

  it("link-outs: the redirect and the two staff reads are in the table, once each, and the contract lists exactly those", () => {
    const mounted = mountedOf(buildApp(fakeDeps));
    const linkouts = ["GET /out/:kind/:id/:target", "GET /places/:placeId/linkouts", "GET /events/:eventId/linkouts"];
    for (const r of linkouts) expect(mounted.filter((m) => m === r).length, r).toBe(1);
    expect(Object.values(extraRouteTables.linkouts).map(key).sort()).toEqual([...linkouts].sort());
  });

  it("venue listing (ps2010): the three routes the venue page calls are in the table, once each", () => {
    const mounted = mountedOf(buildApp(fakeDeps));
    const venue = ["GET /venues/:placeId/listing", "PATCH /venues/:placeId/listing", "POST /venues/:placeId/listing/confirm"];
    for (const r of venue) expect(mounted.filter((m) => m === r).length, r).toBe(1);
    expect(Object.values(extraRouteTables.venue).map(key).sort()).toEqual([...venue].sort());
  });

  it("every module is mounted except WhatsApp, which is named as mounted by its own server-main", () => {
    expect(Object.keys(PENDING_MODULES)).toEqual(["whatsapp"]);
    expect(PENDING_MODULES.whatsapp).toMatch(/^Mounted elsewhere on purpose/);
    expect(PENDING_MODULES.whatsapp).toContain("modules/whatsapp/server-main.ts");
    expect(existsSync(join(MODULES, "whatsapp", "server-main.ts"))).toBe(true);
  });

  it("pending modules are real folders, say why, and are not half-mounted", async () => {
    const mounted = new Set(mountedOf(buildApp(fakeDeps)));
    for (const [name, why] of Object.entries(PENDING_MODULES)) {
      expect(existsSync(join(MODULES, name)), name).toBe(true);
      expect(why.length).toBeGreaterThan(10);
      const contract = join(MODULES, name, "contract.ts");
      if (!existsSync(contract)) continue;
      const mod = (await import(contract)) as ModuleExports;
      for (const [exp, t] of Object.entries(mod))
        if (/Routes$/.test(exp) && t && typeof t === "object")
          for (const def of Object.values(t as Record<string, RouteDef>)) expect(mounted.has(key(def)), `${name}: ${key(def)}`).toBe(false);
    }
  });

  it("fails when a module is left out", async () => {
    // Saves dropped from the table.
    const withoutSaves = Object.fromEntries(Object.entries(allHandlers).filter(([n]) => !(n in saveHandlers))) as Handlers;
    const a = new Hono();
    mountRoutes(a, fakeDeps, withoutSaves);
    mountTakes(a, fakeDeps);
    const p = await problems(a, withoutSaves);
    expect(p).toContain("not mounted: GET /me/saves");
    expect(p).toContain("module saves: handler listSaves is not in the route table");

    // Takes not mounted.
    const b = new Hono();
    mountRoutes(b, fakeDeps, allHandlers);
    expect((await problems(b, allHandlers)).filter((x) => x.startsWith("module takes:")).length).toBeGreaterThan(10);
  });

  it("fails on a route mounted twice", async () => {
    const app = buildApp(fakeDeps);
    mountTakes(app, fakeDeps);
    expect(await problems(app, allHandlers)).toContain("mounted 2 times: POST /takes");
  });

  it("every contract route name is unique across the tables", () => {
    const names = [...Object.keys(routes), ...Object.values(extraRouteTables).flatMap((t) => Object.keys(t))];
    expect(new Set(names).size).toBe(names.length);
    expect(Object.keys(routes).every((n) => n in allHandlers)).toBe(true);
  });
});
