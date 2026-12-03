/**
 * Store reviewer login: one fixed number and one fixed code, so an app store reviewer can sign in
 * with no SMS. Off unless both settings are set; works for that one number only; under the same
 * tries, expiry and limits as any code; never opens an account that holds a staff or venue role.
 */
import type { Session } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkConfig,
  loadConfig,
  parseReviewerLogin,
  reviewerCodeFor,
  REVIEWER_CODE_BAD,
  REVIEWER_LOGIN_HALF_SET,
  REVIEWER_PHONE_NOT_FIXTURE,
} from "../../src/config";
import { hmac } from "../../src/lib/crypto";
import { caller, expectApiError, fakePhone, seedPlaces, testEnv, type TestEnv } from "../helpers";

/** Real-looking (non-demo) secrets, so staging and production get past the demo-secret refusal. */
const REAL = {
  SUPABASE_JWT_SECRET: "x".repeat(40),
  API_HASH_KEY: "y".repeat(40),
  SMS_PROVIDER: "none",
  STAFF_GATEWAY_SECRET: "gateway-secret",
};
const CODE = "482913";

describe("reviewer login settings (config)", () => {
  it("is off by default, in every environment", () => {
    expect(loadConfig({}).reviewerLogin).toBeNull();
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "staging" }).reviewerLogin).toBeNull();
    expect(loadConfig({ ...REAL, TONIGHTLY_ENV: "production" }).reviewerLogin).toBeNull();
    // Blank values count as unset (the .env.example files list the names with nothing after them).
    expect(loadConfig({ REVIEWER_LOGIN_PHONE: "", REVIEWER_LOGIN_CODE: "" }).reviewerLogin).toBeNull();
    expect(loadConfig({ REVIEWER_LOGIN_PHONE: "  ", REVIEWER_LOGIN_CODE: " " }).reviewerLogin).toBeNull();
  });

  it("is on when both are set, in production too, with the number in E.164", () => {
    const c = loadConfig({ ...REAL, TONIGHTLY_ENV: "production", REVIEWER_LOGIN_PHONE: "+254 000 200 001", REVIEWER_LOGIN_CODE: CODE });
    expect(c.reviewerLogin).toEqual({ phone: "+254000200001", code: CODE });
    // A local spelling of the same number is read as the same number.
    expect(parseReviewerLogin({ REVIEWER_LOGIN_PHONE: "0000200001", REVIEWER_LOGIN_CODE: CODE })?.phone).toBe("+254000200001");
  });

  it("refuses to start with only one of the two set", () => {
    expect(() => loadConfig({ REVIEWER_LOGIN_PHONE: "+254000200001" })).toThrow(REVIEWER_LOGIN_HALF_SET);
    expect(() => loadConfig({ REVIEWER_LOGIN_CODE: CODE })).toThrow(REVIEWER_LOGIN_HALF_SET);
    expect(() => loadConfig({ REVIEWER_LOGIN_PHONE: "+254000200001", REVIEWER_LOGIN_CODE: "  " })).toThrow(REVIEWER_LOGIN_HALF_SET);
  });

  it("refuses a number outside the fixture range, so it can never be a real person's", () => {
    for (const p of ["+254712345678", "0712345678", "+447700900123", "+254001000001", "not a number", "+2540002"]) {
      expect(() => loadConfig({ REVIEWER_LOGIN_PHONE: p, REVIEWER_LOGIN_CODE: CODE }), p).toThrow(REVIEWER_PHONE_NOT_FIXTURE);
    }
  });

  it("refuses a code that is not 6 digits, or is a run or a repeat", () => {
    for (const code of ["12345", "1234567", "48291a", "abcdef", "000000", "111111", "123456", "234567", "654321", "987654"]) {
      expect(() => loadConfig({ REVIEWER_LOGIN_PHONE: "+254000200001", REVIEWER_LOGIN_CODE: code }), code).toThrow(REVIEWER_CODE_BAD);
    }
  });

  it("holds a config built in code to the same rules", () => {
    const base = loadConfig({});
    expect(() => checkConfig({ ...base, reviewerLogin: { phone: "+254712345678", code: CODE } })).toThrow(REVIEWER_PHONE_NOT_FIXTURE);
    expect(() => checkConfig({ ...base, reviewerLogin: { phone: "+254000200001", code: "111111" } })).toThrow(REVIEWER_CODE_BAD);
    expect(() => checkConfig({ ...base, reviewerLogin: { phone: "+254000200001", code: CODE } })).not.toThrow();
  });

  it("gives the code for exactly the reviewer number, and for nothing else", () => {
    const on = loadConfig({ REVIEWER_LOGIN_PHONE: "+254000200001", REVIEWER_LOGIN_CODE: CODE });
    expect(reviewerCodeFor(on, "+254000200001")).toBe(CODE);
    expect(reviewerCodeFor(on, "+254000200002")).toBeNull();
    expect(reviewerCodeFor(on, "+254000200011")).toBeNull();
    expect(reviewerCodeFor(on, "+254712345678")).toBeNull();
    expect(reviewerCodeFor(loadConfig({}), "+254000200001")).toBeNull();
  });
});

describe("reviewer login (API)", () => {
  let off: TestEnv;
  let on: TestEnv;
  let prod: TestEnv;
  const reviewerPhone = fakePhone();
  const prodReviewerPhone = fakePhone();

  beforeAll(async () => {
    off = await testEnv();
    on = await testEnv({ reviewerLogin: { phone: reviewerPhone, code: CODE } });
    prod = await testEnv({ env: "production", reviewerLogin: { phone: prodReviewerPhone, code: CODE } });
  });
  afterAll(async () => {
    await off.close();
    await on.close();
    await prod.close();
  });

  /** A number's 30-second wait cleared, as if 30 seconds had passed (hour and day limits keep counting). */
  async function skipResendWait(t: TestEnv, phone: string): Promise<void> {
    const [h] = await t.admin.sql<{ h: string }[]>`select private.phone_hash(${phone}) as h`;
    const bucket = hmac(t.config.hashKey, `otp.phone.30s:phone:${h!.h}`).slice(0, 40);
    await t.admin.sql`delete from public.rate_limits where bucket = ${bucket}`;
  }

  /** Codes that can still be used: not consumed and not dead (a new code kills the one before it). */
  async function openedCodes(t: TestEnv, phone: string): Promise<number> {
    const [r] = await t.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.auth_codes
       where phone_hash = private.phone_hash(${phone}) and consumed_at is null and dead_at is null`;
    return r!.n;
  }

  it("with the settings unset, the fixed code is refused", async () => {
    // The very number and code that the 'on' tests below use, against an API that has them unset.
    const sent = off.sms.sent.length;
    const c = caller(off);
    await c.client.call("otpStart", { body: { phone: reviewerPhone } });
    expect(off.sms.sent.length).toBe(sent + 1); // a normal SMS with a random code
    const real = off.sms.lastCode(reviewerPhone)!;
    if (real !== CODE) await expectApiError(c.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } }), 400, "code_wrong");
    // And with no code opened at all, the fixed code opens nothing.
    await expectApiError(caller(off).client.call("otpVerify", { body: { phone: fakePhone(), code: CODE } }), 400, "code_expired");
  });

  it("with the settings unset, production refuses the fixture range as before", async () => {
    const offProd = await testEnv({ env: "production" });
    try {
      await expectApiError(caller(offProd).client.call("otpStart", { body: { phone: prodReviewerPhone } }), 400, "bad_request");
    } finally {
      await offProd.close();
    }
  });

  it("signs the reviewer number in with the fixed code, sending no SMS", async () => {
    await on.admin.sql`delete from public.rate_limits`; // the 'off' tests above used this number's limits too
    const sent = on.sms.sent.length;
    const c = caller(on);
    const start = await c.client.call("otpStart", { body: { phone: reviewerPhone } });
    expect(start).toEqual({ sent: true, expiresInSeconds: 300, resendAfterSeconds: 30 });
    expect(on.sms.sent.length).toBe(sent); // no SMS
    expect(await openedCodes(on, reviewerPhone)).toBe(1); // a stored code, like any other
    const s = await c.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } });
    expect(s.user).toMatchObject({ kind: "member", hasPhone: true });
    expect(s.accessToken).toBeTruthy();

    // The same number signs in again to the same account, and the code is single use.
    await expectApiError(caller(on).client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } }), 400, "code_expired");
    await on.admin.sql`delete from public.rate_limits`;
    const c2 = caller(on);
    await c2.client.call("otpStart", { body: { phone: reviewerPhone } });
    const s2 = await c2.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } });
    expect(s2.user.id).toBe(s.user.id);
    expect(s2.isNewAccount).toBe(false);
  });

  it("reads a local spelling of the reviewer number as the same number", async () => {
    await on.admin.sql`delete from public.rate_limits`;
    const local = "0" + reviewerPhone.slice(4);
    const c = caller(on);
    await c.client.call("otpStart", { body: { phone: local } });
    const s = await c.client.call("otpVerify", { body: { phone: local, code: CODE } });
    expect(s.user.hasPhone).toBe(true);
  });

  it("works only for the fixed number: any other number gets a real SMS and the fixed code fails", async () => {
    const other = fakePhone();
    const sent = on.sms.sent.length;
    const c = caller(on);
    await c.client.call("otpStart", { body: { phone: other } });
    expect(on.sms.sent.length).toBe(sent + 1);
    const real = on.sms.lastCode(other)!;
    if (real !== CODE) await expectApiError(c.client.call("otpVerify", { body: { phone: other, code: CODE } }), 400, "code_wrong");

    // A number that never asked for a code gets nothing from the fixed one.
    await expectApiError(caller(on).client.call("otpVerify", { body: { phone: fakePhone(), code: CODE } }), 400, "code_expired");

    // A code that the reviewer number holds is not usable by another number, and the other way round.
    await on.admin.sql`delete from public.rate_limits`;
    const rc = caller(on);
    await rc.client.call("otpStart", { body: { phone: reviewerPhone } });
    await expectApiError(rc.client.call("otpVerify", { body: { phone: other, code: CODE } }), 400);
    const real2 = on.sms.lastCode(other)!;
    await expectApiError(rc.client.call("otpVerify", { body: { phone: reviewerPhone, code: real2 === CODE ? "000001" : real2 } }), 400, "code_wrong");
    // The reviewer number's real code is still good after those wrong tries.
    const ok = await rc.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } });
    expect(ok.user.hasPhone).toBe(true);
  });

  it("a number next to the reviewer's is an ordinary number", async () => {
    const [prefix, tail] = [reviewerPhone.slice(0, -1), Number(reviewerPhone.slice(-1))];
    const next = `${prefix}${(tail + 1) % 10}`;
    const sent = on.sms.sent.length;
    await caller(on).client.call("otpStart", { body: { phone: next } });
    expect(on.sms.sent.length).toBe(sent + 1);
  });

  it("limits wrong tries like any code: 5 tries, then the code is dead, even for the right one", async () => {
    await on.admin.sql`delete from public.rate_limits`;
    const c = caller(on);
    await c.client.call("otpStart", { body: { phone: reviewerPhone } });
    for (let i = 4; i >= 1; i--) {
      const e = await expectApiError(c.client.call("otpVerify", { body: { phone: reviewerPhone, code: "000001" } }), 400, "code_wrong");
      expect(e.message).toContain(`${i} ${i === 1 ? "try" : "tries"} left`);
    }
    await expectApiError(c.client.call("otpVerify", { body: { phone: reviewerPhone, code: "000001" } }), 400, "code_used_up");
    await expectApiError(c.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } }), 400, "code_expired");
  });

  it("expires after 5 minutes, like any code", async () => {
    await on.admin.sql`delete from public.rate_limits`;
    const c = caller(on);
    await c.client.call("otpStart", { body: { phone: reviewerPhone } });
    await on.admin.sql`update public.auth_codes set created_at = now() - interval '6 minutes', expires_at = now() - interval '1 minute'
                        where phone_hash = private.phone_hash(${reviewerPhone}) and consumed_at is null and dead_at is null`;
    await expectApiError(c.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } }), 400, "code_expired");
  });

  it("limits how often a code is opened: one every 30 seconds, 5 an hour, 30 an hour per IP", async () => {
    const phone = reviewerPhone;
    await on.admin.sql`delete from public.rate_limits`;
    const c = caller(on);
    await c.client.call("otpStart", { body: { phone } });
    const e = await expectApiError(c.client.call("otpStart", { body: { phone } }), 429, "rate_limited");
    expect(e.retryAfterSeconds).toBeGreaterThan(0);
    // With the 30-second wait cleared each time, the hourly cap of 5 still stops the number
    // (a refused try counts too, so it is stopped at or before the sixth).
    let opened = 1;
    let stopped = false;
    for (let i = 0; i < 6 && !stopped; i++) {
      await skipResendWait(on, phone);
      try {
        await c.client.call("otpStart", { body: { phone } });
        opened++;
      } catch (e) {
        expect((e as { status: number }).status).toBe(429);
        stopped = true;
      }
    }
    expect(stopped).toBe(true);
    expect(opened).toBeLessThanOrEqual(5);

    // A single address is capped across numbers as well: the reviewer number gets no extra room.
    await on.admin.sql`delete from public.rate_limits`;
    const ip = "198.51.100.77";
    for (let i = 0; i < 30; i++) {
      await caller(on, { ip }).client.call("otpStart", { body: { phone: i % 2 ? reviewerPhone : fakePhone() } }).catch(() => undefined);
      await skipResendWait(on, reviewerPhone);
    }
    // A fresh number is refused too, so it is the address that is capped.
    await expectApiError(caller(on, { ip }).client.call("otpStart", { body: { phone: fakePhone() } }), 429, "rate_limited");
  });

  it("bounds guessing: 15 tries an hour per number, then even the right code gets a wait", async () => {
    await on.admin.sql`delete from public.rate_limits`;
    const c = caller(on);
    await c.client.call("otpStart", { body: { phone: reviewerPhone } });
    // 5 wrong tries kill the code; 10 more calls reach the hourly cap of 15.
    for (let i = 0; i < 5; i++) await c.client.call("otpVerify", { body: { phone: reviewerPhone, code: "000001" } }).catch(() => undefined);
    for (let i = 0; i < 10; i++) await caller(on).client.call("otpVerify", { body: { phone: reviewerPhone, code: "000001" } }).catch(() => undefined);
    const e = await expectApiError(caller(on).client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } }), 429, "rate_limited");
    expect(e.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("works in production for the reviewer number only; other fixture numbers stay refused", async () => {
    const sent = prod.sms.sent.length;
    const c = caller(prod);
    await c.client.call("otpStart", { body: { phone: prodReviewerPhone } });
    expect(prod.sms.sent.length).toBe(sent);
    const s = await c.client.call("otpVerify", { body: { phone: prodReviewerPhone, code: CODE } });
    expect(s.user.hasPhone).toBe(true);
    // Another number in the fixture range is still never a real person in production.
    await expectApiError(caller(prod).client.call("otpStart", { body: { phone: fakePhone() } }), 400, "bad_request");
    await expectApiError(caller(prod).client.call("otpVerify", { body: { phone: fakePhone(), code: CODE } }), 400, "bad_request");
  });

  describe("the reviewer account holds no staff or venue role", () => {
    async function reviewerIn(): Promise<{ userId: string; me: Session["user"] }> {
      await on.admin.sql`delete from public.rate_limits`;
      const c = caller(on);
      await c.client.call("otpStart", { body: { phone: reviewerPhone } });
      const s = await c.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } });
      return { userId: s.user.id, me: s.user };
    }

    async function holdsNothing(userId: string): Promise<void> {
      const [r] = await on.admin.sql<{ staff: number; venue: number; claims: number; claimed: number }[]>`
        select (select count(*) from public.staff_roles where user_id = ${userId})::int as staff,
               (select count(*) from public.venue_staff where user_id = ${userId})::int as venue,
               (select count(*) from public.venue_claims where user_id = ${userId})::int as claims,
               (select count(*) from public.places where claimed_by = ${userId})::int as claimed`;
      expect(r).toEqual({ staff: 0, venue: 0, claims: 0, claimed: 0 });
    }

    it("signing in with the fixed code gives a plain member: no staff role, no venue role", async () => {
      const { userId, me } = await reviewerIn();
      expect(me).toMatchObject({ kind: "member", staffRoles: [] });
      await holdsNothing(userId);
      // Nor can that session reach a staff route.
      const c = caller(on);
      await on.admin.sql`delete from public.rate_limits`;
      await c.client.call("otpStart", { body: { phone: reviewerPhone } });
      const s = await c.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } });
      c.token = s.accessToken;
      await expectApiError(c.client.call("staffListRoles"), 403);
    });

    it("refuses the fixed code for the account if it is ever given a staff role", async () => {
      const { userId } = await reviewerIn();
      await on.admin.sql`insert into public.staff_roles (user_id, role) values (${userId}, 'curator')`;
      try {
        await on.admin.sql`delete from public.rate_limits`;
        const c = caller(on);
        await c.client.call("otpStart", { body: { phone: reviewerPhone } });
        await expectApiError(c.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } }), 403, "forbidden");
      } finally {
        await on.admin.sql`delete from public.staff_roles where user_id = ${userId}`;
      }
      // With the role gone, it signs in again.
      const again = await reviewerIn();
      expect(again.userId).toBe(userId);
    });

    it("refuses it if the account is ever given a venue role, a venue claim, or a claimed place", async () => {
      const { userId } = await reviewerIn();
      const [placeId, otherPlaceId] = await seedPlaces(on, 2);
      const grants: { name: string; add: () => Promise<unknown>; remove: () => Promise<unknown> }[] = [
        {
          name: "venue staff",
          add: () => on.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${placeId!}, ${userId}, 'host')`,
          remove: () => on.admin.sql`delete from public.venue_staff where user_id = ${userId}`,
        },
        {
          name: "venue claim",
          add: () => on.admin.sql`insert into public.venue_claims (place_id, user_id, method, status, terms_version) values (${placeId!}, ${userId}, 'code', 'verified', 'v1')`,
          remove: () => on.admin.sql`delete from public.venue_claims where user_id = ${userId}`,
        },
        {
          name: "claimed place",
          add: () => on.admin.sql`update public.places set claimed_by = ${userId} where id = ${otherPlaceId!}`,
          remove: () => on.admin.sql`update public.places set claimed_by = null where id = ${otherPlaceId!}`,
        },
      ];
      for (const g of grants) {
        await g.add();
        try {
          await on.admin.sql`delete from public.rate_limits`;
          const c = caller(on);
          await c.client.call("otpStart", { body: { phone: reviewerPhone } });
          await expectApiError(c.client.call("otpVerify", { body: { phone: reviewerPhone, code: CODE } }), 403, "forbidden");
        } catch (e) {
          throw new Error(`${g.name}: ${(e as Error).message}`);
        } finally {
          await g.remove();
        }
      }
      await holdsNothing(userId);
    });

    it("does not hold back a staff member who signs in with an ordinary SMS code", async () => {
      // The guard is for the reviewer number only: a real staff member keeps signing in as before.
      const phone = fakePhone();
      const c = caller(on);
      await c.client.call("otpStart", { body: { phone } });
      const s = await c.client.call("otpVerify", { body: { phone, code: on.sms.lastCode(phone)! } });
      await on.admin.sql`insert into public.staff_roles (user_id, role) values (${s.user.id}, 'curator')`;
      try {
        await skipResendWait(on, phone);
        const c2 = caller(on);
        await c2.client.call("otpStart", { body: { phone } });
        const s2 = await c2.client.call("otpVerify", { body: { phone, code: on.sms.lastCode(phone)! } });
        expect(s2.user.staffRoles).toEqual(["curator"]);
      } finally {
        await on.admin.sql`delete from public.staff_roles where user_id = ${s.user.id}`;
      }
    });
  });
});
