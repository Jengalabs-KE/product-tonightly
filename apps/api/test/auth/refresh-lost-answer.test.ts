import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { caller, expectApiError, fakePhone, testEnv, type TestEnv } from "../helpers";

/** pxrefresh: the API renewed a session, but its answer never reached the phone. */
let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(() => env.close());

let n = 0;
/** This test's phone: a new device ID for each sign-in, because sign-in codes are limited per device. */
let PHONE = { "x-device-id": "made-up-phone-0" };
const OTHER = { "x-device-id": "made-up-other-phone" };

async function phone(guest?: string) {
  PHONE = { "x-device-id": `made-up-phone-${++n}` };
  const c = caller(env, { headers: PHONE });
  const number = fakePhone();
  await c.client.call("otpStart", { body: { phone: number } });
  const s = await c.client.call("otpVerify", { body: { phone: number, code: env.sms.lastCode(number)!, ...(guest ? { guest: { firstName: guest } } : {}) } });
  c.token = s.accessToken;
  return { c, s };
}
const renew = (refreshToken: string, headers: Record<string, string> = PHONE) => caller(env, { headers }).client.call("refresh", { body: { refreshToken } });
/** Moves the last renewal back, as if this much time had passed. */
const later = (id: string, ago: string) => env.admin.sql`update public.api_sessions set rotated_at = rotated_at - ${ago}::interval where id = ${id}`;
const row = async (id: string) =>
  (await env.admin.sql<{ revokedReason: string | null; refreshHash: string; rotation: number; seen: boolean; expiresAt: Date }[]>`
    select revoked_reason, refresh_hash, rotation, rotation_seen_at is not null as seen, expires_at from public.api_sessions where id = ${id}`)[0]!;
const me = (token: string) => caller(env, { token, headers: PHONE }).client.call("getMe");

describe("a lost refresh answer", () => {
  it("inside 10 seconds: the same new token again, and the session goes on", async () => {
    const { s } = await phone();
    const lost = await renew(s.refreshToken);
    const again = await renew(s.refreshToken);
    expect(again.refreshToken).toBe(lost.refreshToken);
    expect(again.refreshToken).not.toBe(s.refreshToken);
    expect(again.sessionId).toBe(s.sessionId);
    expect((await row(s.sessionId)).rotation).toBe(1);
    await me(again.accessToken);
    const next = await renew(again.refreshToken);
    expect(next.refreshToken).not.toBe(again.refreshToken);
    await me(next.accessToken);
  });

  it("two retries at the same moment get one and the same token", async () => {
    const { s } = await phone();
    const got = await Promise.all([renew(s.refreshToken), renew(s.refreshToken), renew(s.refreshToken)]);
    expect(new Set(got.map((g) => g.refreshToken)).size).toBe(1);
    expect((await row(s.sessionId)).rotation).toBe(1);
  });

  it.each(["11 seconds", "20 days"])("%s later: still the same new token, because nobody used it", async (ago) => {
    const { s } = await phone();
    const lost = await renew(s.refreshToken);
    const { expiresAt } = await row(s.sessionId);
    await later(s.sessionId, ago);
    const again = await renew(s.refreshToken);
    expect(again.refreshToken).toBe(lost.refreshToken);
    // A second try does not make the session longer.
    expect((await row(s.sessionId)).expiresAt).toEqual(expiresAt);
    await me(again.accessToken);
    await renew(again.refreshToken);
  });

  it("the second answer may get lost too", async () => {
    const { s } = await phone();
    await renew(s.refreshToken);
    await later(s.sessionId, "1 hour");
    const second = await renew(s.refreshToken);
    await later(s.sessionId, "1 hour");
    expect((await renew(s.refreshToken)).refreshToken).toBe(second.refreshToken);
  });

  it("a web guest gets it back as well", async () => {
    const { s } = await phone("Asha");
    const lost = await renew(s.refreshToken);
    await later(s.sessionId, "1 hour");
    expect((await renew(s.refreshToken)).refreshToken).toBe(lost.refreshToken);
  });

  it("the old access token, still in use, does not count as the answer arriving", async () => {
    const { s } = await phone();
    const lost = await renew(s.refreshToken);
    await me(s.accessToken);
    expect((await row(s.sessionId)).seen).toBe(false);
    await later(s.sessionId, "1 minute");
    expect((await renew(s.refreshToken)).refreshToken).toBe(lost.refreshToken);
  });

  it("keeps no token in the database, only its hash and a salt", async () => {
    const { s } = await phone();
    const next = await renew(s.refreshToken);
    const [r] = await env.admin.sql`select to_jsonb(a)::text as all from public.api_sessions a where id = ${s.sessionId}`;
    for (const t of [s.refreshToken, next.refreshToken]) expect(r!.all).not.toContain(t.slice(3));
    expect((await row(s.sessionId)).refreshHash).toBe(createHash("sha256").update(next.refreshToken).digest("hex"));
  });
});

describe("an old token that is not a lost answer", () => {
  it("after the new one was used: the whole session ends", async () => {
    const { s } = await phone();
    const next = await renew(s.refreshToken);
    await me(next.accessToken);
    expect((await row(s.sessionId)).seen).toBe(true);
    await later(s.sessionId, "11 seconds");
    await expectApiError(renew(s.refreshToken), 401, "session_ended");
    expect((await row(s.sessionId)).revokedReason).toBe("reuse");
    await expectApiError(renew(next.refreshToken), 401, "session_ended");
    await expectApiError(me(next.accessToken), 401, "session_ended");
  });

  it("from another device inside 10 seconds: no token, and the owner stays signed in", async () => {
    const { s } = await phone();
    const next = await renew(s.refreshToken);
    await expectApiError(renew(s.refreshToken, OTHER), 409, "conflict");
    await expectApiError(renew(s.refreshToken, {}), 409, "conflict");
    await me(next.accessToken);
  });

  it.each([["another device", OTHER], ["no device", {}]])("from %s after 10 seconds: the session ends, even when the answer was lost", async (_n, headers) => {
    const { s } = await phone();
    await renew(s.refreshToken);
    await later(s.sessionId, "11 seconds");
    await expectApiError(renew(s.refreshToken, headers as Record<string, string>), 401, "session_ended");
    expect((await row(s.sessionId)).revokedReason).toBe("reuse");
  });

  it("someone else swapped it first: the owner's next try ends the session for both", async () => {
    const { s } = await phone();
    const thief = await renew(s.refreshToken, OTHER);
    await later(s.sessionId, "11 seconds");
    await expectApiError(renew(s.refreshToken), 401, "session_ended");
    await expectApiError(renew(thief.refreshToken, OTHER), 401, "session_ended");
  });

  it("a copier who also fakes the device ID is caught as soon as both have used the session", async () => {
    const { s } = await phone();
    const owner = await renew(s.refreshToken);
    await later(s.sessionId, "11 seconds");
    // The gap this change opens: until the owner's next call, the copy gets the owner's new token.
    const thief = await renew(s.refreshToken);
    expect(thief.refreshToken).toBe(owner.refreshToken);
    const next = await renew(owner.refreshToken);
    await me(next.accessToken);
    await later(s.sessionId, "11 seconds");
    await expectApiError(renew(thief.refreshToken), 401, "session_ended");
    await expectApiError(me(next.accessToken), 401, "session_ended");
  });

  it("inside 10 seconds, but the new one was already used: refused, and the session goes on", async () => {
    const { s } = await phone();
    const next = await renew(s.refreshToken);
    await me(next.accessToken);
    await expectApiError(renew(s.refreshToken), 409, "conflict");
    await me(next.accessToken);
    await renew(next.refreshToken);
  });

  it("two renewals back: refused", async () => {
    const { s } = await phone();
    const one = await renew(s.refreshToken);
    await renew(one.refreshToken);
    await expectApiError(renew(s.refreshToken), 401, "session_ended");
  });

  it.each(["signed out", "ran out", "suspended"])("a session that %s is not brought back by a second try", async (how) => {
    const { s } = await phone();
    await renew(s.refreshToken);
    if (how === "signed out") await env.admin.sql`update public.api_sessions set revoked_at = now(), revoked_reason = 'user' where id = ${s.sessionId}`;
    if (how === "ran out") await env.admin.sql`update public.api_sessions set expires_at = now() - interval '1 second' where id = ${s.sessionId}`;
    if (how === "suspended") await env.admin.sql`update public.users set status = 'suspended' where id = ${s.user.id}`;
    await expectApiError(renew(s.refreshToken), 401, "session_ended");
  });

  it("a session renewed before this change has no salt: the old rule holds", async () => {
    const { s } = await phone();
    await renew(s.refreshToken);
    await env.admin.sql`update public.api_sessions set rotation_salt = null where id = ${s.sessionId}`;
    await expectApiError(renew(s.refreshToken), 409, "conflict");
    await later(s.sessionId, "11 seconds");
    await expectApiError(renew(s.refreshToken), 401, "session_ended");
  });
});
