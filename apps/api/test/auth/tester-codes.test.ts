/**
 * Tester invite codes (pt1). With TESTER_CODES on nobody gets in without a live code: every other way
 * in is tried here and refused, and so is every wrong way to use a code.
 */
import { INVITE_ALPHABET } from "@tonightly/contracts";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { checkConfig, loadConfig, TESTER_CODES_AND_SEED, TESTER_CODES_BAD, TESTER_CODES_IN_PRODUCTION } from "../../src/config";
import { TESTER } from "../../src/lib/limits";
import { signAccessToken } from "../../src/modules/auth/tokens";
import { cancelTesterCode, createTesterCode, endOpenDoorSessions, listTesterCodes, newInviteCode } from "../../src/modules/auth/testers";
import { authHandlers } from "../../src/modules/auth/routes";
import { jobHandlers as jobs } from "../../src/worker/handlers";
import { APPLE_CLIENT, caller, expectApiError, fakePhone, GOOGLE_CLIENT, idToken, signIn, TEST_DB_URL, testEnv, type Caller, type TestEnv } from "../helpers";
import { WA_TEST_KEYS } from "../wa-keys";

const REAL = {
  SUPABASE_JWT_SECRET: "x".repeat(40),
  API_HASH_KEY: "y".repeat(40),
  SMS_PROVIDER: "none",
  STAFF_GATEWAY_SECRET: "gateway-secret",
  GUEST_GATEWAY_SECRET: "g".repeat(40),
};
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe("TESTER_CODES switch (config)", () => {
  it("is off by default and when set to off, and on when set to on", () => {
    for (const v of [undefined, "", " ", "off"]) expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "staging", TESTER_CODES: v }).testerCodes, String(v)).toBe(false);
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "staging", TESTER_CODES: "on" }).testerCodes).toBe(true);
    expect(loadConfig({ TESTER_CODES: "on" }).testerCodes).toBe(true); // local: to try it
  });

  it("a typo stops the API instead of leaving the door open or shut by surprise", () => {
    for (const v of ["ON", "true", "1", "yes"]) expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "staging", TESTER_CODES: v }), v).toThrow(TESTER_CODES_BAD);
  });

  it("refuses to start with the open test sign-in set as well, in every environment", () => {
    for (const env of ["local", "test", "staging"])
      for (const seed of ["on", "ON", "true"])
        expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: env, TESTER_CODES: "on", STAGING_SEED_SIGNIN: seed }), `${env} ${seed}`).toThrow(TESTER_CODES_AND_SEED);
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "staging", TESTER_CODES: "on", STAGING_SEED_SIGNIN: "off" }).stagingSeedSignIn).toBe(false);
    const staging = loadConfig({ ...REAL, TONIGHTLY_ENV: "staging" });
    expect(() => checkConfig({ ...staging, testerCodes: true, stagingSeedSignIn: true })).toThrow(TESTER_CODES_AND_SEED);
  });

  it("refuses to start in production with any value set", () => {
    for (const v of ["on", "off", "ON", "1"]) expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "production", TESTER_CODES: v }), v).toThrow(TESTER_CODES_IN_PRODUCTION);
    const prod = loadConfig({ ...REAL, TONIGHTLY_ENV: "production" });
    expect(prod.testerCodes).toBe(false);
    expect(() => checkConfig({ ...prod, testerCodes: true })).toThrow(TESTER_CODES_IN_PRODUCTION);
  });
});

describe("tester codes (API)", () => {
  let env: TestEnv; // tester codes on, as staging will be
  let open: TestEnv; // the open test sign-in, before the switch (same database, same keys)
  let sms: TestEnv; // ordinary SMS codes
  const reviewer = { phone: fakePhone(), code: "482915", until: new Date(Date.now() + 86_400_000) };

  beforeAll(async () => {
    env = await testEnv({ env: "staging", testerCodes: true, storeReview: reviewer });
    open = await testEnv({ env: "staging", stagingSeedSignIn: true });
    sms = await testEnv();
  });
  afterAll(async () => {
    await env.close();
    await open.close();
    await sms.close();
  });
  // The company-wide count of wrong tries is shared by every test here.
  beforeEach(() => env.admin.sql`delete from public.rate_limits`.then(() => undefined));

  const make = (phone: string, over: { label?: string; endsOn?: string } = {}) =>
    createTesterCode(env.deps, { label: "Group A, 1", phone, endsOn: day(30), actor: null, ...over });
  const enter = (phone: string, code: string, c: Caller = caller(env), extra: object = {}) =>
    c.client.call("otpVerify", { body: { phone, code, deviceId: "device-abc-1", platform: "ios", ...extra } });
  async function tester(phone = fakePhone()) {
    const made = await make(phone);
    const c = caller(env);
    const s = await enter(phone, made.code, c);
    c.token = s.accessToken;
    return { ...made, phone, c, s };
  }
  const end = (id: string) => env.admin.sql`update public.tester_codes set created_at = now() - interval '2 days', ends_at = now() - interval '1 second' where id = ${id}`;

  it("lets a new tester in with their own code, sends nothing, and ends the session with the code", async () => {
    const phone = fakePhone();
    const made = await make(phone);
    expect(made.code).toMatch(new RegExp(`^[${INVITE_ALPHABET}]{5}-[${INVITE_ALPHABET}]{5}$`));
    const c = caller(env);
    expect(await c.client.call("otpStart", { body: { phone } })).toMatchObject({ sent: true, codeKind: "invite" });
    expect(env.sms.sent).toHaveLength(0);
    const s = await enter(phone, made.code.toLowerCase().replace("-", ""), c); // typed without capitals or the dash
    expect(s.isNewAccount).toBe(true);
    expect(s.sessionEndsAt).toBe(made.endsAt);
    c.token = s.accessToken;
    expect((await c.client.call("getMe")).id).toBe(s.user.id);
    const r = await c.client.call("refresh", { body: { refreshToken: s.refreshToken } });
    expect(r.sessionEndsAt).toBe(made.endsAt);
  });

  it("signing in again needs no new code: the same one works, on the same account", async () => {
    const t = await tester();
    await t.c.client.call("signOut");
    const again = await enter(t.phone, t.code);
    expect(again.user.id).toBe(t.s.user.id);
    expect(again.isNewAccount).toBe(false);
  });

  it("keeps only hashes: neither the code nor the number is in the row or the log", async () => {
    const phone = fakePhone();
    const made = await make(phone);
    const rows = await env.admin.sql`select * from public.tester_codes where id = ${made.id}`;
    const log = await env.admin.sql`select * from public.audit_log where target_id = ${made.id}`;
    const kept = JSON.stringify([rows, log, await listTesterCodes(env.deps)]);
    expect(rows).toHaveLength(1);
    expect(log).toHaveLength(1);
    for (const secret of [made.code, made.code.replace("-", ""), phone, phone.slice(4)]) expect(kept).not.toContain(secret);
  });

  describe("nobody gets in without a live code", () => {
    it("the open test sign-in's any six digits, an SMS code and the store reviewer's number are all refused", async () => {
      const phone = fakePhone();
      for (const code of ["000000", "123456"]) await expectApiError(enter(phone, code), 400, "code_wrong");
      await caller(sms).client.call("otpStart", { body: { phone } });
      await expectApiError(enter(phone, sms.sms.lastCode(phone)!), 400, "code_wrong");
      await expectApiError(enter(reviewer.phone, reviewer.code), 400, "code_wrong");
      const made = await env.admin.sql`select private.user_by_phone(${phone}) as id`;
      expect(made[0]!.id).toBeNull(); // and no account was made
    });

    it("Google and Apple are refused, even with a good token from an account that exists", async () => {
      const google = await idToken(env.keys, { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT, sub: `g-${randomUUID()}` });
      const apple = await idToken(env.keys, { iss: "https://appleid.apple.com", aud: APPLE_CLIENT, sub: `a-${randomUUID()}`, nonce: "nonce-12345" });
      await expectApiError(caller(env).client.call("googleSignIn", { body: { idToken: google } }), 403, "forbidden");
      await expectApiError(caller(env).client.call("appleSignIn", { body: { idToken: apple, nonce: "nonce-12345" } }), 403, "forbidden");
    });

    it("someone signed in through the open door before the switch is out: access token and refresh token", async () => {
      const phone = fakePhone();
      const c = caller(env);
      const old = await caller(open).client.call("otpVerify", { body: { phone, code: "000000" } });
      c.token = old.accessToken;
      await expectApiError(c.client.call("getMe"), 401, "session_ended");
      await expectApiError(c.client.call("refresh", { body: { refreshToken: old.refreshToken } }), 401, "session_ended");
    });

    it("a web guest joining by phone needs a code too", async () => {
      const phone = fakePhone();
      await expectApiError(enter(phone, "000000", caller(env), { guest: { firstName: "Asha" } }), 400, "code_wrong");
      const made = await make(phone);
      expect((await enter(phone, made.code, caller(env), { guest: { firstName: "Asha" } })).user.kind).toBe("guest");
    });

    it("a token without the tester mark is refused even for a live tester session", async () => {
      const t = await tester();
      const plain = await signAccessToken(env.config, { sub: t.s.user.id, sid: t.s.sessionId, kind: "member" });
      t.c.token = plain.token;
      await expectApiError(t.c.client.call("getMe"), 401, "session_ended");
    });
  });

  describe("wrong codes say what is wrong, and nothing about the number", () => {
    it("a made-up code gets the same answer for a number with an account and one without", async () => {
      const t = await tester();
      const known = await expectApiError(enter(t.phone, newInviteCode()), 400, "code_wrong");
      const unknown = await expectApiError(enter(fakePhone(), newInviteCode()), 400, "code_wrong");
      expect(known.message).toBe(unknown.message);
      expect(await caller(env).client.call("otpStart", { body: { phone: t.phone } })).toEqual(await caller(env).client.call("otpStart", { body: { phone: fakePhone() } }));
    });

    it("your own unused code does not open someone else's account, nor say that it exists", async () => {
      const victim = await tester();
      const mine = await make(fakePhone());
      const known = await expectApiError(enter(victim.phone, mine.code), 400, "code_wrong");
      const unknown = await expectApiError(enter(fakePhone(), mine.code), 400, "code_wrong");
      expect(known.message).toBe(unknown.message);
    });

    it("a code someone uses says so to anyone else", async () => {
      const t = await tester();
      const e = await expectApiError(enter(fakePhone(), t.code), 400, "code_used_up");
      expect(e.message).toContain("Someone else is already using that code");
    });

    it("an ended code says so, its session stops, and a refresh does not bring it back", async () => {
      const t = await tester();
      await end(t.id);
      await expectApiError(enter(t.phone, t.code), 400, "code_expired");
      await expectApiError(t.c.client.call("refresh", { body: { refreshToken: t.s.refreshToken } }), 401, "session_ended");
    });

    it("a suspended tester stays out", async () => {
      const t = await tester();
      await env.admin.sql`update public.users set status = 'suspended' where id = ${t.s.user.id}`;
      await expectApiError(enter(t.phone, t.code), 403, "forbidden");
    });
  });

  describe("cancel", () => {
    it("signs the tester out of every phone at once, stops push, and the code no longer works", async () => {
      const t = await tester();
      const second = await enter(t.phone, t.code);
      await t.c.client.call("registerDevice", { body: { pushToken: `ExponentPushToken[${randomUUID().slice(0, 8)}]`, platform: "ios" } } as never);
      expect(await cancelTesterCode(env.deps, { id: t.id, actor: null })).toEqual({ id: t.id, signedOut: 2 });
      await expectApiError(t.c.client.call("getMe"), 401, "session_ended");
      for (const refreshToken of [t.s.refreshToken, second.refreshToken])
        await expectApiError(caller(env).client.call("refresh", { body: { refreshToken } }), 401, "session_ended");
      await expectApiError(enter(t.phone, t.code), 400, "code_expired");
      expect(await env.admin.sql`select 1 from public.devices where user_id = ${t.s.user.id}`).toHaveLength(0);
      await expectApiError(cancelTesterCode(env.deps, { id: t.id, actor: null }), 409, "conflict");
      await expectApiError(cancelTesterCode(env.deps, { id: randomUUID(), actor: null }), 404, "not_found");
    });

    it("a new code brings the same person back to the same account; the old one stays dead", async () => {
      const t = await tester();
      await expectApiError(make(t.phone), 409, "conflict"); // one live code per number
      await cancelTesterCode(env.deps, { id: t.id, actor: null });
      const next = await make(t.phone);
      expect((await enter(t.phone, next.code)).user.id).toBe(t.s.user.id);
      await expectApiError(enter(t.phone, t.code), 400, "code_expired");
    });

    it("a sign-in and a cancel sent together never leave the tester signed in", async () => {
      for (let i = 0; i < 5; i++) {
        const phone = fakePhone();
        const made = await make(phone);
        const [s] = await Promise.all([enter(phone, made.code).catch(() => null), cancelTesterCode(env.deps, { id: made.id, actor: null })]);
        if (!s) continue;
        const c = caller(env, { token: s.accessToken });
        await expectApiError(c.client.call("getMe"), 401, "session_ended");
      }
    });
  });

  describe("the switch-over: sign-ins from the open door are ended, not only refused (review pt1-r1, finding 1)", () => {
    /** Signed in through the open door before the switch, with push on. */
    async function openDoor(phone = fakePhone()) {
      const c = caller(open);
      const s = await c.client.call("otpVerify", { body: { phone, code: "000000" } });
      c.token = s.accessToken;
      const pushToken = await push(c);
      return { phone, c, s, pushToken };
    }
    async function push(c: Caller): Promise<string> {
      const pushToken = `ExponentPushToken[${randomUUID().slice(0, 12)}]`;
      await c.client.call("registerDevice", { body: { pushToken, platform: "ios" } });
      return pushToken;
    }
    const pushRows = async (userId: string) =>
      (await env.admin.sql<{ pushToken: string }[]>`select push_token from public.devices where user_id = ${userId}`).map((r) => r.pushToken);

    it("an old sign-in does not come back when the switch is turned off again; a tester's own sign-in is kept", async () => {
      const old = await openDoor();
      const t = await tester(old.phone); // the number now belongs to a real tester
      expect(t.s.user.id).toBe(old.s.user.id);
      expect((await endOpenDoorSessions(env.deps)).sessions).toBeGreaterThanOrEqual(1);
      expect((await t.c.client.call("getMe")).id).toBe(t.s.user.id);
      for (const later of [open, sms]) {
        await expectApiError(caller(later, { token: old.s.accessToken }).client.call("getMe"), 401, "session_ended");
        await expectApiError(caller(later).client.call("refresh", { body: { refreshToken: old.s.refreshToken } }), 401, "session_ended");
      }
      expect((await endOpenDoorSessions(env.deps)).sessions).toBe(0); // the next start finds nothing to do
      expect((await t.c.client.call("getMe")).id).toBe(t.s.user.id);
    });

    it("the older phone gets no more push, before and after the tester signs in; the tester's own phone does", async () => {
      const old = await openDoor();
      await endOpenDoorSessions(env.deps);
      expect(await pushRows(old.s.user.id)).toEqual([]);
      const t = await tester(old.phone);
      const mine = await push(t.c);
      await endOpenDoorSessions(env.deps);
      expect(await pushRows(t.s.user.id)).toEqual([mine]);
    });

    it("the older phone's push goes too when the tester was already signed in at the switch-over", async () => {
      const old = await openDoor();
      const t = await tester(old.phone);
      await endOpenDoorSessions(env.deps);
      expect(await pushRows(t.s.user.id)).not.toContain(old.pushToken);
    });

    it("cancelling a code stops push even if an open-door sign-in of the same number was never ended", async () => {
      const old = await openDoor();
      const t = await tester(old.phone);
      await push(t.c);
      await cancelTesterCode(env.deps, { id: t.id, actor: null });
      expect(await pushRows(t.s.user.id)).toEqual([]);
    });

    it("does nothing while the switch is off", async () => {
      const old = await openDoor();
      expect(await endOpenDoorSessions(open.deps)).toEqual({ sessions: 0, devices: 0 });
      expect((await old.c.client.call("getMe")).id).toBe(old.s.user.id);
      expect(await pushRows(old.s.user.id)).toEqual([old.pushToken]);
    });

    it("the hourly clean-up does the same, and stops push to a tester whose code has ended", async () => {
      const old = await openDoor();
      const [over, live] = [await tester(), await tester()];
      await push(over.c);
      const kept = await push(live.c);
      await end(over.id);
      await jobs["system.auth_cleanup"]!(env.deps, {} as never);
      expect(await pushRows(old.s.user.id)).toEqual([]);
      expect(await pushRows(over.s.user.id)).toEqual([]);
      expect(await pushRows(live.s.user.id)).toEqual([kept]);
      await expectApiError(old.c.client.call("getMe"), 401, "session_ended");
    });

    it.each(["src/server-main.ts", "src/server.ts", "src/modules/whatsapp/server-main.ts"])("starting the API with the switch on does it before the first call is answered (%s)", async (entry) => {
      const old = await openDoor();
      const root = resolve(__dirname, "../..");
      const api = spawn(process.execPath, ["--import", "tsx", entry], {
        cwd: root,
        env: { PATH: process.env.PATH, TONIGHTLY_ENV: "test", TESTER_CODES: "on", DATABASE_URL: TEST_DB_URL, API_PORT: "5187", NOTIFY_WORKER: "0", ...WA_TEST_KEYS },
      });
      try {
        await new Promise<void>((ok, no) => {
          let out = "";
          const read = (b: Buffer) => {
            out += String(b);
            if (out.includes("api listening")) ok();
          };
          api.stdout.on("data", read);
          api.stderr.on("data", read);
          api.on("exit", (code) => no(new Error(`the API stopped (${code}): ${out.slice(-2000)}`)));
        });
        await expectApiError(old.c.client.call("getMe"), 401, "session_ended"); // asked with the switch off: ended for good
        expect(await pushRows(old.s.user.id)).toEqual([]);
      } finally {
        const gone = new Promise((r) => api.once("exit", r));
        api.kill("SIGTERM");
        if (api.exitCode === null) await gone;
      }
    });
  });

  describe("limits on wrong tries", () => {
    it("per address: after 10 wrong tries even the right code waits, but another address gets in", async () => {
      const phone = fakePhone();
      const made = await make(phone);
      const c = caller(env);
      for (let i = 0; i < TESTER.wrongPerIp[0].max; i++) await expectApiError(enter(phone, newInviteCode(), c), 400, "code_wrong");
      const e = await expectApiError(enter(phone, made.code, c), 429, "rate_limited");
      expect(e.retryAfterSeconds).toBeGreaterThan(0);
      expect((await enter(phone, made.code)).user.hasPhone).toBe(true);
    });

    it("tries sent together are all counted", async () => {
      const c = caller(env);
      const phone = fakePhone();
      const codes = (await Promise.all(Array.from({ length: 16 }, () => enter(phone, newInviteCode(), c).then(() => "in", (e: { code: string }) => e.code)))).sort();
      expect(codes.filter((x) => x === "code_wrong")).toHaveLength(10);
      expect(codes.filter((x) => x === "rate_limited")).toHaveLength(6);
    });

    it("in total, across addresses: then everyone waits, and people already signed in are not touched", async () => {
      const t = await tester();
      await Promise.all(Array.from({ length: TESTER.wrongTotal[0].max }, () => expectApiError(enter(fakePhone(), newInviteCode()), 400, "code_wrong")));
      await expectApiError(enter(t.phone, t.code), 429, "rate_limited");
      expect((await t.c.client.call("getMe")).id).toBe(t.s.user.id);
    });

    it("right codes are not counted", async () => {
      const t = await tester();
      for (let i = 0; i < 12; i++) await enter(t.phone, t.code, t.c);
    });
  });

  describe("making codes", () => {
    it("refuses a bad number, a label with a number or email in it, and a last day that is past, too far or not real", async () => {
      await expectApiError(make("12"), 400, "bad_request");
      for (const label of ["A", "x".repeat(41), "Asha 0712 345 678", "asha@example.test"]) await expectApiError(make(fakePhone(), { label }), 400, "bad_request");
      for (const endsOn of [day(-2), day(95), "2027-02-30", "soon"]) await expectApiError(make(fakePhone(), { endsOn }), 400, "bad_request");
    });

    it("is refused in production", async () => {
      const deps = { ...env.deps, config: { ...env.config, env: "production" as const } };
      await expectApiError(createTesterCode(deps, { label: "Group A", phone: fakePhone(), endsOn: day(5), actor: null }), 403);
      await expectApiError(cancelTesterCode(deps, { id: randomUUID(), actor: null }), 403);
    });

    it("lists label and state only", async () => {
      const t = await tester();
      const unused = await make(fakePhone(), { label: "Group B, 1" });
      const list = await listTesterCodes(env.deps);
      expect(list.find((x) => x.id === t.id)).toMatchObject({ state: "in use", label: "Group A, 1" });
      expect(list.find((x) => x.id === unused.id)).toMatchObject({ state: "not used yet", label: "Group B, 1" });
    });
  });

  it("deleting the account deletes its codes, used and unused; the clean-up drops codes 30 days after they stop", async () => {
    const t = await tester();
    await cancelTesterCode(env.deps, { id: t.id, actor: null });
    const next = await make(t.phone);
    await env.admin.sql`select private.delete_account(${t.s.user.id}, false)`;
    expect(await env.admin.sql`select 1 from public.tester_codes where id in (${t.id}, ${next.id})`).toHaveLength(0);

    const [old, live] = [await make(fakePhone()), await make(fakePhone())];
    await env.admin.sql`update public.tester_codes set cancelled_at = now() - interval '31 days' where id = ${old.id}`;
    await jobs["system.auth_cleanup"]!(env.deps, {} as never);
    const left = (await listTesterCodes(env.deps)).map((x) => x.id);
    expect(left).toContain(live.id);
    expect(left).not.toContain(old.id);
  });

  it("with the switch off, invite codes do nothing and SMS sign-in works as before", async () => {
    const phone = fakePhone();
    const made = await make(phone);
    await expectApiError(caller(sms).client.call("otpVerify", { body: { phone, code: made.code } }), 400, "code_wrong");
    const s = await signIn(sms, { phone });
    expect((await s.client.call("getMe")).id).toBe(s.userId);
    expect((await caller(sms).client.call("otpStart", { body: { phone: fakePhone() } })).codeKind).toBeUndefined();
  });

  it("every route that starts a session is covered above", () => {
    // A new way in must be closed for testers too: add it to this list with a test.
    expect(Object.keys(authHandlers).filter((n) => /otpVerify|SignIn|refresh/.test(n)).sort()).toEqual(["appleSignIn", "googleSignIn", "otpVerify", "refresh"]);
  });
});
