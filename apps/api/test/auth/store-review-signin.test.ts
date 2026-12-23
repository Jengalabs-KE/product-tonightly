/**
 * Store review sign-in: one fixed number in the reserved +254 000 range and one fixed code, set only
 * in the server's settings (STORE_REVIEW_PHONE, STORE_REVIEW_CODE). No SMS is sent. Off unless both
 * are set; unsafe values stop the API from starting.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig, STORE_REVIEW_BAD, storeReviewFrom } from "../../src/config";
import { hmac } from "../../src/lib/crypto";
import { caller, expectApiError, fakePhone, testEnv, type TestEnv } from "../helpers";

const REAL = {
  SUPABASE_JWT_SECRET: "x".repeat(40),
  API_HASH_KEY: "y".repeat(40),
  SMS_PROVIDER: "none",
  STAFF_GATEWAY_SECRET: "gateway-secret",
  GUEST_GATEWAY_SECRET: "g".repeat(40),
};

/** A YYYY-MM-DD day, `days` from today (UTC). */
const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

describe("STORE_REVIEW_PHONE and STORE_REVIEW_CODE (config)", () => {
  it("is off by default", () => {
    expect(loadConfig({}).storeReview).toBeNull();
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "production" }).storeReview).toBeNull();
  });

  it("is on in production when both are set safely", () => {
    const c = loadConfig({ ...REAL, TONIGHTLY_ENV: "production", STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "482915", STORE_REVIEW_UNTIL: day(30) });
    expect(c.storeReview).toEqual({ phone: "+254000555123", code: "482915", until: new Date(`${day(30)}T23:59:59.999Z`) });
  });

  it("accepts today and the 90th day, and refuses an impossible day, a past day and one over 90 days ahead", () => {
    const base = { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "482915" };
    expect(storeReviewFrom({ ...base, STORE_REVIEW_UNTIL: day(0) })).not.toBeNull();
    expect(storeReviewFrom({ ...base, STORE_REVIEW_UNTIL: day(90) })).not.toBeNull();
    // Past, too far ahead, and days that roll over (30 Feb, month 13, day 0).
    for (const u of [day(-1), day(-400), day(91), "2099-12-31", "2026-02-30", "2027-13-01", "2027-01-00"]) {
      expect(() => storeReviewFrom({ ...base, STORE_REVIEW_UNTIL: u }), u).toThrow(STORE_REVIEW_BAD);
    }
    expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "production", ...base, STORE_REVIEW_UNTIL: "2099-12-31" })).toThrow(STORE_REVIEW_BAD);
  });

  it("refuses to start with one half, a real-range number, or a weak code", () => {
    const U = { STORE_REVIEW_UNTIL: day(30) };
    const bad: Record<string, string>[] = [
      { STORE_REVIEW_PHONE: "+254000555123", ...U },
      { STORE_REVIEW_CODE: "482915", ...U },
      { STORE_REVIEW_UNTIL: day(30) },
      { STORE_REVIEW_PHONE: "+254712345678", STORE_REVIEW_CODE: "482915", ...U },
      { STORE_REVIEW_PHONE: "0700555123", STORE_REVIEW_CODE: "482915", ...U },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "48291", ...U },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "000000", ...U },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "123456", ...U },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "654321", ...U },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "482915", STORE_REVIEW_UNTIL: "31 Jan" },
    ];
    for (const e of bad) expect(() => storeReviewFrom(e), JSON.stringify(e)).toThrow(STORE_REVIEW_BAD);
    // Phone and code alone, with no end date, are refused too.
    expect(() => storeReviewFrom({ STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "482915" })).toThrow(STORE_REVIEW_BAD);
    expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "production", STORE_REVIEW_CODE: "482915" })).toThrow(STORE_REVIEW_BAD);
  });
});

describe("store review sign-in (API)", () => {
  let on: TestEnv;
  let off: TestEnv;
  let prod: TestEnv;
  let expired: TestEnv;
  const phone = fakePhone();
  const code = "482915";
  const until = new Date(Date.now() + 86_400_000);

  beforeAll(async () => {
    on = await testEnv({ storeReview: { phone, code, until } });
    off = await testEnv();
    prod = await testEnv({ env: "production", storeReview: { phone, code, until } });
    expired = await testEnv({ storeReview: { phone, code, until: new Date(Date.now() - 1000) } });
  });
  afterAll(async () => {
    await on.close();
    await off.close();
    await prod.close();
    await expired.close();
  });

  async function marks(t: TestEnv, userId: string): Promise<number> {
    const [r] = await t.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log
       where action = 'auth.store_review_account' and target_id = ${userId} and detail->>'storeReviewAccount' = 'true'`;
    return r!.n;
  }

  it("signs the reviewer in with the fixed code and sends no SMS", async () => {
    const sent = on.sms.sent.length;
    const c = caller(on);
    expect((await c.client.call("otpStart", { body: { phone } })).sent).toBe(true);
    expect(on.sms.sent.length).toBe(sent);
    const [codes] = await on.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.auth_codes where phone_hash = private.phone_hash(${phone})`;
    expect(codes!.n).toBe(0);

    const s = await c.client.call("otpVerify", { body: { phone, code } });
    expect(s.user).toMatchObject({ kind: "member", hasPhone: true });
    expect(s.isNewAccount).toBe(true);
    expect(await marks(on, s.user.id)).toBe(1);

    const again = await caller(on).client.call("otpVerify", { body: { phone, code } });
    expect(again.user.id).toBe(s.user.id);
    expect(await marks(on, s.user.id)).toBe(1);
  });

  it("refuses any other code for the reviewer number", async () => {
    await expectApiError(caller(on).client.call("otpVerify", { body: { phone, code: "482916" } }), 400, "code_wrong");
    await expectApiError(caller(on).client.call("otpVerify", { body: { phone, code: "000000" } }), 400, "code_wrong");
  });

  it("leaves every other number on the normal code path", async () => {
    const other = fakePhone();
    await caller(on).client.call("otpStart", { body: { phone: other } });
    expect(on.sms.lastCode(other)).toMatch(/^\d{6}$/);
    await expectApiError(caller(on).client.call("otpVerify", { body: { phone: other, code } }), 400, on.sms.lastCode(other) === code ? "never" : "code_wrong");
  });

  it("does nothing when not configured: the fixed code does not sign in", async () => {
    await expectApiError(caller(off).client.call("otpVerify", { body: { phone, code } }), 400, "code_wrong");
  });

  it("stops after its end date", async () => {
    await expectApiError(caller(expired).client.call("otpVerify", { body: { phone, code } }), 400, "code_wrong");
  });

  it("in production, the reviewer number can't be told apart from the rest of the reserved range", async () => {
    const other = fakePhone();
    const a = await caller(prod).client.call("otpStart", { body: { phone } });
    const b = await caller(prod).client.call("otpStart", { body: { phone: other } });
    expect(b).toEqual(a);
    expect(prod.sms.sent.filter((m) => m.to === other)).toHaveLength(0);
    const wrongA = await expectApiError(caller(prod).client.call("otpVerify", { body: { phone, code: "482916" } }), 400, "code_wrong");
    const wrongB = await expectApiError(caller(prod).client.call("otpVerify", { body: { phone: other, code } }), 400, "code_wrong");
    expect(wrongB.message).toBe(wrongA.message);
    const s = await caller(prod).client.call("otpVerify", { body: { phone, code } });
    expect(s.user.hasPhone).toBe(true);
  });

  it("caps wrong tries on the reviewer number per caller", async () => {
    const ip = "203.0.113.77";
    let tries = 0;
    for (; tries < 20; tries++) {
      const e = await caller(prod, { ip }).client.call("otpVerify", { body: { phone, code: "482916" } }).then(() => null, (x: { status?: number }) => x);
      if (e?.status === 429) break;
    }
    // At most 10 wrong codes an hour from one caller (fewer if the number's own limits fill first).
    expect(tries).toBeLessThanOrEqual(10);
  });

  // pf37b check, finding 1: tries the hour limit refuses must not use up the reviewer's day.
  it("counts the hour limit first: a refused try does not use up the day", async () => {
    const [h] = await prod.admin.sql<{ h: string }[]>`select private.phone_hash(${phone}) as h`;
    const bucket = (name: string) => hmac(prod.config.hashKey, `${name}:phone:${h!.h}`).slice(0, 40);
    const day = bucket("otp_verify.reserved.phone.day");
    await prod.admin.sql`delete from public.rate_limits where bucket in (${bucket("otp_verify.reserved.phone.hour")}, ${day})`;
    const tryCode = (i: number, c: string) => caller(prod, { ip: `198.51.100.${i}` }).client.call("otpVerify", { body: { phone, code: c } });
    for (let i = 0; i < 45; i++) await tryCode(i, "482916").catch(() => undefined);
    const [counted] = await prod.admin.sql<{ n: number }[]>`select coalesce(max(hits), 0)::int as n from public.rate_limits where bucket = ${day}`;
    expect(counted!.n).toBe(15);
    // The next hour: the reviewer's right code works.
    await prod.admin.sql`delete from public.rate_limits where bucket = ${bucket("otp_verify.reserved.phone.hour")}`;
    expect((await tryCode(200, code)).user.hasPhone).toBe(true);
  });
});
