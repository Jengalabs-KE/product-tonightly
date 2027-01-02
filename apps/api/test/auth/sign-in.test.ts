/**
 * Sign-in with the mock SMS provider and its limits (plan/01 6.1): codes expire in 5 minutes,
 * 5 tries, limits per number, device and IP; sessions rotate and can be ended; Google and Apple
 * tokens are checked; staff roles.
 */
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hmac } from "../../src/lib/crypto";
import { MockSmsProvider } from "../../src/lib/providers";
import { makeDeps } from "../../src/deps";
import { buildApp } from "../../src/app";
import { APPLE_CLIENT, caller, expectApiError, fakePhone, GOOGLE_CLIENT, idToken, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;

/** Clears one number's 30-second wait, as if 30 seconds had passed (the hour and day limits keep counting). */
async function skipResendWait(phone: string): Promise<void> {
  const [h] = await env.admin.sql<{ h: string }[]>`select private.phone_hash(${phone}) as h`;
  const bucket = hmac(env.config.hashKey, `otp.phone.30s:phone:${h!.h}`).slice(0, 40);
  await env.admin.sql`delete from public.rate_limits where bucket = ${bucket}`;
}

beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("phone sign-in", () => {
  it("sends a 6-digit code and signs a new person in", async () => {
    const c = caller(env);
    const phone = fakePhone();
    const start = await c.client.call("otpStart", { body: { phone } });
    expect(start).toEqual({ sent: true, expiresInSeconds: 300, resendAfterSeconds: 30 });
    const sms = env.sms.sent.at(-1)!;
    expect(sms.to).toBe(phone);
    expect(sms.body).toMatch(/^Your Plansy code is \d{6}\. It expires in 5 minutes\. Never share it\.$/);
    const s = await c.client.call("otpVerify", { body: { phone, code: env.sms.lastCode(phone)! } });
    expect(s.isNewAccount).toBe(true);
    expect(s.user).toMatchObject({ kind: "member", hasPhone: true, staffRoles: [] });
    expect(Date.parse(s.expiresAt) - Date.now()).toBeLessThanOrEqual(900_000);

    // The second sign-in finds the same account.
    const c2 = caller(env);
    await env.admin.sql`delete from public.rate_limits`;
    await c2.client.call("otpStart", { body: { phone } });
    const s2 = await c2.client.call("otpVerify", { body: { phone, code: env.sms.lastCode(phone)! } });
    expect(s2.user.id).toBe(s.user.id);
    expect(s2.isNewAccount).toBe(false);
  });

  it("accepts a local Kenyan number and stores it once, encrypted, never in auth.users", async () => {
    const phone = fakePhone();
    const local = "0" + phone.slice(4); // +254000... -> 0000...
    const c = caller(env);
    await c.client.call("otpStart", { body: { phone: local } });
    const s = await c.client.call("otpVerify", { body: { phone, code: env.sms.lastCode(phone)! } });
    const [u] = await env.admin.sql<{ enc: Buffer; hash: string; authPhone: string | null; authEmail: string | null }[]>`
      select u.phone_enc as enc, u.phone_hash as hash, a.phone as auth_phone, a.email as auth_email
        from public.users u join auth.users a on a.id = u.id where u.id = ${s.user.id}`;
    expect(u!.enc.toString("latin1")).not.toContain(phone.slice(4));
    expect(u!.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(u!.authPhone).toBeNull();
    expect(u!.authEmail).toBeNull();
    const codes = await env.admin.sql<{ codeHash: string }[]>`select code_hash from public.auth_codes where phone_hash = private.phone_hash(${phone})`;
    const sent = env.sms.lastCode(phone)!;
    // This number's own: among all the hashes that other files left, one can hold these six digits by chance.
    expect(codes.length).toBeGreaterThan(0);
    expect(codes.every((c) => !c.codeHash.includes(sent))).toBe(true);
  });

  it("refuses numbers that are not phone numbers", async () => {
    await expectApiError(caller(env).client.call("otpStart", { body: { phone: "12345" } }), 400);
    await expectApiError(caller(env).client.call("otpStart", { body: { phone: "+0123456789" } }), 400);
  });

  it("gives 5 tries, then the code is dead", async () => {
    const c = caller(env);
    const phone = fakePhone();
    await c.client.call("otpStart", { body: { phone } });
    const right = env.sms.lastCode(phone)!;
    const wrong = right === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await expectApiError(c.client.call("otpVerify", { body: { phone, code: wrong } }), 400, "code_wrong");
    await expectApiError(c.client.call("otpVerify", { body: { phone, code: right } }), 400, "code_wrong");
  });

  it("expires codes after 5 minutes", async () => {
    const c = caller(env);
    const phone = fakePhone();
    await c.client.call("otpStart", { body: { phone } });
    await env.admin.sql`update public.auth_codes set created_at = now() - interval '6 minutes', expires_at = now() - interval '1 minute'
                         where created_at > now() - interval '5 seconds'`;
    await expectApiError(c.client.call("otpVerify", { body: { phone, code: env.sms.lastCode(phone)! } }), 400, "code_wrong");
  });

  it("a new code replaces the old one, and the number waits 30 seconds between codes", async () => {
    const c = caller(env);
    const phone = fakePhone();
    await c.client.call("otpStart", { body: { phone } });
    const first = env.sms.lastCode(phone)!;
    const e = await expectApiError(c.client.call("otpStart", { body: { phone } }), 429, "rate_limited");
    expect(e.retryAfterSeconds).toBeGreaterThan(0);
    expect(e.retryAfterSeconds).toBeLessThanOrEqual(30);
    const raw = await c.raw("POST", "/auth/otp/start", { phone });
    expect(raw.status).toBe(429);
    expect(raw.headers.get("retry-after")).toBeTruthy();
    // Past the 30-second wait, a second code replaces the first.
    await skipResendWait(phone);
    await c.client.call("otpStart", { body: { phone } });
    const second = env.sms.lastCode(phone)!;
    if (second !== first) await expectApiError(c.client.call("otpVerify", { body: { phone, code: first } }), 400, "code_wrong");
    await c.client.call("otpVerify", { body: { phone, code: second } });
  });

  it("allows at most 5 codes an hour per number", async () => {
    const phone = fakePhone();
    for (let i = 0; i < 5; i++) {
      await caller(env).client.call("otpStart", { body: { phone } });
      await skipResendWait(phone);
    }
    await expectApiError(caller(env).client.call("otpStart", { body: { phone } }), 429, "rate_limited");
    expect(env.sms.count(phone)).toBe(5);
  });

  it("allows at most 10 codes an hour per device", async () => {
    const deviceId = `device-${Date.now()}`;
    for (let i = 0; i < 10; i++) await caller(env).client.call("otpStart", { body: { phone: fakePhone(), deviceId } });
    await expectApiError(caller(env).client.call("otpStart", { body: { phone: fakePhone(), deviceId } }), 429, "rate_limited");
  });

  it("allows at most 30 code requests an hour per IP, signed in or not", async () => {
    const ip = "10.99.99.1";
    const signed = await signIn(env, { ip: "10.99.99.2" });
    for (let i = 0; i < 29; i++) await caller(env, { ip }).client.call("otpStart", { body: { phone: fakePhone() } });
    // A signed-in caller from the same IP still counts against the IP.
    const same = caller(env, { ip, token: signed.token });
    await same.client.call("otpStart", { body: { phone: fakePhone() } });
    await expectApiError(same.client.call("otpStart", { body: { phone: fakePhone() } }), 429, "rate_limited");
    await expectApiError(caller(env, { ip }).client.call("otpStart", { body: { phone: fakePhone() } }), 429, "rate_limited");
  });

  it("behind our proxy, the caller's own X-Forwarded-For entries are ignored", async () => {
    const real = "10.98.98.1";
    for (let i = 0; i < 30; i++) {
      await caller(env, { ip: `${10 + i}.0.0.1, ${real}` }).client.call("otpStart", { body: { phone: fakePhone() } });
    }
    await expectApiError(caller(env, { ip: `99.9.9.9, ${real}` }).client.call("otpStart", { body: { phone: fakePhone() } }), 429, "rate_limited");
  });

  it("limits wrong guesses per number across codes (5 codes an hour, 5 tries each)", async () => {
    const phone = fakePhone();
    const c = caller(env);
    for (let round = 0; round < 5; round++) {
      await skipResendWait(phone);
      await c.client.call("otpStart", { body: { phone } });
      const wrong = env.sms.lastCode(phone) === "999999" ? "888888" : "999999";
      for (let i = 0; i < 5; i++) await expectApiError(c.client.call("otpVerify", { body: { phone, code: wrong } }), 400, "code_wrong");
      // The code is dead now, even with the right digits.
      await expectApiError(c.client.call("otpVerify", { body: { phone, code: env.sms.lastCode(phone)! } }), 400, "code_wrong");
    }
    // No more codes this hour, so nothing left to guess at.
    await skipResendWait(phone);
    await expectApiError(c.client.call("otpStart", { body: { phone } }), 429, "rate_limited");
  });

  it("an IPv4 address seen through an IPv6 socket counts as itself", async () => {
    const { ipKey } = await import("../../src/lib/limits");
    expect(ipKey("::ffff:10.1.2.3")).toBe("10.1.2.3");
    expect(ipKey("::ffff:10.9.9.9")).not.toBe(ipKey("::ffff:10.1.2.3"));
    expect(ipKey("2001:db8:aa:bb:1::1")).toBe("2001:db8:aa:bb::/64");
    expect(ipKey("2001:db8:aa:bb:1::1", 48)).toBe("2001:db8:aa::/48");
  });

  it("counts IPv6 callers per /64, and a whole /48 has a cap of its own", async () => {
    for (let i = 0; i < 100; i++) {
      await caller(env, { ip: `2001:db8:99:${(i + 1).toString(16)}::1` }).client.call("otpStart", { body: { phone: fakePhone() } });
    }
    await expectApiError(caller(env, { ip: "2001:db8:99:ffff::1" }).client.call("otpStart", { body: { phone: fakePhone() } }), 429, "rate_limited");
  });

  it("counts IPv6 callers per /64", async () => {
    for (let i = 0; i < 30; i++) {
      await caller(env, { ip: `2001:db8:77:1::${(i + 1).toString(16)}` }).client.call("otpStart", { body: { phone: fakePhone() } });
    }
    await expectApiError(caller(env, { ip: "2001:db8:77:1:ffff::9" }).client.call("otpStart", { body: { phone: fakePhone() } }), 429, "rate_limited");
    await caller(env, { ip: "2001:db8:77:2::1" }).client.call("otpStart", { body: { phone: fakePhone() } });
  });

  it("company-wide caps stop phone sign-in when reached (fails closed)", async () => {
    const capped = await testEnv({ sms: { ...env.config.sms, maxPerHour: 3, maxPerDay: 1000 } });
    await capped.admin.sql`delete from public.rate_limits`;
    const member = await signIn(capped);
    for (let i = 0; i < 2; i++) await caller(capped).client.call("otpStart", { body: { phone: fakePhone() } });
    await expectApiError(caller(capped).client.call("otpStart", { body: { phone: fakePhone() } }), 429, "rate_limited");
    // Someone who already has an account can still get a code: filling the cap can't lock members out.
    await skipResendWait(member.phone!);
    await caller(capped).client.call("otpStart", { body: { phone: member.phone! } }).catch(async () => {
      throw new Error("an existing member was refused by the company-wide cap");
    });
    await capped.admin.sql`delete from public.rate_limits`;
    await capped.close();
  });

  it("says plainly when the code could not be sent", async () => {
    env.sms.failNext();
    await expectApiError(caller(env).client.call("otpStart", { body: { phone: fakePhone() } }), 503, "unavailable");
  });

  it("the mock provider never sends to a real number", async () => {
    // +44 7700 900xxx is the UK's range kept for drama: it can never belong to anyone.
    await expect(new MockSmsProvider().send({ to: "+447700900123", body: "x" })).rejects.toThrow(/fake range/);
    // The API refuses it before any provider: codes go only to the countries we serve.
    await expectApiError(caller(env).client.call("otpStart", { body: { phone: "+447700900123" } }), 400);
    await expectApiError(caller(env).client.call("otpStart", { body: { phone: "+88212345678" } }), 400);
  });
});

describe("sessions", () => {
  it("refresh tokens work once; reusing an old one ends the session", async () => {
    const a = await signIn(env);
    const r1 = await a.client.call("refresh", { body: { refreshToken: a.session.refreshToken } });
    expect(r1.sessionId).toBe(a.session.sessionId);
    expect(r1.refreshToken).not.toBe(a.session.refreshToken);
    // Within 10 seconds, an old token is refused but the session lives (two tabs refreshing at once).
    await expectApiError(a.client.call("refresh", { body: { refreshToken: a.session.refreshToken } }), 409);
    await env.admin.sql`update public.api_sessions set rotated_at = now() - interval '1 minute' where id = ${a.session.sessionId}`;
    // Later, the old token again: treated as stolen, and the whole session ends.
    await expectApiError(a.client.call("refresh", { body: { refreshToken: a.session.refreshToken } }), 401, "session_ended");
    await expectApiError(a.client.call("refresh", { body: { refreshToken: r1.refreshToken } }), 401, "session_ended");
    a.token = r1.accessToken;
    await expectApiError(a.client.call("getMe"), 401, "session_ended");
  });

  it("signing out stops the access token at once", async () => {
    const a = await signIn(env);
    await a.client.call("getMe");
    await a.client.call("signOut");
    await expectApiError(a.client.call("getMe"), 401, "session_ended");
  });

  it("lists devices and ends one", async () => {
    const phone = fakePhone();
    const a = await signIn(env, { phone });
    await env.admin.sql`delete from public.rate_limits`;
    const b = await signIn(env, { phone });
    const list = await a.client.call("listSessions");
    expect(list.sessions.map((s) => s.id).sort()).toEqual([a.session.sessionId, b.session.sessionId].sort());
    expect(list.sessions.find((s) => s.current)!.id).toBe(a.session.sessionId);
    await a.client.call("endSession", { params: { sessionId: b.session.sessionId } });
    await expectApiError(b.client.call("getMe"), 401);
    await expectApiError(a.client.call("endSession", { params: { sessionId: b.session.sessionId } }), 404);
  });

  it("refuses forged, expired and badly formed tokens", async () => {
    const a = await signIn(env);
    const forged = a.token!.slice(0, -4) + (a.token!.endsWith("AAAA") ? "BBBB" : "AAAA");
    await expectApiError(caller(env, { token: forged }).client.call("getMe"), 401);
    const r = await caller(env).raw("GET", "/me", undefined, { authorization: "Token abc" });
    expect(r.status).toBe(401);
    const { signAccessToken } = await import("../../src/modules/auth/tokens");
    const old = await signAccessToken(env.config, { sub: a.userId, sid: a.session.sessionId, kind: "member" }, Date.now() - 3600_000);
    await expectApiError(caller(env, { token: old.token }).client.call("getMe"), 401, "session_ended");
  });

  it("a suspended account is refused", async () => {
    const a = await signIn(env);
    await env.admin.sql`update public.users set status = 'suspended' where id = ${a.userId}`;
    await expectApiError(a.client.call("getMe"), 403);
  });
});

describe("web guests", () => {
  it("a guest who installs the app with the same number becomes a full account", async () => {
    const phone = fakePhone();
    const g = await signIn(env, { phone, guest: "Akinyi" });
    expect(g.session.user).toMatchObject({ kind: "guest", firstName: "Akinyi" });
    await expectApiError(g.client.call("createCrew", { body: { name: "Nope" } }), 403, "guest_not_allowed");
    await env.admin.sql`delete from public.rate_limits`;
    const m = await signIn(env, { phone });
    expect(m.userId).toBe(g.userId);
    expect(m.session.user.kind).toBe("member");
    await m.client.call("createCrew", { body: { name: "Now yes" } });
  });
});

describe("Google and Apple", () => {
  it("signs in with a valid Google token, and again to the same account", async () => {
    const tok = await idToken(env.keys, { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT, sub: `g-${Date.now()}`, given_name: "Njeri", email_verified: true });
    const s = await caller(env).client.call("googleSignIn", { body: { idToken: tok } });
    expect(s.isNewAccount).toBe(true);
    expect(s.user).toMatchObject({ firstName: "Njeri", hasPhone: false });
    const again = await caller(env).client.call("googleSignIn", { body: { idToken: tok } });
    expect(again.user.id).toBe(s.user.id);
  });

  it("refuses the wrong audience, an expired token and a wrong nonce", async () => {
    const sub = `g-${Date.now()}`;
    const wrongAud = await idToken(env.keys, { iss: "https://accounts.google.com", aud: "someone-else", sub });
    await expectApiError(caller(env).client.call("googleSignIn", { body: { idToken: wrongAud } }), 401);
    const expired = await idToken(env.keys, { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT, sub }, "-5m");
    await expectApiError(caller(env).client.call("googleSignIn", { body: { idToken: expired } }), 401);
    const withNonce = await idToken(env.keys, { iss: "https://accounts.google.com", aud: GOOGLE_CLIENT, sub, nonce: "nonce-one-1" });
    await expectApiError(caller(env).client.call("googleSignIn", { body: { idToken: withNonce, nonce: "nonce-two-2" } }), 401);
  });

  it("Apple needs the nonce's hash in the token", async () => {
    const nonce = `raw-nonce-${Date.now()}`;
    const hashed = createHash("sha256").update(nonce).digest("hex");
    const tok = await idToken(env.keys, { iss: "https://appleid.apple.com", aud: APPLE_CLIENT, sub: `a-${Date.now()}`, nonce: hashed });
    const s = await caller(env).client.call("appleSignIn", { body: { idToken: tok, nonce, firstName: "Otieno" } });
    expect(s.user.firstName).toBe("Otieno");
    await expectApiError(caller(env).client.call("appleSignIn", { body: { idToken: tok, nonce: "another-nonce" } }), 401);
  });

  it("says so when a provider is not set up", async () => {
    const deps = makeDeps({ ...env.deps, idTokens: { configured: () => false, verify: async () => { throw new Error("no"); } } });
    const app = buildApp(deps);
    const r = await app.request("http://api.test/auth/google", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.1.1.1" },
      body: JSON.stringify({ idToken: "x".repeat(40) }),
    });
    expect(r.status).toBe(503);
  });
});

describe("staff roles", () => {
  it("only staff reach staff routes, only the founder grants, and there is always one founder", async () => {
    const founder = await signIn(env);
    const ops = await signIn(env);
    const nobody = await signIn(env);
    await env.admin.sql`delete from public.staff_roles`;
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${founder.userId}, 'founder')`;

    await expectApiError(nobody.client.call("staffListRoles"), 403);
    const row = await founder.client.call("staffGrantRole", { body: { userId: ops.userId, role: "ops" } });
    expect(row).toMatchObject({ userId: ops.userId, role: "ops", grantedBy: founder.userId });
    await expectApiError(founder.client.call("staffGrantRole", { body: { userId: ops.userId, role: "ops" } }), 409);
    expect((await ops.client.call("getMe")).staffRoles).toEqual(["ops"]);
    expect((await ops.client.call("staffListRoles")).roles).toHaveLength(2);
    await expectApiError(ops.client.call("staffGrantRole", { body: { userId: nobody.userId, role: "ops" } }), 403);

    const ended = await ops.client.call("staffEndUserSessions", { params: { userId: nobody.userId } });
    expect(ended.ended).toBe(1);
    await expectApiError(nobody.client.call("getMe"), 401);

    await expectApiError(founder.client.call("staffRevokeRole", { params: { userId: founder.userId, role: "founder" } }), 409);
    await founder.client.call("staffRevokeRole", { params: { userId: ops.userId, role: "ops" } });
    await expectApiError(ops.client.call("staffListRoles"), 403);
    const [log] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where action like 'staff_role.%' and target_id = ${ops.userId}`;
    expect(log!.n).toBe(2);
  });

  it("with a gateway secret set, staff routes also need it", async () => {
    const founder = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${founder.userId}, 'founder') on conflict do nothing`;
    const deps = makeDeps({ ...env.deps, config: { ...env.config, staffGatewaySecret: "gateway-secret-value" } });
    const app = buildApp(deps);
    const req = (h: Record<string, string>) =>
      app.request("http://api.test/staff/roles", { headers: { authorization: `Bearer ${founder.token}`, "x-forwarded-for": "10.2.2.2", ...h } });
    expect((await req({})).status).toBe(403);
    expect((await req({ "x-staff-gateway": "wrong" })).status).toBe(403);
    expect((await req({ "x-staff-gateway": "gateway-secret-value" })).status).toBe(200);
  });
});
