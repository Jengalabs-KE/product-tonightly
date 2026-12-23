import type { Session } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { isoReq, type Tx } from "../../lib/db";
import { hmac, sha256, token } from "../../lib/crypto";
import { ApiError, conflict } from "../../lib/errors";
import { loadMeTx } from "./accounts";
import { signAccessToken } from "./tokens";

export type SignInMethod = "phone" | "google" | "apple";

/** How long a refreshed token stays usable by a second tab before reuse ends the session. */
const REUSE_GRACE_SECONDS = 10;

/**
 * When a session ends for good. Members: N days after the last refresh. Web guests: the life of
 * their latest Plan plus 7 days (plan/01 6.1), and at least `guestSessionDays` from now.
 */
async function sessionEnd(tx: Tx, deps: Deps, userId: string, kind: "member" | "guest"): Promise<Date> {
  if (kind === "member") {
    const [r] = await tx<{ t: Date }[]>`select now() + make_interval(days => ${deps.config.memberSessionDays}) as t`;
    return r!.t;
  }
  const [r] = await tx<{ t: Date }[]>`
    select least(now() + interval '60 days',
                 greatest(now() + make_interval(days => ${deps.config.guestSessionDays}),
                          coalesce(max((p.plan_date + 1)::timestamptz + interval '7 days'), now()))) as t
      from public.plan_members m join public.plans p on p.id = m.plan_id
     where m.user_id = ${userId}`;
  return r!.t;
}

/**
 * A session of an account waiting for deletion ends when the account does, and a refresh never
 * pushes it later (`current`): the session that asked for deletion keeps its short undo window, and
 * the person signs in again to come back.
 */
async function capAtDeletion(tx: Tx, userId: string, end: Date, current?: Date): Promise<Date> {
  const [u] = await tx<{ deletedAt: Date | null }[]>`select deleted_at from public.users where id = ${userId}`;
  if (!u?.deletedAt) return end;
  let out = u.deletedAt < end ? u.deletedAt : end;
  if (current && current < out) out = current;
  return out;
}

/** A tester's session never outlives their invite code. */
async function capAtTesterCode(tx: Tx, testerCodeId: string | null, end: Date): Promise<Date> {
  if (!testerCodeId) return end;
  const [t] = await tx<{ endsAt: Date }[]>`select ends_at from public.tester_codes where id = ${testerCodeId}`;
  return t && t.endsAt < end ? t.endsAt : end;
}

async function issue(tx: Tx, deps: Deps, userId: string, sessionId: string, refreshToken: string, isNew: boolean): Promise<Session> {
  // Signing in (or refreshing) while deletion is pending is allowed, so the person can keep the account.
  const me = await loadMeTx(tx, userId, { pendingDeletionOk: true });
  const [s] = await tx<{ expiresAt: Date; testerCodeId: string | null }[]>`
    select expires_at, tester_code_id from public.api_sessions where id = ${sessionId}`;
  const access = await signAccessToken(deps.config, { sub: userId, sid: sessionId, kind: me.kind, tester: s!.testerCodeId !== null });
  const sessionEndsAt = s!.expiresAt;
  const expiresAt = access.expiresAt < sessionEndsAt ? access.expiresAt : sessionEndsAt;
  return {
    accessToken: access.token,
    refreshToken,
    expiresAt: isoReq(expiresAt),
    sessionEndsAt: isoReq(sessionEndsAt),
    sessionId,
    isNewAccount: isNew,
    user: me,
  };
}

export async function startSession(
  tx: Tx,
  deps: Deps,
  a: { userId: string; method: SignInMethod; deviceId: string | null; platform: string | null; isNew: boolean; testerCodeId?: string },
): Promise<Session> {
  const [u] = await tx<{ kind: "member" | "guest" }[]>`select kind from public.users where id = ${a.userId}`;
  const refresh = token("rt");
  const testerCodeId = a.testerCodeId ?? null;
  const end = await capAtTesterCode(tx, testerCodeId, await capAtDeletion(tx, a.userId, await sessionEnd(tx, deps, a.userId, u!.kind)));
  const deviceHash = a.deviceId ? hmac(deps.config.hashKey, `device:${a.deviceId}`) : null;
  const [s] = await tx<{ id: string }[]>`
    insert into public.api_sessions (user_id, method, refresh_hash, device_hash, platform, expires_at, tester_code_id)
    values (${a.userId}, ${a.method}, ${sha256(refresh)}, ${deviceHash}, ${a.platform}, ${end}, ${testerCodeId})
    returning id`;
  return issue(tx, deps, a.userId, s!.id, refresh, a.isNew);
}

/** Every refresh token works once. Using an old one again ends the whole session. */
export async function refreshSession(deps: Deps, refreshToken: string): Promise<Session> {
  const h = sha256(refreshToken);
  type Outcome = { kind: "session"; session: Session } | { kind: "retry" } | { kind: "ended" };
  const outcome = await deps.db.service(null, async (tx): Promise<Outcome> => {
    const [cur] = await tx<{ id: string; userId: string; kind: "member" | "guest"; expiresAt: Date; testerCodeId: string | null }[]>`
      select s.id, s.user_id, u.kind, s.expires_at, s.tester_code_id from public.api_sessions s join public.users u on u.id = s.user_id
       where s.refresh_hash = ${h} and s.revoked_at is null and s.expires_at > now()
         and (u.deleted_at is null or u.deleted_at > now()) and u.status <> 'suspended'
         and (not ${deps.config.testerCodes} or exists (
           select 1 from public.tester_codes t where t.id = s.tester_code_id and t.cancelled_at is null and t.ends_at > now()))
       for update of s`;
    if (cur) {
      const next = token("rt");
      const end = await capAtTesterCode(tx, cur.testerCodeId, await capAtDeletion(tx, cur.userId, await sessionEnd(tx, deps, cur.userId, cur.kind), cur.expiresAt));
      await tx`update public.api_sessions
                  set prev_refresh_hash = refresh_hash, refresh_hash = ${sha256(next)}, rotated_at = now(),
                      last_used_at = now(), expires_at = ${end}, updated_at = now()
                where id = ${cur.id}`;
      await tx`select set_config('tonightly.actor', ${cur.userId}, true)`;
      return { kind: "session", session: await issue(tx, deps, cur.userId, cur.id, next, false) };
    }
    const [old] = await tx<{ id: string; userId: string; recent: boolean }[]>`
      select id, user_id, rotated_at > now() - make_interval(secs => ${REUSE_GRACE_SECONDS}) as recent
        from public.api_sessions where prev_refresh_hash = ${h} and revoked_at is null for update`;
    if (old && old.recent) return { kind: "retry" };
    if (old) {
      await tx`update public.api_sessions set revoked_at = now(), revoked_reason = 'reuse', updated_at = now() where id = ${old.id}`;
      await tx`select private.log('session.reuse_detected', 'api_sessions', ${old.id}, '{}'::jsonb)`;
      deps.log.warn("refresh token reused; session ended", { sessionId: old.id });
    }
    return { kind: "ended" };
  });
  if (outcome.kind === "session") return outcome.session;
  if (outcome.kind === "retry") throw conflict("conflict", "This sign-in was just refreshed. Use the newest token.");
  throw new ApiError(401, "session_ended", "You were signed out. Sign in again.");
}

export async function endSessions(
  tx: Tx,
  where: { sessionId?: string; userId: string },
  reason: "sign_out" | "user" | "staff" | "account",
): Promise<number> {
  const rows = where.sessionId
    ? await tx`update public.api_sessions set revoked_at = now(), revoked_reason = ${reason}, updated_at = now()
                where id = ${where.sessionId} and user_id = ${where.userId} and revoked_at is null returning id`
    : await tx`update public.api_sessions set revoked_at = now(), revoked_reason = ${reason}, updated_at = now()
                where user_id = ${where.userId} and revoked_at is null returning id`;
  return rows.length;
}

/** Web guests: a session lives as long as their latest Plan plus 7 days. Called when they join one. */
export async function extendGuestSessions(tx: Tx, deps: Deps, userId: string): Promise<void> {
  const end = await sessionEnd(tx, deps, userId, "guest");
  await tx`update public.api_sessions s
              set expires_at = least(greatest(s.expires_at, ${end}), (select t.ends_at from public.tester_codes t where t.id = s.tester_code_id)),
                  updated_at = now()
            where user_id = ${userId} and revoked_at is null`;
}
