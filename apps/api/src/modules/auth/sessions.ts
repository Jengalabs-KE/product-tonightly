import type { Session } from "@tonightly/contracts";
import type { MiddlewareHandler } from "hono";
import type { Deps } from "../../deps";
import { isoReq, type Tx } from "../../lib/db";
import { hmac, safeEqual, sha256, token } from "../../lib/crypto";
import { ApiError, conflict } from "../../lib/errors";
import { hasAgreedToTerms } from "../terms/record";
import { loadMeTx } from "./accounts";
import { signAccessToken, verifyAccessToken } from "./tokens";

export type SignInMethod = "phone" | "google" | "apple";

/** For this long after a renewal, the token before it is only refused; after that its reuse ends the session. */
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
  const [s] = await tx<{ expiresAt: Date; testerCodeId: string | null; rotation: number }[]>`
    select expires_at, tester_code_id, rotation from public.api_sessions where id = ${sessionId}`;
  const access = await signAccessToken(deps.config, { sub: userId, sid: sessionId, kind: me.kind, tester: s!.testerCodeId !== null, rotation: s!.rotation });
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

const hashDevice = (deps: Deps, deviceId: string | null) => (deviceId ? hmac(deps.config.hashKey, `device:${deviceId}`) : null);

/**
 * The token that follows `old`. The same three parts always give the same token, so a lost answer can be
 * sent again while the database still holds hashes only. The salt is new at every renewal.
 */
function nextToken(deps: Deps, old: string, salt: string): string {
  return `rt_${Buffer.from(hmac(deps.config.hashKey, `refresh:${salt}:${old}`), "hex").toString("base64url")}`;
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
  const deviceHash = hashDevice(deps, a.deviceId);
  const [s] = await tx<{ id: string }[]>`
    insert into public.api_sessions (user_id, method, refresh_hash, device_hash, platform, expires_at, tester_code_id)
    values (${a.userId}, ${a.method}, ${sha256(refresh)}, ${deviceHash}, ${a.platform}, ${end}, ${testerCodeId})
    returning id`;
  const session = await issue(tx, deps, a.userId, s!.id, refresh, a.isNew);
  // Said at a sign-in only, never at a refresh, and in words both ways: an app must not read silence as a record. Web
  // guests have no terms box.
  return u!.kind === "member" ? { ...session, askTerms: !(await hasAgreedToTerms(tx, a.userId)) } : session;
}

/**
 * Every refresh token is swapped once. The answer can get lost on the way, so the device that asked may
 * send the old token again and gets the same new one, but only while no call has used what the renewal gave
 * out (`markRotationSeen`). Any other use of the last token is refused for 10 seconds (two tabs renewing at
 * once), and after that it means there is a copy and ends the whole session. A token that was answered twice
 * is remembered: used again after a further renewal, it ends the session at once.
 */
export async function refreshSession(deps: Deps, refreshToken: string, deviceId: string | null): Promise<Session> {
  const h = sha256(refreshToken);
  const device = hashDevice(deps, deviceId);
  type Outcome = { kind: "session"; session: Session } | { kind: "retry" } | { kind: "ended" };
  const outcome = await deps.db.service(null, async (tx): Promise<Outcome> => {
    const live = tx`s.expires_at > now()
         and (u.deleted_at is null or u.deleted_at > now()) and u.status <> 'suspended'
         and (not ${deps.config.testerCodes} or exists (
           select 1 from public.tester_codes t where t.id = s.tester_code_id and t.cancelled_at is null and t.ends_at > now()))`;
    const [cur] = await tx<{ id: string; userId: string; kind: "member" | "guest"; expiresAt: Date; testerCodeId: string | null }[]>`
      select s.id, s.user_id, u.kind, s.expires_at, s.tester_code_id from public.api_sessions s join public.users u on u.id = s.user_id
       where s.refresh_hash = ${h} and s.revoked_at is null and ${live}
       for update of s`;
    if (cur) {
      const salt = token("rs", 16);
      const next = nextToken(deps, refreshToken, salt);
      const end = await capAtTesterCode(tx, cur.testerCodeId, await capAtDeletion(tx, cur.userId, await sessionEnd(tx, deps, cur.userId, cur.kind), cur.expiresAt));
      await tx`update public.api_sessions
                  set prev_refresh_hash = refresh_hash, refresh_hash = ${sha256(next)}, rotated_at = now(),
                      rotation = rotation + 1, rotation_salt = ${salt}, rotation_seen_at = null, device_hash = ${device},
                      last_used_at = now(), expires_at = ${end}, updated_at = now()
                where id = ${cur.id}`;
      await tx`select set_config('tonightly.actor', ${cur.userId}, true)`;
      return { kind: "session", session: await issue(tx, deps, cur.userId, cur.id, next, false) };
    }
    // `last`: the token just before the current one. Otherwise it is an older one that was answered twice.
    const [old] = await tx<{ id: string; userId: string; last: boolean; recent: boolean; seen: boolean; live: boolean; refreshHash: string; salt: string | null; deviceHash: string | null }[]>`
      select s.id, s.user_id, s.prev_refresh_hash = ${h} as last, s.rotated_at > now() - make_interval(secs => ${REUSE_GRACE_SECONDS}) as recent,
             s.rotation_seen_at is not null as seen, (${live}) as live, s.refresh_hash, s.rotation_salt as salt, s.device_hash
        from public.api_sessions s join public.users u on u.id = s.user_id
       where (s.prev_refresh_hash = ${h} or s.resent_refresh_hashes @> array[${h}::text]) and s.revoked_at is null for update of s`;
    if (!old) return { kind: "ended" };
    const sameDevice = device !== null && old.deviceHash !== null && safeEqual(device, old.deviceHash);
    if (old.last && sameDevice && old.salt && !old.seen) {
      const again = nextToken(deps, refreshToken, old.salt);
      // Not equal only if the API's secret key changed in between: then it cannot be sent again.
      if (safeEqual(sha256(again), old.refreshHash)) {
        if (!old.live) return { kind: "ended" };
        if (!old.recent) deps.log.info("lost refresh answer sent again", { sessionId: old.id });
        // Two callers may now hold the new token. Remember the old one for the life of the session.
        await tx`update public.api_sessions set resent_refresh_hashes = array_append(resent_refresh_hashes, ${h}::text), updated_at = now()
                  where id = ${old.id} and not coalesce(resent_refresh_hashes @> array[${h}::text], false)`;
        await tx`select set_config('tonightly.actor', ${old.userId}, true)`;
        return { kind: "session", session: await issue(tx, deps, old.userId, old.id, again, false) };
      }
    }
    if (old.last && old.recent) return { kind: "retry" };
    await tx`update public.api_sessions set revoked_at = now(), revoked_reason = 'reuse', updated_at = now() where id = ${old.id}`;
    await tx`select private.log('session.reuse_detected', 'api_sessions', ${old.id}, '{}'::jsonb)`;
    deps.log.warn("refresh token reused; session ended", { sessionId: old.id });
    return { kind: "ended" };
  });
  if (outcome.kind === "session") return outcome.session;
  if (outcome.kind === "retry") throw conflict("conflict", "This sign-in was just refreshed. Use the newest token.");
  throw new ApiError(401, "session_ended", "You were signed out. Sign in again.");
}

/**
 * Runs before every route: a call with an access token from the latest renewal proves that its answer
 * arrived, so the token before it is no longer good for a second try. One write per renewal.
 */
export function markRotationSeen(deps: Deps): MiddlewareHandler {
  const done = new Set<string>();
  return async (c, next) => {
    const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
    const claims = m ? await verifyAccessToken(deps.config, m[1]!) : null;
    if (claims?.rotation) {
      const key = `${claims.sid}:${claims.rotation}`;
      if (!done.has(key)) {
        await deps.db.service(null, (tx) => tx`
          update public.api_sessions set rotation_seen_at = now()
           where id = ${claims.sid} and rotation = ${claims.rotation!} and rotation_seen_at is null and revoked_at is null`);
        if (done.size >= 10_000) done.clear();
        done.add(key);
      }
    }
    await next();
  };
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
