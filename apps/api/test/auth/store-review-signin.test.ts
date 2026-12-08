/**
 * Store review sign-in: one fixed number in the reserved +254 000 range and one fixed code, set only
 * in the server's settings (STORE_REVIEW_PHONE, STORE_REVIEW_CODE). No SMS is sent. Off unless both
 * are set; unsafe values stop the API from starting.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig, STORE_REVIEW_BAD, storeReviewFrom } from "../../src/config";
import { caller, expectApiError, fakePhone, testEnv, type TestEnv } from "../helpers";

const REAL = {
  SUPABASE_JWT_SECRET: "x".repeat(40),
  API_HASH_KEY: "y".repeat(40),
  SMS_PROVIDER: "none",
  STAFF_GATEWAY_SECRET: "gateway-secret",
};

describe("STORE_REVIEW_PHONE and STORE_REVIEW_CODE (config)", () => {
  it("is off by default", () => {
    expect(loadConfig({}).storeReview).toBeNull();
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "production" }).storeReview).toBeNull();
  });

  it("is on in production when both are set safely", () => {
    const c = loadConfig({ ...REAL, TONIGHTLY_ENV: "production", STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "482915" });
    expect(c.storeReview).toEqual({ phone: "+254000555123", code: "482915" });
  });

  it("refuses to start with one half, a real-range number, or a weak code", () => {
    const bad: Record<string, string>[] = [
      { STORE_REVIEW_PHONE: "+254000555123" },
      { STORE_REVIEW_CODE: "482915" },
      { STORE_REVIEW_PHONE: "+254712345678", STORE_REVIEW_CODE: "482915" },
      { STORE_REVIEW_PHONE: "0700555123", STORE_REVIEW_CODE: "482915" },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "48291" },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "000000" },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "123456" },
      { STORE_REVIEW_PHONE: "+254000555123", STORE_REVIEW_CODE: "654321" },
    ];
    for (const e of bad) expect(() => storeReviewFrom(e), JSON.stringify(e)).toThrow(STORE_REVIEW_BAD);
    expect(() => loadConfig({ ...REAL, TONIGHTLY_ENV: "production", STORE_REVIEW_CODE: "482915" })).toThrow(STORE_REVIEW_BAD);
  });
});

describe("store review sign-in (API)", () => {
  let on: TestEnv;
  let off: TestEnv;
  const phone = fakePhone();
  const code = "482915";

  beforeAll(async () => {
    on = await testEnv({ storeReview: { phone, code } });
    off = await testEnv();
  });
  afterAll(async () => {
    await on.close();
    await off.close();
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
    await expectApiError(caller(off).client.call("otpVerify", { body: { phone, code } }), 400, "code_expired");
  });
});
