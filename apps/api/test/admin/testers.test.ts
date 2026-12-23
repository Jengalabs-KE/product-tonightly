/** pt1: staff make, list and cancel tester codes through `POST /admin/actions/tester.*`, on the real database. */
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminApp } from "../../src/modules/admin";
import { testerActions } from "../../src/modules/admin/contract";
import { caller, expectApiError, fakePhone, signIn, testEnv, type TestEnv } from "../helpers";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "./fake-auth";

const endsOn = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);

describe("tester codes for staff", () => {
  let env: TestEnv;
  let sms: TestEnv;
  let app: ReturnType<typeof adminApp>;
  const staff: Record<string, string> = {};

  beforeAll(async () => {
    env = await testEnv({ env: "staging", testerCodes: true });
    sms = await testEnv();
    app = adminApp(env.deps, { auth: { url: AUTH_URL, anonKey: ANON_KEY }, fetch: authFetch });
    for (const role of ["founder", "ops", "curator", "moderator"]) {
      staff[role] = (await signIn(sms)).userId;
      await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff[role]!}, ${role})`;
    }
  });
  afterAll(async () => {
    await env.close();
    await sms.close();
  });

  async function post(token: string | null, name: string, body: unknown) {
    const res = await app.request(`http://api.test/admin/actions/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as { ok: boolean; result?: never; error?: { code: string; message: string } } };
  }

  it("the founder makes a code, sees it once, the tester gets in, and cancelling puts them out", async () => {
    const token = await staffToken(staff.founder!);
    const phone = fakePhone();
    const made = await post(token, "tester.make", { label: "Group C, 1", phone, endsOn });
    expect(made.status).toBe(200);
    const { id, code } = made.body.result! as { id: string; code: string };
    const list = await post(token, "tester.list", {});
    expect(JSON.stringify(list.body)).toContain(id);
    expect(JSON.stringify(list.body)).not.toContain(code);
    const [row] = await env.admin.sql<{ createdBy: string }[]>`select created_by from public.tester_codes where id = ${id}`;
    expect(row!.createdBy).toBe(staff.founder);

    const c = caller(env);
    c.token = (await c.client.call("otpVerify", { body: { phone, code } })).accessToken;
    await c.client.call("getMe");
    expect(await post(token, "tester.cancel", { id })).toMatchObject({ status: 200, body: { ok: true, result: { signedOut: 1 } } });
    await expectApiError(c.client.call("getMe"), 401, "session_ended");
    expect(await post(token, "tester.cancel", { id })).toMatchObject({ status: 409, body: { error: { code: "conflict" } } });
    expect(await post(token, "tester.cancel", { id: randomUUID() })).toMatchObject({ status: 404 });
    expect(await post(token, "tester.make", { label: "0712 345 678", phone, endsOn })).toMatchObject({ status: 400, body: { error: { code: "invalid" } } });
  });

  it("nobody else can: other staff, a founder with no second factor, a tester's own app token, no token", async () => {
    const before = await env.admin.sql`select 1 from public.tester_codes`;
    const body = { label: "Group C, 2", phone: fakePhone(), endsOn };
    for (const role of ["ops", "curator", "moderator"])
      for (const [name, input] of [["tester.make", body], ["tester.list", {}], ["tester.cancel", { id: randomUUID() }]] as const)
        expect((await post(await staffToken(staff[role]!), name, input)).status, `${role} ${name}`).toBe(403);
    expect((await post(await staffToken(staff.founder!, { aal: "aal1" }), "tester.make", body)).status).toBe(401);
    const founderOnApp = await signIn(sms);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${founderOnApp.userId}, 'founder')`;
    expect((await post(founderOnApp.token, "tester.make", body)).status).toBe(401);
    expect((await post(null, "tester.make", body)).status).toBe(401);
    expect(await env.admin.sql`select 1 from public.tester_codes`).toHaveLength(before.length);
  });

  it("the console asks for the same things", async () => {
    const theirs = ((await import(/* @vite-ignore */ resolve(__dirname, "../../../admin/src/testers/contract.ts"))) as { testerActions: typeof testerActions }).testerActions;
    const id = randomUUID();
    const samples = [{}, { id }, { id: "x" }, { label: " Group A ", phone: "0700000001", endsOn }, { label: "A", phone: "0700000001", endsOn }, { label: "Group A", phone: "07", endsOn }, { label: "Group A", phone: "0700000001", endsOn: "soon" }];
    expect(Object.keys(theirs)).toEqual(Object.keys(testerActions));
    for (const name of Object.keys(testerActions) as (keyof typeof testerActions)[]) {
      expect(theirs[name].roles).toEqual(testerActions[name].roles);
      for (const s of samples) {
        const [a, b] = [testerActions[name].input.safeParse(s), theirs[name].input.safeParse(s)];
        expect(a.success, `${name} ${JSON.stringify(s)}`).toBe(b.success);
        if (a.success) expect(a.data).toEqual(b.data);
      }
    }
  });
});
