/**
 * Staging seeded sign-in (decision 44, Nilay 2 Dec: "any number they put it will seed the sign in").
 * STAGING_SEED_SIGNIN is off unless exactly "on", works only on staging, and stops the API from
 * starting in production.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkConfig, loadConfig, seedSignInActive, SEED_SIGNIN_IN_PRODUCTION } from "../../src/config";
import { caller, expectApiError, fakePhone, testEnv, type TestEnv } from "../helpers";

/** Real-looking (non-demo) secrets, so staging and production get past the demo-secret refusal. */
const REAL = {
  SUPABASE_JWT_SECRET: "x".repeat(40),
  API_HASH_KEY: "y".repeat(40),
  SMS_PROVIDER: "none",
  STAFF_GATEWAY_SECRET: "gateway-secret",
  GUEST_GATEWAY_SECRET: "g".repeat(40),
};

describe("STAGING_SEED_SIGNIN switch (config)", () => {
  it("is off by default", () => {
    const local = loadConfig({});
    expect(local.stagingSeedSignIn).toBe(false);
    const staging = loadConfig({ ...REAL, TONIGHTLY_ENV: "staging" });
    expect(staging.stagingSeedSignIn).toBe(false);
    expect(seedSignInActive(staging)).toBe(false);
  });

  it("is off for any value but exactly 'on'", () => {
    for (const v of ["", "ON", "On", "true", "1", "yes", " on", "on "]) {
      const c = loadConfig({ ...REAL, TONIGHTLY_ENV: "staging", STAGING_SEED_SIGNIN: v });
      expect(seedSignInActive(c), v).toBe(false);
    }
  });

  it("is on in staging when set to 'on'", () => {
    const c = loadConfig({ ...REAL, TONIGHTLY_ENV: "staging", STAGING_SEED_SIGNIN: "on" });
    expect(c.stagingSeedSignIn).toBe(true);
    expect(seedSignInActive(c)).toBe(true);
  });

  it("does nothing outside staging (local and test keep the code step)", () => {
    expect(seedSignInActive(loadConfig({ STAGING_SEED_SIGNIN: "on" }))).toBe(false);
    expect(seedSignInActive(loadConfig({ TONIGHTLY_ENV: "test", STAGING_SEED_SIGNIN: "on" }))).toBe(false);
  });

  it("production with the switch set refuses to start, with a clear message", () => {
    expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "production", STAGING_SEED_SIGNIN: "on" })).toThrow(SEED_SIGNIN_IN_PRODUCTION);
    // Any value counts as set in production, so a typo cannot slip through.
    for (const v of ["ON", "true", "1", "off"]) {
      expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "production", STAGING_SEED_SIGNIN: v }), v).toThrow(/STAGING_SEED_SIGNIN/);
    }
    // A config built in code is refused too.
    const prod = loadConfig({ ...REAL, TONIGHTLY_ENV: "production" });
    expect(() => checkConfig({ ...prod, stagingSeedSignIn: true })).toThrow(SEED_SIGNIN_IN_PRODUCTION);
  });

  it("production without the switch starts, and the demo-secret refusal is unchanged", () => {
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "production" }).stagingSeedSignIn).toBe(false);
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "production", STAGING_SEED_SIGNIN: "" }).stagingSeedSignIn).toBe(false);
    expect(() => loadConfig({ TONIGHTLY_ENV: "production", SMS_PROVIDER: "none", STAFF_GATEWAY_SECRET: "g" })).toThrow(
      "refusing to start: set SUPABASE_JWT_SECRET, API_HASH_KEY",
    );
    expect(() => loadConfig({ TONIGHTLY_ENV: "staging" })).toThrow("refusing to start: set SUPABASE_JWT_SECRET, API_HASH_KEY");
  });
});

describe("staging seeded sign-in (API)", () => {
  let staging: TestEnv;
  let off: TestEnv;
  let onButTest: TestEnv;

  beforeAll(async () => {
    staging = await testEnv({ env: "staging", stagingSeedSignIn: true });
    off = await testEnv();
    onButTest = await testEnv({ stagingSeedSignIn: true });
  });
  afterAll(async () => {
    await staging.close();
    await off.close();
    await onButTest.close();
  });

  async function seedRows(t: TestEnv, userId: string): Promise<number> {
    const [r] = await t.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log
       where action = 'auth.staging_seed_account' and target_id = ${userId} and detail->>'stagingTestAccount' = 'true'`;
    return r!.n;
  }

  it("signs in any number on staging with no code, seeding the account on first use", async () => {
    const phone = fakePhone();
    const sent = staging.sms.sent.length;
    const c = caller(staging);
    const start = await c.client.call("otpStart", { body: { phone } });
    expect(start.sent).toBe(true);
    expect(staging.sms.sent.length).toBe(sent); // no SMS
    const [codes] = await staging.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.auth_codes where phone_hash = private.phone_hash(${phone})`;
    expect(codes!.n).toBe(0); // no code made

    const s = await c.client.call("otpVerify", { body: { phone, code: "000000" } });
    expect(s.isNewAccount).toBe(true);
    expect(s.user).toMatchObject({ kind: "member", hasPhone: true });
    expect(await seedRows(staging, s.user.id)).toBe(1); // marked as a staging test account

    // Same number again: same account, any digits, no second mark.
    const s2 = await caller(staging).client.call("otpVerify", { body: { phone, code: "123456" } });
    expect(s2.user.id).toBe(s.user.id);
    expect(s2.isNewAccount).toBe(false);
    expect(await seedRows(staging, s.user.id)).toBe(1);
  });

  it("signs in a number outside the SMS countries on staging (no SMS is sent)", async () => {
    const phone = "+447700900" + String(Math.floor(Math.random() * 1000)).padStart(3, "0");
    const c = caller(staging);
    await c.client.call("otpStart", { body: { phone } });
    const s = await c.client.call("otpVerify", { body: { phone, code: "999999" } });
    expect(s.isNewAccount).toBe(true);
    expect(await seedRows(staging, s.user.id)).toBe(1);
  });

  it("is off by default: a made-up code does not sign in", async () => {
    const phone = fakePhone();
    const c = caller(off);
    await c.client.call("otpStart", { body: { phone } });
    expect(off.sms.lastCode(phone)).toMatch(/^\d{6}$/);
    const wrong = off.sms.lastCode(phone) === "000000" ? "111111" : "000000";
    await expectApiError(c.client.call("otpVerify", { body: { phone, code: wrong } }), 400, "code_wrong");
    await expectApiError(caller(off).client.call("otpVerify", { body: { phone: fakePhone(), code: "000000" } }), 400, "code_expired");
  });

  it("does nothing outside staging even when set to 'on'", async () => {
    const phone = fakePhone();
    await expectApiError(caller(onButTest).client.call("otpVerify", { body: { phone, code: "000000" } }), 400, "code_expired");
  });
});
