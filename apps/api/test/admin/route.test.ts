/**
 * ps14: `POST /admin/actions/{name}`, the refusals. No database: the database here is a recorder, so
 * each case can also show that no action ran.
 */
import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Deps } from "../../src/deps";
import { adminApp, buildAdminCall, type AdminOptions } from "../../src/modules/admin";
import { consoleActions } from "../../src/modules/admin/console";
import { loadAdminAuth } from "../../src/modules/admin/auth";
import { signAccessToken } from "../../src/modules/auth/tokens";
import { loadConfig, type Config } from "../../src/config";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "./fake-auth";
import { samples, STAFF_ROLES } from "./samples";

const STAFF = randomUUID();
const CONSUMER = randomUUID();
const auth = { url: AUTH_URL, anonKey: ANON_KEY };

interface World {
  app: Hono;
  /** Every action SQL that reached the database. */
  ran: { actor: string | null; text: string; values: unknown[] }[];
  logged: unknown[];
}

function world(over: { roles?: string[]; config?: Partial<Config>; opts?: AdminOptions; dbError?: object } = {}): World {
  const ran: World["ran"] = [];
  const logged: unknown[] = [];
  const config = { ...loadConfig({ TONIGHTLY_ENV: "test" }), ...over.config };
  const deps = {
    config,
    log: { error: (...a: unknown[]) => logged.push(a), info() {} },
    limiter: { hit: async () => {} },
    db: {
      service: async (actor: string | null, fn: (tx: unknown) => Promise<unknown>) => {
        // The tagged call is the role lookup; `unsafe` is the action itself.
        const tx = Object.assign(async (_s: TemplateStringsArray, userId: string) => (userId === STAFF ? (over.roles ?? ["curator"]).map((role) => ({ role })) : []), {
          unsafe: async (text: string, values: unknown[]) => {
            ran.push({ actor, text, values });
            if (over.dbError) throw over.dbError;
            return [{ result: { id: "done" } }];
          },
        });
        return fn(tx);
      },
    },
  } as unknown as Deps;
  return { app: adminApp(deps, { auth, fetch: authFetch, ...over.opts }), ran, logged };
}

const publish = { collectionId: randomUUID() };

async function post(w: World, token: string | null, name = "collection.publish", body: unknown = publish, headers: Record<string, string> = {}) {
  const res = await w.app.request(`http://api.test/admin/actions/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { ok: boolean; result?: unknown; error?: { code: string; message: string } } };
}

async function refused(w: World, token: string | null, status: number, code: string, ...rest: [string?, unknown?, Record<string, string>?]) {
  const r = await post(w, token, ...rest);
  expect(r).toMatchObject({ status, body: { ok: false, error: { code } } });
  expect(w.ran).toEqual([]);
  return r.body.error!.message;
}

describe("a staff member", () => {
  it("runs the action as themselves, whatever the body says", async () => {
    const w = world();
    const r = await post(w, await staffToken(STAFF), "collection.publish", { ...publish, actorId: CONSUMER, p_actor: CONSUMER });
    expect(r).toMatchObject({ status: 200, body: { ok: true, result: { id: "done" } } });
    expect(w.ran).toEqual([{ actor: STAFF, text: "select private.admin_collection_publish($1::uuid, $2) as result", values: [STAFF, publish.collectionId] }]);
  });
});

describe("refusals: nothing runs", () => {
  it("no token", async () => {
    await refused(world(), null, 401, "unauthenticated");
  });

  it("a token that is not one", async () => {
    await refused(world(), "not-a-token", 401, "unauthenticated");
  });

  it("a token somebody else signed", async () => {
    await refused(world(), await staffToken(STAFF, { forged: true }), 401, "unauthenticated");
  });

  it("an expired token", async () => {
    await refused(world(), await staffToken(STAFF, { expired: true }), 401, "unauthenticated");
  });

  it("the app's own access token, even of a staff member and even if the auth server would take it", async () => {
    const w = world({ opts: { fetch: (async () => Response.json({ id: STAFF })) as typeof fetch } });
    const { token } = await signAccessToken(loadConfig({ TONIGHTLY_ENV: "test" }), { sub: STAFF, sid: randomUUID(), kind: "member" });
    await refused(w, token, 401, "unauthenticated");
  });

  it("a service key or anonymous key used as a token", async () => {
    for (const role of ["service_role", "anon"]) await refused(world(), await staffToken(STAFF, { role }), 401, "unauthenticated");
  });

  it("an auth server that names a different user than the token", async () => {
    const w = world({ opts: { fetch: (async () => Response.json({ id: CONSUMER })) as typeof fetch } });
    await refused(w, await staffToken(STAFF), 401, "unauthenticated");
  });

  it("an auth server that is down", async () => {
    const down = (async () => new Response("", { status: 502 })) as typeof fetch;
    await refused(world({ opts: { fetch: down } }), await staffToken(STAFF), 503, "unavailable");
    const gone = (async () => Promise.reject(new Error("ECONNREFUSED"))) as unknown as typeof fetch;
    await refused(world({ opts: { fetch: gone } }), await staffToken(STAFF), 503, "unavailable");
  });

  it("a signed-in person who is not staff", async () => {
    await refused(world(), await staffToken(CONSUMER), 403, "forbidden");
  });

  it("a staff member without the role the action needs", async () => {
    await refused(world({ roles: ["moderator"] }), await staffToken(STAFF), 403, "forbidden");
    await refused(world({ roles: ["curator"] }), await staffToken(STAFF), 403, "forbidden", "collection.define", { definitions: [] });
  });

  it("no second factor outside local and test runs", async () => {
    for (const env of ["staging", "production"] as const) {
      const message = await refused(world({ config: { env } }), await staffToken(STAFF, { aal: "aal1" }), 401, "unauthenticated");
      expect(message).toMatch(/second factor/);
      expect((await post(world({ config: { env } }), await staffToken(STAFF))).status).toBe(200);
    }
  });

  it("no staff gateway header when a gateway is set", async () => {
    const config = { staffGatewaySecret: "gateway-secret-for-tests" };
    await refused(world({ config }), await staffToken(STAFF), 403, "forbidden");
    const ok = await post(world({ config }), await staffToken(STAFF), "collection.publish", publish, { "x-staff-gateway": config.staffGatewaySecret });
    expect(ok.status).toBe(200);
  });

  it("an unknown action, including names every object has", async () => {
    for (const name of ["collection.delete", "queue.delete", "constructor", "__proto__", "admin_collection_publish"])
      expect(await refused(world(), await staffToken(STAFF), 400, "invalid", name)).toBe("Unknown action.");
  });

  it("bad input", async () => {
    const t = await staffToken(STAFF);
    await refused(world(), t, 400, "invalid", "collection.publish", {});
    await refused(world(), t, 400, "invalid", "collection.publish", { collectionId: "not-an-id" });
    await refused(world(), t, 400, "invalid", "collection.publish", "{not json");
    await refused(world(), t, 400, "invalid", "collection.unpublish", { ...publish, reason: "  " });
  });

  it("the route is closed while the settings are empty", async () => {
    expect(loadAdminAuth({})).toBeNull();
    expect(loadAdminAuth({ ADMIN_AUTH_URL: AUTH_URL, ADMIN_AUTH_ANON_KEY: "" })).toBeNull();
    expect(loadAdminAuth({ ADMIN_AUTH_URL: "  ", ADMIN_AUTH_ANON_KEY: ANON_KEY })).toBeNull();
    expect(loadAdminAuth({ ADMIN_AUTH_URL: `${AUTH_URL}/`, ADMIN_AUTH_ANON_KEY: ANON_KEY })).toEqual(auth);
    await refused(world({ opts: { auth: null } }), await staffToken(STAFF), 503, "unavailable");
  });
});

describe("every other console action (B1 and B2 of the staff walk)", () => {
  for (const name of Object.keys(consoleActions) as (keyof typeof consoleActions)[]) {
    it(`${name}: runs for its roles, as the signed-in person; every other role is refused and nothing runs`, async () => {
      const spec = consoleActions[name];
      const input = samples(randomUUID())[name];
      for (const role of STAFF_ROLES) {
        const w = world({ roles: [role] });
        if ((spec.roles as readonly string[]).includes(role)) {
          expect(await post(w, await staffToken(STAFF), name, { ...input, actorId: CONSUMER }), role).toMatchObject(
            name === "placeKind.set" ? { status: 400 } : { status: 200, body: { ok: true } },
          );
          expect((await post(w, await staffToken(STAFF), name, input)).status, role).toBe(200);
          expect(w.ran.at(-1), role).toMatchObject({ actor: STAFF, text: expect.stringContaining(`private.${spec.sql.fn}(`) });
          expect(w.ran.at(-1)!.values[0], role).toBe(STAFF);
        } else expect(await refused(w, await staffToken(STAFF), 403, "forbidden", name, input), role).toBe("Your role cannot do that.");
      }
      await refused(world(), await staffToken(CONSUMER), 403, "forbidden", name, input);
    });
  }

  it("trending.refresh: a curator and a moderator are refused", async () => {
    for (const role of ["curator", "moderator"]) await refused(world({ roles: [role] }), await staffToken(STAFF), 403, "forbidden", "trending.refresh", {});
  });
});

describe("database errors", () => {
  const raised = (code: string, message: string) => ({ code, message, routine: "exec_stmt_raise" });

  it("a sentence our function raised is passed on, under the contract's code", async () => {
    const w = world({ dbError: raised("55000", "this collection is already published") });
    expect(await post(w, await staffToken(STAFF))).toMatchObject({ status: 409, body: { ok: false, error: { code: "conflict", message: "this collection is already published" } } });
  });

  it("the database's own words never leave the server", async () => {
    for (const [code, status, mapped] of [["23505", 409, "conflict"], ["42501", 403, "forbidden"], ["42P01", 503, "unavailable"]] as const) {
      const w = world({ dbError: { code, message: 'relation "private.secret_table" something', routine: "other" } });
      const r = await post(w, await staffToken(STAFF));
      expect(r).toMatchObject({ status, body: { ok: false, error: { code: mapped } } });
      expect(JSON.stringify(r.body)).not.toContain("secret_table");
    }
  });
});

describe("the SQL call", () => {
  it("sends lists and objects as JSON text", () => {
    const call = buildAdminCall("collection.add", STAFF, { collectionId: "c", placeId: "p", confirmed: ["must:0"] });
    expect(call).toEqual({
      text: "select private.admin_collection_add($1::uuid, $2, $3, array(select jsonb_array_elements_text($4::text::jsonb))) as result",
      values: [STAFF, "c", "p", '["must:0"]'],
    });
  });

  it("sends a time as text, so none of it is cut off", () => {
    const seen = "2026-12-01T10:00:00.123456+00:00";
    const call = buildAdminCall("report.decide", STAFF, { reportId: "r", action: "hide", reason: "why", seen });
    expect(call).toEqual({ text: "select private.admin_report_decide($1::uuid, $2, $3, $4, $5::text::timestamptz) as result", values: [STAFF, "r", "hide", "why", seen] });
  });
});
