import type { StaffRole } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { isoReq } from "../../lib/db";
import { ApiError, conflict, notFound, unavailable } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { IdTokenError, type IdProvider } from "../../lib/providers";
import { ipKey, OTP } from "../../lib/limits";
import { createAccount } from "./accounts";
import { startOtp, verifyOtp } from "./otp";
import { endSessions, refreshSession, startSession } from "./sessions";

async function idTokenSignIn(
  deps: Deps,
  provider: IdProvider,
  b: { idToken: string; nonce?: string; firstName?: string; deviceId?: string; platform?: string },
) {
  // While tester codes are on, only a live invite code signs anyone in (pt1).
  if (deps.config.testerCodes) throw new ApiError(403, "forbidden", "Sign in with your phone number and your invite code.");
  if (!deps.idTokens.configured(provider))
    throw unavailable(`${provider === "google" ? "Google" : "Apple"} sign-in is not set up yet. Use your phone number.`);
  let id;
  try {
    id = await deps.idTokens.verify(provider, b.idToken, b.nonce);
  } catch (e) {
    if (e instanceof IdTokenError) throw new ApiError(401, "unauthorised", "That sign-in didn't work. Try again.");
    throw e;
  }
  return deps.db.service(null, async (tx) => {
    const [link] = await tx<{ userId: string; status: string; deletionDue: boolean }[]>`
      select i.user_id, u.status, u.deleted_at is not null and u.deleted_at <= now() as deletion_due
        from public.auth_identities i join public.users u on u.id = i.user_id
       where i.provider = ${provider} and i.subject = ${id.subject}`;
    let userId = link?.userId ?? null;
    let isNew = false;
    if (link?.status === "suspended") throw new ApiError(403, "forbidden", "This account is suspended.");
    if (link?.deletionDue) throw new ApiError(403, "forbidden", "This account has been deleted.");
    if (!userId) {
      // No linking by email: a Google or Apple account becomes a new Plansy account.
      userId = await createAccount(tx, { kind: "member", firstName: b.firstName ?? id.givenName });
      await tx`insert into public.auth_identities (provider, subject, user_id) values (${provider}, ${id.subject}, ${userId})`;
      isNew = true;
    }
    await tx`select set_config('tonightly.actor', ${userId}, true)`;
    return startSession(tx, deps, { userId, method: provider, deviceId: b.deviceId ?? null, platform: b.platform ?? null, isNew });
  });
}

export const authHandlers: Handlers = {
  otpStart: handler("otpStart", ({ deps, body, ip, deviceId }) =>
    startOtp(deps, { phone: body.phone, deviceId: body.deviceId ?? deviceId, ip }),
  ),

  otpVerify: handler("otpVerify", ({ deps, body, deviceId, ip }) =>
    verifyOtp(deps, {
      ip,
      phone: body.phone,
      code: body.code,
      deviceId: body.deviceId ?? deviceId,
      platform: body.platform ?? null,
      guestFirstName: body.guest?.firstName ?? null,
    }),
  ),

  refresh: handler("refresh", ({ deps, body, deviceId }) => refreshSession(deps, body.refreshToken, deviceId)),

  signOut: handler("signOut", async ({ deps, user }) => {
    await deps.db.service(user.userId, (tx) => endSessions(tx, { sessionId: user.sessionId, userId: user.userId }, "sign_out"));
    return { ok: true as const };
  }),

  signOutEverywhere: handler("signOutEverywhere", async ({ deps, user }) => {
    const ended = await deps.db.service(user.userId, async (tx) => {
      const n = await endSessions(tx, { userId: user.userId }, "sign_out");
      // No push to a lost phone: notify sends to every device row, so the rows go with the sessions.
      // A phone that signs in again registers its token again (POST /me/devices).
      await tx`delete from public.devices where user_id = ${user.userId}`;
      await tx`select private.log('session.signed_out_everywhere', 'users', ${user.userId}, ${tx.json({ ended: n })})`;
      return n;
    });
    return { ended };
  }),

  googleSignIn: handler("googleSignIn", async ({ deps, body, deviceId, ip }) => {
    await deps.limiter.hit(OTP.verifyPerIp, `ip:${ipKey(ip)}`);
    return idTokenSignIn(deps, "google", { ...body, deviceId: body.deviceId ?? deviceId ?? undefined });
  }),
  appleSignIn: handler("appleSignIn", async ({ deps, body, deviceId, ip }) => {
    await deps.limiter.hit(OTP.verifyPerIp, `ip:${ipKey(ip)}`);
    return idTokenSignIn(deps, "apple", { ...body, deviceId: body.deviceId ?? deviceId ?? undefined });
  }),

  listSessions: handler("listSessions", async ({ deps, user }) => {
    const rows = await deps.db.service(user.userId, (tx) => tx<
      { id: string; method: "phone" | "google" | "apple"; platform: "ios" | "android" | "web" | null; createdAt: Date; lastUsedAt: Date; expiresAt: Date }[]
    >`select id, method, platform, created_at, last_used_at, expires_at from public.api_sessions
       where user_id = ${user.userId} and revoked_at is null and expires_at > now() order by last_used_at desc`);
    return {
      sessions: rows.map((r) => ({
        id: r.id,
        method: r.method,
        platform: r.platform,
        createdAt: isoReq(r.createdAt),
        lastUsedAt: isoReq(r.lastUsedAt),
        expiresAt: isoReq(r.expiresAt),
        current: r.id === user.sessionId,
      })),
    };
  }),

  endSession: handler("endSession", async ({ deps, user, params }) => {
    const n = await deps.db.service(user.userId, (tx) => endSessions(tx, { sessionId: params.sessionId, userId: user.userId }, "user"));
    if (n === 0) throw notFound("No such signed-in device.");
    return { ok: true as const };
  }),

  // Staff ------------------------------------------------------------------------------------------

  staffListRoles: handler("staffListRoles", async ({ deps, user }) => {
    const rows = await deps.db.service(user.userId, (tx) => tx<
      { userId: string; role: StaffRole; grantedBy: string | null; createdAt: Date }[]
    >`select user_id, role, granted_by, created_at from public.staff_roles order by created_at`);
    return { roles: rows.map((r) => ({ ...r, createdAt: isoReq(r.createdAt) })) };
  }),

  staffGrantRole: handler("staffGrantRole", async ({ deps, user, body }) => {
    return deps.db.service(user.userId, async (tx) => {
      const [u] = await tx<{ kind: string }[]>`select kind from public.users where id = ${body.userId} and deleted_at is null`;
      if (!u) throw notFound("No such account.");
      if (u.kind !== "member") throw conflict("conflict", "Web guests can't hold a staff role.");
      const [r] = await tx<{ userId: string; role: StaffRole; grantedBy: string | null; createdAt: Date }[]>`
        insert into public.staff_roles (user_id, role, granted_by) values (${body.userId}, ${body.role}, ${user.userId})
        on conflict (user_id, role) do nothing
        returning user_id, role, granted_by, created_at`;
      if (!r) throw conflict("conflict", "They already have that role.");
      return { ...r, createdAt: isoReq(r.createdAt) };
    });
  }),

  staffRevokeRole: handler("staffRevokeRole", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      // Serialise founder changes so two founders can't remove each other at once.
      await tx`select 1 from public.staff_roles where role = 'founder' for update`;
      if (params.role === "founder") {
        const [n] = await tx<{ n: number }[]>`select count(*)::int as n from public.staff_roles where role = 'founder'`;
        if (n!.n <= 1) throw conflict("conflict", "There must always be one founder.");
      }
      const rows = await tx`delete from public.staff_roles where user_id = ${params.userId} and role = ${params.role} returning user_id`;
      if (rows.length === 0) throw notFound("They don't have that role.");
    });
    return { ok: true as const };
  }),

  staffEndUserSessions: handler("staffEndUserSessions", async ({ deps, user, params }) => {
    const ended = await deps.db.service(user.userId, async (tx) => {
      const n = await endSessions(tx, { userId: params.userId }, "staff");
      await tx`select private.log('session.ended_by_staff', 'users', ${params.userId}, ${tx.json({ ended: n })})`;
      return n;
    });
    return { ended };
  }),
};
