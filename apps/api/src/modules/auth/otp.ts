import { randomUUID } from "node:crypto";
import type { Session } from "@tonightly/contracts";
import { reviewerCodeFor, seedSignInActive } from "../../config";
import type { Deps } from "../../deps";
import { hmac, safeEqual, sixDigitCode } from "../../lib/crypto";
import { ApiError, bad, forbidden, unavailable } from "../../lib/errors";
import { ipKey, OTP } from "../../lib/limits";
import { isFakePhone, toE164 } from "../../lib/phone";
import { createAccount, holdsPrivilegedRole } from "./accounts";
import { startSession } from "./sessions";

function normalise(deps: Deps, phone: string): string {
  const e164 = toE164(phone);
  // The fixture range is for tests and local runs only; in production it is never a real person.
  // The one exception is the store reviewers' number, when that login is switched on.
  if (deps.config.env === "production" && isFakePhone(e164) && reviewerCodeFor(deps.config, e164) === null)
    throw bad("That phone number doesn't look right.");
  return e164;
}

function codeHash(deps: Deps, codeId: string, code: string): string {
  return hmac(deps.config.hashKey, `otp:${codeId}:${code}`);
}

export function smsText(code: string, minutes: number): string {
  return `Your Tonightly code is ${code}. It expires in ${minutes} minutes. Never share it.`;
}

/**
 * Sends a sign-in code. The answer is the same whether or not the number has an account, so the
 * endpoint cannot be used to find out who uses Tonightly.
 */
export async function startOtp(deps: Deps, a: { phone: string; deviceId: string | null; ip: string }) {
  const e164 = normalise(deps, a.phone);
  // Staging seeded sign-in: no SMS and no code. Still counted per IP, so the open door can't be hammered.
  if (seedSignInActive(deps.config)) {
    await deps.limiter.hit(OTP.startPerIp, `ip:${ipKey(a.ip)}`);
    return { sent: true as const, expiresInSeconds: OTP.codeSeconds, resendAfterSeconds: 0 };
  }
  // Store reviewers: one fixed number gets one fixed code and no SMS. Everything else below (limits,
  // a stored code with its tries and expiry) is the same as for any number.
  const fixedCode = reviewerCodeFor(deps.config, e164);
  // Only countries we serve (SMS to premium international ranges is the classic way to run up a bill).
  if (!fixedCode && !deps.config.sms.countries.some((cc) => e164.startsWith(`+${cc}`)))
    throw bad("We can't send codes to numbers in that country yet.");
  await deps.limiter.hit(OTP.startPerIp, `ip:${ipKey(a.ip)}`);
  if (ipKey(a.ip) !== ipKey(a.ip, 48)) await deps.limiter.hit(OTP.startPerSite, `ip48:${ipKey(a.ip, 48)}`);
  const phoneHash = await deps.db.service(null, async (tx) => {
    const [r] = await tx<{ h: string }[]>`select private.phone_hash(${e164}) as h`;
    return r!.h;
  });
  await deps.limiter.hit(OTP.perPhone, `phone:${phoneHash}`);
  if (a.deviceId) await deps.limiter.hit(OTP.perDevice, `device:${a.deviceId}`);

  // Company-wide caps on codes to numbers with no account yet (SMS pumping goes to random numbers).
  // People who already have an account are not held back by them, so filling the cap cannot lock
  // members out. Checked last, so a request refused elsewhere does not use them up. Fails closed.
  // The reviewer number sends no SMS, so it costs nothing and is left out of them.
  const [known] = await deps.db.service(null, (tx) => tx<{ id: string | null }[]>`select private.user_by_phone(${e164}) as id`);
  if (!known?.id && !fixedCode) {
    try {
      await deps.limiter.hit(
        [
          { name: "otp.global.hour", windowSeconds: 3600, max: deps.config.sms.maxPerHour },
          { name: "otp.global.day", windowSeconds: 86400, max: deps.config.sms.maxPerDay },
        ],
        "global",
      );
    } catch (e) {
      deps.log.error("company-wide sign-in code cap reached; new sign-ups paused", {});
      throw e;
    }
  }

  const code = fixedCode ?? sixDigitCode();
  const codeId = await deps.db.service(null, async (tx) => {
    // A new code replaces any open one for the number.
    await tx`update public.auth_codes set dead_at = now(), updated_at = now()
              where phone_hash = ${phoneHash} and consumed_at is null and dead_at is null`;
    const id = randomUUID();
    await tx`insert into public.auth_codes (id, phone_hash, code_hash, max_attempts, expires_at)
             values (${id}, ${phoneHash}, ${codeHash(deps, id, code)}, ${OTP.maxAttempts},
                     now() + make_interval(secs => ${OTP.codeSeconds}))`;
    return id;
  });

  if (fixedCode) {
    deps.log.info("reviewer sign-in code opened", { codeId });
    return { sent: true as const, expiresInSeconds: OTP.codeSeconds, resendAfterSeconds: OTP.resendSeconds };
  }

  let sent = false;
  try {
    const r = await deps.sms.send({ to: e164, body: smsText(code, OTP.codeSeconds / 60) });
    sent = r.status === "sent";
  } catch (e) {
    deps.log.warn("sms send failed", { provider: deps.sms.name, codeId, error: e instanceof Error ? e.message.slice(0, 120) : "unknown" });
  }
  if (!sent) {
    await deps.db.service(null, (tx) => tx`update public.auth_codes set dead_at = now() where id = ${codeId}`);
    throw unavailable("We couldn't send the code. Try again in a minute.");
  }
  deps.log.info("sign-in code sent", { codeId, provider: deps.sms.name });
  return { sent: true as const, expiresInSeconds: OTP.codeSeconds, resendAfterSeconds: OTP.resendSeconds };
}

type CheckOutcome = { ok: true } | { ok: false; error: ApiError };

export async function verifyOtp(
  deps: Deps,
  a: { phone: string; code: string; deviceId: string | null; platform: string | null; guestFirstName: string | null; ip: string },
): Promise<Session> {
  const e164 = normalise(deps, a.phone);
  await deps.limiter.hit(OTP.verifyPerIp, `ip:${ipKey(a.ip)}`);
  const phoneHash = await deps.db.service(null, async (tx) => {
    const [r] = await tx<{ h: string }[]>`select private.phone_hash(${e164}) as h`;
    return r!.h;
  });
  await deps.limiter.hit(OTP.verifyPerPhone, `phone:${phoneHash}`);

  // Staging seeded sign-in: any 6 digits are accepted and no code is looked up.
  const seeded = seedSignInActive(deps.config);

  // Step 1: check the code. A wrong try is counted and committed even though the call fails.
  const check: CheckOutcome = seeded ? { ok: true } : await deps.db.service(null, async (tx): Promise<CheckOutcome> => {
    const [c] = await tx<{ id: string; codeHash: string; attempts: number; maxAttempts: number; expired: boolean }[]>`
      select id, code_hash, attempts, max_attempts, expires_at <= now() as expired
        from public.auth_codes
       where phone_hash = ${phoneHash} and consumed_at is null and dead_at is null
       order by created_at desc limit 1
       for update`;
    if (!c || c.expired) return { ok: false, error: new ApiError(400, "code_expired", "That code has expired. Ask for a new one.") };
    if (!safeEqual(c.codeHash, codeHash(deps, c.id, a.code))) {
      const used = c.attempts + 1;
      const dead = used >= c.maxAttempts;
      await tx`update public.auth_codes set attempts = ${used}, dead_at = ${dead ? tx`now()` : null}, updated_at = now()
                where id = ${c.id}`;
      if (dead) return { ok: false, error: new ApiError(400, "code_used_up", "Too many wrong tries. Ask for a new code.") };
      const left = c.maxAttempts - used;
      return { ok: false, error: new ApiError(400, "code_wrong", `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.`) };
    }
    await tx`update public.auth_codes set consumed_at = now(), updated_at = now() where id = ${c.id}`;
    return { ok: true };
  });
  if (!check.ok) throw check.error;

  // Step 2: find or make the account, and start a session.
  return deps.db.service(null, async (tx) => {
    const [found] = await tx<{ id: string | null }[]>`select private.user_by_phone(${e164}) as id`;
    let userId = found?.id ?? null;
    let isNew = false;
    if (userId) {
      const [u] = await tx<{ kind: string; status: string; deletedAt: Date | null }[]>`
        select kind, status, deleted_at from public.users where id = ${userId} for update`;
      if (u!.status === "suspended") throw forbidden("This account is suspended.");
      // The reviewer's fixed code never opens an account that holds a staff or venue role.
      if (reviewerCodeFor(deps.config, e164) !== null && (await holdsPrivilegedRole(tx, userId)))
        throw forbidden("This account can't sign in with a code that is shared with the app stores.");
      // A web guest who signs in from the app becomes a full account with the same number.
      if (u!.kind === "guest" && !a.guestFirstName) {
        await tx`update public.users set kind = 'member', updated_at = now() where id = ${userId}`;
      }
    } else {
      userId = await createAccount(tx, { kind: a.guestFirstName ? "guest" : "member", firstName: a.guestFirstName });
      await tx`select private.set_user_phone(${userId}, ${e164})`;
      isNew = true;
    }
    await tx`select set_config('tonightly.actor', ${userId}, true)`;
    // Mark accounts the staging switch made, so they can be found and cleared before any real launch.
    if (seeded && isNew) {
      await tx`select private.log('auth.staging_seed_account', 'users', ${userId}, ${tx.json({ stagingTestAccount: true })})`;
      deps.log.info("staging test account seeded", { userId });
    }
    return startSession(tx, deps, { userId, method: "phone", deviceId: a.deviceId, platform: a.platform, isNew });
  });
}
