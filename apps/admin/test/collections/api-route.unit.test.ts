/**
 * ps14: what the console sends is what the API's route takes, and what the route answers is what the
 * console reads. The console's own runCollectionAction talks to the real route; only the network, the
 * auth server and the database are stand-ins.
 */
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminResponse } from "../../src/contract/admin.ts";
import { runCollectionAction } from "../../src/collections/run.ts";
import type { Staff } from "../../src/server/session.ts";

const USER = "33333333-3333-4333-8333-333333333333";
const COLLECTION = "44444444-4444-4444-8444-444444444444";
const GATEWAY = "gateway-secret-for-tests";

const part = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
const token = (aal: string) => `${part({ alg: "HS256" })}.${part({ sub: USER, role: "authenticated", aal, iss: "http://auth.test/auth/v1", exp: Math.floor(Date.now() / 1000) + 600 })}.sig`;
const staff: Staff = { userId: USER, firstName: "Test", roles: ["curator"], accessToken: token("aal2"), aal: "aal2" };

// Loaded by path: the API's files are compiled with the API's own TypeScript settings.
const API = resolve(__dirname, "../../../api/src/modules/admin/index.ts");

const ran: unknown[][] = [];
const answers: { status: number; body: unknown }[] = [];

beforeEach(async () => {
  ran.length = 0;
  answers.length = 0;
  vi.stubEnv("ADMIN_API_URL", "http://api.test/");
  vi.stubEnv("ADMIN_REQUIRE_MFA", "true");
  vi.stubEnv("STAFF_GATEWAY_SECRET", GATEWAY);
  const { adminApp } = (await import(/* @vite-ignore */ API)) as {
    adminApp(deps: unknown, opts: unknown): { request(url: string, init?: RequestInit): Promise<Response> };
  };
  const tx = Object.assign(async () => [{ role: "curator" }], {
    unsafe: async (_text: string, values: unknown[]) => {
      ran.push(values);
      return [{ result: { id: COLLECTION, items: 2 } }];
    },
  });
  const app = adminApp(
    {
      config: { env: "staging", staffGatewaySecret: GATEWAY, trustProxy: false },
      log: { error() {} },
      limiter: { hit: async () => {} },
      db: { service: async (_actor: unknown, fn: (t: unknown) => unknown) => fn(tx) },
    },
    { auth: { url: "http://auth.test", anonKey: "anon" }, fetch: async () => Response.json({ id: USER }) },
  );
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const res = await app.request(url, init);
    answers.push({ status: res.status, body: await res.clone().json() });
    return res;
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the console and the API's actions route", () => {
  it("publish: the route takes the console's request and the console reads the answer", async () => {
    const r = await runCollectionAction(staff, "collection.publish", { collectionId: COLLECTION });
    expect(r).toEqual({ ok: true, result: { id: COLLECTION, items: 2 } });
    expect(ran).toEqual([[USER, COLLECTION]]);
    expect(answers).toHaveLength(1);
    expect(adminResponse.parse(answers[0]!.body)).toEqual(r);
  });

  it("a refusal comes back in the console's error shape", async () => {
    // The page believes the second factor is done; the token the API gets says otherwise.
    const r = await runCollectionAction({ ...staff, accessToken: token("aal1") }, "collection.publish", { collectionId: COLLECTION });
    expect(adminResponse.parse(r)).toMatchObject({ ok: false, error: { code: "unauthenticated" } });
    expect(answers[0]!.status).toBe(401);
    expect(ran).toEqual([]);
  });
});
