/**
 * pt5a: only a signed-in admin reads the weekly summary. No database: a recorder stands in, so each
 * refusal also shows that no plan was read.
 */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { loadConfig, type Config } from "../../src/config";
import type { Deps } from "../../src/deps";
import { adminApp, type AdminOptions } from "../../src/modules/admin";
import { signAccessToken } from "../../src/modules/auth/tokens";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "../admin/fake-auth";

const STAFF = randomUUID();
const CONSUMER = randomUUID();

function world(over: { roles?: string[]; config?: Partial<Config>; opts?: AdminOptions } = {}) {
  /** Every read after the role lookup. */
  const reads: string[] = [];
  const deps = {
    config: { ...loadConfig({ TONIGHTLY_ENV: "test" }), ...over.config },
    log: { error() {}, info() {} },
    limiter: { hit: async () => {} },
    db: {
      service: async (_actor: string | null, fn: (tx: unknown) => unknown) => {
        const tx = (strings: TemplateStringsArray, ...values: unknown[]) => {
          const text = strings.join("?");
          if (text.includes("staff_roles")) return Promise.resolve(values[0] === STAFF ? (over.roles ?? ["ops"]).map((role) => ({ role })) : []);
          if (text.includes("from public.plans p")) {
            reads.push(text);
            return Promise.resolve([]);
          }
          return Promise.resolve([]);
        };
        return fn(tx);
      },
    },
  } as unknown as Deps;
  return { app: adminApp(deps, { auth: { url: AUTH_URL, anonKey: ANON_KEY }, fetch: authFetch, ...over.opts }), reads };
}

async function get(w: ReturnType<typeof world>, token: string | null, query = "?week=2027-01-18", headers: Record<string, string> = {}) {
  const res = await w.app.request(`http://api.test/admin/weekly-summary${query}`, {
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  });
  return { status: res.status, body: (await res.json()) as { ok: boolean; result?: { summary: { week: { monday: string } } }; error?: { code: string } } };
}

async function refused(w: ReturnType<typeof world>, token: string | null, status: number, code: string, query?: string) {
  expect(await get(w, token, query)).toMatchObject({ status, body: { ok: false, error: { code } } });
  expect(w.reads).toEqual([]);
}

describe("who may read the weekly summary", () => {
  it("ops and the founder", async () => {
    for (const role of ["ops", "founder"]) {
      const w = world({ roles: [role] });
      expect(await get(w, await staffToken(STAFF))).toMatchObject({ status: 200, body: { ok: true, result: { summary: { week: { monday: "2027-01-18" } } } } });
      expect(w.reads).toHaveLength(1);
    }
  });

  it("nobody who is not signed in", async () => {
    await refused(world(), null, 401, "unauthenticated");
    await refused(world(), "not-a-token", 401, "unauthenticated");
    await refused(world(), await staffToken(STAFF, { forged: true }), 401, "unauthenticated");
    await refused(world(), await staffToken(STAFF, { expired: true }), 401, "unauthenticated");
    for (const role of ["anon", "service_role"]) await refused(world(), await staffToken(STAFF, { role }), 401, "unauthenticated");
  });

  it("nobody with the app's own sign-in, staff or not", async () => {
    const w = world({ opts: { fetch: (async () => Response.json({ id: STAFF })) as typeof fetch } });
    const { token } = await signAccessToken(loadConfig({ TONIGHTLY_ENV: "test" }), { sub: STAFF, sid: randomUUID(), kind: "member" });
    await refused(w, token, 401, "unauthenticated");
  });

  it("no member, and no staff member of another role", async () => {
    await refused(world(), await staffToken(CONSUMER), 403, "forbidden");
    for (const role of ["curator", "moderator"]) await refused(world({ roles: [role] }), await staffToken(STAFF), 403, "forbidden");
  });

  it("no staff member without a second factor outside local and test runs", async () => {
    for (const env of ["staging", "production"] as const) await refused(world({ config: { env } }), await staffToken(STAFF, { aal: "aal1" }), 401, "unauthenticated");
  });

  it("nobody past a staff gateway without its header", async () => {
    const config = { staffGatewaySecret: "gateway-secret-for-tests" };
    await refused(world({ config }), await staffToken(STAFF), 403, "forbidden");
    const ok = await get(world({ config }), await staffToken(STAFF), "", { "x-staff-gateway": config.staffGatewaySecret });
    expect(ok.status).toBe(200);
  });

  it("nobody while the admin settings are empty", async () => {
    await refused(world({ opts: { auth: null } }), await staffToken(STAFF), 503, "unavailable");
  });

  it("and only for a real day", async () => {
    await refused(world(), await staffToken(STAFF), 400, "invalid", "?week=2027-02-30");
  });
});
