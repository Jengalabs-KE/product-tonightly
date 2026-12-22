/**
 * Sign-in and guest security (plan/17 T9): sign out everywhere, session expiry, rate limits on sign-in
 * and guest routes, the guest site's shared secret, and coming back while deletion is pending.
 * Needs the database: `pnpm --filter @tonightly/api test:db`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { configWarnings, loadConfig } from "../../src/config";
import { jobHandlers } from "../../src/worker/handlers";
import { hmac } from "../../src/lib/crypto";
import { GUEST_LINK_MISSES, OTP } from "../../src/lib/limits";
import { requireConsent } from "../../src/modules/consents/routes";
import { caller, expectApiError, fakeIp, fakePhone, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** Signs the same number in again on another device (the 30-second resend wait is cleared). */
async function anotherDevice(phone: string) {
  await env.admin.sql`delete from public.rate_limits`;
  return signIn(env, { phone });
}

describe("sign out everywhere", () => {
  it("ends every session of the caller and nobody else's; old access and refresh tokens are refused", async () => {
    const a1 = await signIn(env);
    const a2 = await anotherDevice(a1.phone!);
    const b1 = await signIn(env);
    const b2 = await anotherDevice(b1.phone!);
    expect(a2.userId).toBe(a1.userId);
    expect(b2.userId).toBe(b1.userId);

    expect(await a1.client.call("signOutEverywhere")).toEqual({ ended: 2 });

    // Both of A's devices: access tokens stop at once, refresh tokens are refused.
    for (const a of [a1, a2]) {
      await expectApiError(a.client.call("getMe"), 401, "session_ended");
      await expectApiError(caller(env).client.call("refresh", { body: { refreshToken: a.session.refreshToken } }), 401, "session_ended");
    }
    // B is untouched: both devices still work and can refresh.
    for (const b of [b1, b2]) {
      expect((await b.client.call("getMe")).id).toBe(b1.userId);
      const next = await caller(env).client.call("refresh", { body: { refreshToken: b.session.refreshToken } });
      expect(next.user.id).toBe(b1.userId);
    }
    const [n] = await env.admin.sql<{ live: number }[]>`
      select count(*)::int as live from public.api_sessions where user_id = ${a1.userId} and revoked_at is null`;
    expect(n!.live).toBe(0);
  });

  it("needs a sign-in", async () => {
    await expectApiError(caller(env).client.call("signOutEverywhere"), 401);
  });

  const deviceCount = async (userId: string) =>
    (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.devices where user_id = ${userId}`)[0]!.n;
  const token = () => `ExponentPushToken[${fakePhone().replace(/\D/g, "")}${Date.now()}]`;

  it("removes every push token of the caller (not another account's); a phone that signs in again registers again", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    await a.client.call("registerDevice", { body: { pushToken: token(), platform: "ios" } });
    await a.client.call("registerDevice", { body: { pushToken: token(), platform: "android" } });
    await b.client.call("registerDevice", { body: { pushToken: token(), platform: "ios" } });
    expect(await deviceCount(a.userId)).toBe(2);

    await a.client.call("signOutEverywhere");
    expect(await deviceCount(a.userId)).toBe(0);
    expect(await deviceCount(b.userId)).toBe(1);

    const back = await anotherDevice(a.phone!);
    await back.client.call("registerDevice", { body: { pushToken: token(), platform: "ios" } });
    expect(await deviceCount(a.userId)).toBe(1);
  });

  it("asking for account deletion also removes the push tokens", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    await a.client.call("registerDevice", { body: { pushToken: token(), platform: "ios" } });
    await b.client.call("registerDevice", { body: { pushToken: token(), platform: "ios" } });
    expect((await a.raw("POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
    expect(await deviceCount(a.userId)).toBe(0);
    expect(await deviceCount(b.userId)).toBe(1);
  });
});

describe("session expiry", () => {
  it("an expired member session cannot refresh", async () => {
    const a = await signIn(env);
    await env.admin.sql`update public.api_sessions set expires_at = now() - interval '1 second' where id = ${a.session.sessionId}`;
    await expectApiError(caller(env).client.call("refresh", { body: { refreshToken: a.session.refreshToken } }), 401, "session_ended");
    await expectApiError(a.client.call("getMe"), 401, "session_ended");
  });

  it("an expired guest session cannot refresh", async () => {
    const g = await signIn(env, { guest: "Wanjiru" });
    expect(g.session.user.kind).toBe("guest");
    await env.admin.sql`update public.api_sessions set expires_at = now() - interval '1 second' where id = ${g.session.sessionId}`;
    await expectApiError(caller(env).client.call("refresh", { body: { refreshToken: g.session.refreshToken } }), 401, "session_ended");
  });
});

describe("sign-in rate limits", () => {
  it("asking for a code again at once answers 429", async () => {
    const c = caller(env);
    const phone = fakePhone();
    await c.client.call("otpStart", { body: { phone } });
    const e = await expectApiError(c.client.call("otpStart", { body: { phone } }), 429, "rate_limited");
    expect(e.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("tries at live codes for one number answer 429 past the limit, from any address", async () => {
    const phone = fakePhone();
    const [h] = await env.admin.sql<{ h: string }[]>`select private.phone_hash(${phone}) as h`;
    const resendWait = hmac(env.config.hashKey, `otp.phone.30s:phone:${h!.h}`).slice(0, 40);
    const newCode = async () => {
      await env.admin.sql`delete from public.rate_limits where bucket = ${resendWait}`;
      await caller(env).client.call("otpStart", { body: { phone } });
      return env.sms.lastCode(phone)!;
    };
    const max = OTP.verifyPerPhone[0].max;
    let code = "";
    for (let i = 0; i < max; i++) {
      // A code dies after its own 5 tries, so a fresh one is needed to keep going.
      if (i % OTP.maxAttempts === 0) code = await newCode();
      const wrong = code === "000000" ? "111111" : "000000";
      // A new address every try: the per-number limit still holds.
      await expectApiError(caller(env, { ip: fakeIp() }).client.call("otpVerify", { body: { phone, code: wrong } }), 400);
    }
    code = await newCode();
    await expectApiError(caller(env, { ip: fakeIp() }).client.call("otpVerify", { body: { phone, code } }), 429, "rate_limited");
  });

  it("tries with no live code leave the number's limit alone, and its owner signs in", async () => {
    const phone = fakePhone();
    const tryOnce = () => expectApiError(caller(env, { ip: fakeIp() }).client.call("otpVerify", { body: { phone, code: "000000" } }), 400, "code_expired");
    const many = OTP.verifyPerPhone[0].max + 5;
    // No code was ever sent.
    for (let i = 0; i < many; i++) await tryOnce();
    // A code was sent but has run out.
    await caller(env).client.call("otpStart", { body: { phone } });
    const [h] = await env.admin.sql<{ h: string }[]>`select private.phone_hash(${phone}) as h`;
    await env.admin.sql`update public.auth_codes set created_at = now() - interval '6 minutes', expires_at = now() - interval '1 minute'
                         where phone_hash = ${h!.h}`;
    for (let i = 0; i < many; i++) await tryOnce();

    const resendWait = hmac(env.config.hashKey, `otp.phone.30s:phone:${h!.h}`).slice(0, 40);
    await env.admin.sql`delete from public.rate_limits where bucket = ${resendWait}`;
    await caller(env).client.call("otpStart", { body: { phone } });
    const s = await caller(env).client.call("otpVerify", { body: { phone, code: env.sms.lastCode(phone)! } });
    expect(s.user.hasPhone).toBe(true);
  });

  it("tries with no live code still count against the address", async () => {
    const ip = fakeIp();
    const max = OTP.verifyPerIp[0].max;
    for (let i = 0; i < max; i++) {
      await expectApiError(caller(env, { ip }).client.call("otpVerify", { body: { phone: fakePhone(), code: "000000" } }), 400, "code_expired");
    }
    await expectApiError(caller(env, { ip }).client.call("otpVerify", { body: { phone: fakePhone(), code: "000000" } }), 429, "rate_limited");
  });
});

describe("guest link guessing", () => {
  async function liveLink(): Promise<string> {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple" } });
    for (const placeId of await seedPlaces(env, 2)) await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId } });
    return plan.linkCode!;
  }
  const bogus = () => `zz${Math.random().toString(36).slice(2, 10)}`;

  it("an address past the miss limit gets 429 on every guest link, real ones too; others are not affected", async () => {
    const code = await liveLink();
    const prober = caller(env, { ip: fakeIp() });
    for (let i = 0; i < GUEST_LINK_MISSES.max; i++) {
      await expectApiError(prober.client.call("getGuestPlan", { params: { linkCode: bogus() } }), 404, "link_gone");
    }
    await expectApiError(prober.client.call("getGuestPlan", { params: { linkCode: bogus() } }), 429, "rate_limited");
    // A hit now tells the prober nothing: also 429.
    await expectApiError(prober.client.call("getGuestPlan", { params: { linkCode: code } }), 429, "rate_limited");
    await expectApiError(prober.client.call("joinGuestPlan", { params: { linkCode: code }, body: {} }), 429, "rate_limited");
    // Someone else still opens the link.
    const card = await caller(env, { ip: fakeIp() }).client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.status).toBeDefined();
  });

  it("the guest album routes count misses and are shut by the same limit", async () => {
    const code = await liveLink();
    const prober = caller(env, { ip: fakeIp() });
    for (let i = 0; i < GUEST_LINK_MISSES.max; i++) {
      await expectApiError(prober.client.call("getGuestAlbum", { params: { linkCode: bogus() } }), 404, "link_gone");
    }
    await expectApiError(prober.client.call("getGuestAlbum", { params: { linkCode: code } }), 429, "rate_limited");
    await expectApiError(prober.client.call("getGuestPlan", { params: { linkCode: code } }), 429, "rate_limited");
  });
});

describe("guest site shared secret", () => {
  const SECRET = "s".repeat(40);
  let site: TestEnv;
  beforeAll(async () => {
    // The API as staging runs it with GUEST_GATEWAY_SECRET set; requests come from the guest site's server.
    site = await testEnv({ guestGatewaySecret: SECRET });
  });
  afterAll(async () => site.close());

  const SITE_IP = "10.250.0.1"; // the guest web server: every guest's request comes from here
  const viaSite = (guestIp: string, secret: string | null) =>
    caller(site, { ip: SITE_IP, headers: { ...(secret === null ? {} : { "x-guest-gateway": secret }), "x-guest-client-ip": guestIp } });

  it("two guests behind the site, with the secret, are counted apart", async () => {
    await site.admin.sql`delete from public.rate_limits`;
    const one = viaSite("198.51.100.10", SECRET);
    for (let i = 0; i < GUEST_LINK_MISSES.max; i++) await expectApiError(one.client.call("getGuestPlan", { params: { linkCode: `zzA${String(i).padStart(5, "0")}` } }), 404);
    await expectApiError(one.client.call("getGuestPlan", { params: { linkCode: "zzAfinal" } }), 429, "rate_limited");
    // The second guest, through the same server, is still counted on their own.
    await expectApiError(viaSite("198.51.100.11", SECRET).client.call("getGuestPlan", { params: { linkCode: "zzBfirst" } }), 404, "link_gone");
  });

  it("a wrong or missing secret does not let a caller choose their address", async () => {
    await site.admin.sql`delete from public.rate_limits`;
    // Without the right secret the header is ignored: every try counts against the caller's own address,
    // however many addresses they claim.
    for (let i = 0; i < GUEST_LINK_MISSES.max; i++) {
      const secret = i % 2 === 0 ? "wrong-secret-wrong-secret-wrong-secret" : null;
      await expectApiError(viaSite(`198.51.100.${(i % 200) + 20}`, secret).client.call("getGuestPlan", { params: { linkCode: `zzC${String(i).padStart(5, "0")}` } }), 404);
    }
    await expectApiError(viaSite("203.0.113.99", "wrong").client.call("getGuestPlan", { params: { linkCode: "zzCfinal" } }), 429, "rate_limited");
    await expectApiError(viaSite("203.0.113.98", null).client.call("getGuestPlan", { params: { linkCode: "zzCfinal2" } }), 429, "rate_limited");
  });
});

describe("coming back while deletion is pending", () => {
  it("signs in with a real code inside the grace days and cancels; other routes still refuse", async () => {
    const a = await signIn(env);
    expect((await a.raw("POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
    // The undo window of the asking session is over.
    await env.admin.sql`update public.api_sessions set expires_at = now() - interval '1 second' where user_id = ${a.userId}`;

    const back = await anotherDevice(a.phone!);
    expect(back.userId).toBe(a.userId);
    expect(back.session.user.deleteAt).toBeTruthy();
    await expectApiError(back.client.call("getMe"), 401);
    await expectApiError(back.client.call("listSessions"), 401);
    const st = (await (await back.raw("GET", "/me/account-deletion")).json()) as { scheduled: boolean };
    expect(st.scheduled).toBe(true);

    // A refresh keeps the session going (the screen stays open) but never past the deletion date.
    const refreshed = await caller(env).client.call("refresh", { body: { refreshToken: back.session.refreshToken } });
    expect(Date.parse(refreshed.sessionEndsAt)).toBeLessThanOrEqual(Date.parse(back.session.user.deleteAt!));
    back.token = refreshed.accessToken;

    expect((await back.raw("DELETE", "/me/account-deletion")).status).toBe(200);
    expect((await back.client.call("getMe")).id).toBe(a.userId);
  });

  it("after the deletion date sign-in is refused, and once deleted the number starts a new account", async () => {
    const a = await signIn(env);
    expect((await a.raw("POST", "/me/account-deletion", { confirm: "DELETE" })).status).toBe(202);
    await env.admin.sql`update public.users set deleted_at = now() - interval '1 minute' where id = ${a.userId}`;
    await expectApiError(anotherDevice(a.phone!), 403, "forbidden");

    await jobHandlers["system.retention_sweep"]!(env.deps, { id: 0, kind: "system.retention_sweep", payload: {}, attempts: 1, maxAttempts: 3 });
    expect(await env.admin.sql`select 1 from public.users where id = ${a.userId}`).toHaveLength(0);
    const fresh = await anotherDevice(a.phone!);
    expect(fresh.userId).not.toBe(a.userId);
    expect(fresh.session.isNewAccount).toBe(true);
  });
});

describe("contacts consent (T10)", () => {
  const ask = "Say yes to using your contacts first.";
  it("server use of contacts needs a recorded yes; withdrawing it deletes the friend matches and stops use", async () => {
    const a = await signIn(env);
    const friend = await signIn(env);
    // No answer yet: refused.
    await expect(env.deps.db.service(a.userId, (tx) => requireConsent(tx, a.userId, "contacts", ask))).rejects.toMatchObject({ status: 403, code: "consent_needed" });

    await a.client.call("recordConsent", { body: { type: "contacts", granted: true, wordingVersion: "test-1", surface: "test" } });
    await env.deps.db.service(a.userId, (tx) => requireConsent(tx, a.userId, "contacts", ask));
    await env.admin.sql`insert into public.contact_matches (user_id, matched_user_id) values (${a.userId}, ${friend.userId})`;

    await a.client.call("recordConsent", { body: { type: "contacts", granted: false, wordingVersion: "test-1", surface: "test" } });
    expect(await env.admin.sql`select 1 from public.contact_matches where user_id = ${a.userId}`).toHaveLength(0);
    await expect(env.deps.db.service(a.userId, (tx) => requireConsent(tx, a.userId, "contacts", ask))).rejects.toMatchObject({ status: 403, code: "consent_needed" });
  });
});

describe("guest gateway secret at start", () => {
  const REAL = { SUPABASE_JWT_SECRET: "x".repeat(40), API_HASH_KEY: "y".repeat(40), SMS_PROVIDER: "none", STAFF_GATEWAY_SECRET: "gateway-secret" };
  it("production refuses to start without it, or with a short one", () => {
    expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "production" })).toThrow("GUEST_GATEWAY_SECRET");
    expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "production", GUEST_GATEWAY_SECRET: "short" })).toThrow("GUEST_GATEWAY_SECRET (32+ characters)");
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "production", GUEST_GATEWAY_SECRET: "g".repeat(40) }).guestGatewaySecret).toHaveLength(40);
  });
  it("staging starts without it but says so loudly; with it, no warning", () => {
    expect(configWarnings(loadConfig({ ...REAL, TONIGHTLY_ENV: "staging" }))).toEqual([expect.stringContaining("GUEST_GATEWAY_SECRET")]);
    expect(configWarnings(loadConfig({ ...REAL, TONIGHTLY_ENV: "staging", GUEST_GATEWAY_SECRET: "g".repeat(40) }))).toEqual([]);
  });
});
