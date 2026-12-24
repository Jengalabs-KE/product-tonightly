/**
 * Personal invite codes for the test group (pt1), in place of the open test sign-in (DECISIONS 44).
 *
 * Staff make a code for one phone number and see it once. Only keyed hashes of the code and the number
 * are stored. The code signs that number in, as often as needed, until its end date. Because it is tied
 * to the number when it is made, a tester can't use their own code to get into someone else's account,
 * and a refusal is the same whether or not the number has one. Cancelling ends the tester's sessions.
 *
 * With TESTER_CODES on this is the only way to sign in: otp.ts comes here first, routes.ts refuses
 * Google and Apple, sessions.ts and tokens.ts refuse sessions that no live code opened, and those are
 * ended for good when the API starts (endOpenDoorSessions), so they don't work again if it is turned off.
 */
import { INVITE_ALPHABET, INVITE_LENGTH, tidyInviteCode, type Session } from "@tonightly/contracts";
import { randomInt } from "node:crypto";
import type { Deps } from "../../deps";
import { hmac } from "../../lib/crypto";
import { isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, conflict, forbidden, notFound } from "../../lib/errors";
import { ipKey, refusal, TESTER } from "../../lib/limits";
import { toE164 } from "../../lib/phone";
import { enterByPhone } from "./otp";

export const TESTER_MAX_DAYS = 90;

export function newInviteCode(): string {
  let s = "";
  for (let i = 0; i < INVITE_LENGTH; i++) s += INVITE_ALPHABET[randomInt(0, INVITE_ALPHABET.length)];
  return tidyInviteCode(s);
}

function inviteHash(deps: Deps, code: string): string {
  return hmac(deps.config.hashKey, `tester:${tidyInviteCode(code)}`);
}

async function phoneHashOf(tx: Tx, e164: string): Promise<string> {
  const [r] = await tx<{ h: string }[]>`select private.phone_hash(${e164}) as h`;
  return r!.h;
}

/** The number belongs to a made-up demo person (pt3). An account is a tester's or a demo person's, never both. */
async function isDemoPerson(tx: Tx, e164: string): Promise<boolean> {
  const rows = await tx`select 1 from public.account_marks where user_id = private.user_by_phone(${e164}) and mark = 'demo'`;
  return rows.length > 0;
}

/** Tries, and new codes, are taken one at a time, so tries sent together can't slip past the count. */
const oneAtATime = (tx: Tx) => tx`select pg_advisory_xact_lock(hashtext('plansy.tester_codes'))`;

// The refusals say what is wrong with the code. None says anything about the number.
const wrong = () => new ApiError(400, "code_wrong", "That code isn't right for this number. Check both and try again.");
const used = () => new ApiError(400, "code_used_up", "Someone else is already using that code. Each code works for one person. Ask the person who invited you for your own.");
const ended = () => new ApiError(400, "code_expired", "That code has ended. Ask the person who invited you for a new one.");

/** Checks an invite code and signs its tester in. The caller has checked that TESTER_CODES is on. */
export async function verifyTesterCode(
  deps: Deps,
  a: { e164: string; code: string; deviceId: string | null; platform: string | null; guestFirstName: string | null; ip: string },
): Promise<Session> {
  // One transaction from the check to the session: a cancel waits for it, then ends the new session too.
  // Refusals are returned, not thrown, so that what was counted is saved.
  const out = await deps.db.service(null, async (tx): Promise<Session | ApiError> => {
    await oneAtATime(tx);
    const counted = [
      { limits: TESTER.wrongPerIp, subject: `ip:${ipKey(a.ip)}` },
      ...(ipKey(a.ip) !== ipKey(a.ip, 48) ? [{ limits: TESTER.wrongPerSite, subject: `ip48:${ipKey(a.ip, 48)}` }] : []),
      { limits: TESTER.wrongTotal, subject: "all" },
    ];
    const over = [];
    for (const c of counted) over.push(...(await deps.limiter.overIn(tx, c.limits, c.subject)));
    if (over.length) {
      if (over.some((o) => TESTER.wrongTotal.some((l) => l.name === o.name))) deps.log.warn("too many wrong tester codes in total; tester sign-in paused", {});
      return refusal(over);
    }
    const refuse = async (e: ApiError) => {
      for (const c of counted) await deps.limiter.countIn(tx, c.limits, c.subject);
      return e;
    };

    const phoneHash = await phoneHashOf(tx, a.e164);
    const [t] = await tx<{ id: string; phoneHash: string; firstUsedAt: Date | null; over: boolean }[]>`
      select id, phone_hash, first_used_at, cancelled_at is not null or ends_at <= now() as over
        from public.tester_codes where code_hash = ${inviteHash(deps, a.code)} for update`;
    if (!t) return refuse(wrong());
    if (t.over) return refuse(ended());
    if (t.phoneHash !== phoneHash) return refuse(t.firstUsedAt ? used() : wrong());
    if (await isDemoPerson(tx, a.e164)) return refuse(wrong()); // made demo after the code was

    const s = await enterByPhone(tx, deps, { ...a, testerCodeId: t.id });
    await tx`update public.tester_codes set user_id = ${s.user.id}, first_used_at = coalesce(first_used_at, now()), updated_at = now() where id = ${t.id}`;
    // The lasting mark (pt3): it stays when the code has ended and gone, and keeps the demo reset away.
    await tx`insert into public.account_marks (user_id, mark) values (${s.user.id}, 'tester') on conflict (user_id) do nothing`;
    return s;
  });
  if (out instanceof ApiError) throw out;
  return out;
}

/** For a query on `public.devices d`: the phone's owner is signed in with a code that still works. */
const signedInByLiveCode = (tx: Tx) => tx`exists (
  select 1 from public.api_sessions s join public.tester_codes c on c.id = s.tester_code_id
   where s.user_id = d.user_id and s.revoked_at is null and s.expires_at > now() and c.cancelled_at is null and c.ends_at > now())`;

/**
 * With TESTER_CODES on: ends every session that no invite code opened, and stops push to those accounts
 * and to anyone not signed in by a live code. Runs before the API answers its first call and again in
 * the hourly clean-up; when there is nothing left to end it changes nothing. A phone row does not say
 * which sign-in it came from, so a tester's own phone can lose its row too: the app adds it again.
 */
export async function endOpenDoorSessions(deps: Deps): Promise<{ sessions: number; devices: number }> {
  if (!deps.config.testerCodes) return { sessions: 0, devices: 0 };
  return deps.db.service(null, async (tx) => {
    const ended = await tx<{ userId: string }[]>`
      update public.api_sessions set revoked_at = now(), revoked_reason = 'staff', updated_at = now()
       where tester_code_id is null and revoked_at is null returning user_id`;
    const owners = [...new Set(ended.map((s) => s.userId))];
    const phones = await tx`delete from public.devices d where d.user_id = any(${owners}::uuid[]) or not ${signedInByLiveCode(tx)} returning id`;
    const n = { sessions: ended.length, devices: phones.length };
    if (n.sessions || n.devices) {
      await tx`select private.log('session.open_door_ended', 'api_sessions', null, ${tx.json(n)})`;
      deps.log.info("sign-ins with no invite code ended", n);
    }
    return n;
  });
}

// Staff ----------------------------------------------------------------------------------------------

export type TesterCodeState = "not used yet" | "in use" | "ended" | "cancelled";
export interface TesterCode {
  id: string;
  label: string;
  state: TesterCodeState;
  endsAt: string;
  createdAt: string;
  firstUsedAt: string | null;
}

function notInProduction(deps: Deps): void {
  if (deps.config.env === "production") throw forbidden("Tester codes are not for production.");
}

/** The end of a day in Nairobi (UTC+3 all year), where the test runs. Null if it is not a real day. */
function endOfDay(day: string): Date | null {
  const midnight = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T00:00:00Z`) : null;
  if (!midnight || Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== day) return null;
  return new Date(`${day}T23:59:59+03:00`);
}

/** Makes a code for one number. This answer is the only time the code can be read. */
export async function createTesterCode(
  deps: Deps,
  a: { label: string; phone: string; endsOn: string; actor: string | null },
): Promise<{ id: string; label: string; code: string; endsAt: string }> {
  notInProduction(deps);
  const label = a.label.trim();
  if (label.length < 2 || label.length > 40) throw bad("Give the code a short label (2 to 40 characters), such as \"Group A, 2\".");
  if (label.includes("@") || label.replace(/\D/g, "").length > 6) throw bad("Leave phone numbers and email addresses out of the label.");
  const e164 = toE164(a.phone);
  const endsAt = endOfDay(a.endsOn);
  if (!endsAt || endsAt.getTime() <= Date.now() || endsAt.getTime() > Date.now() + (TESTER_MAX_DAYS + 1) * 86_400_000)
    throw bad(`The last day must be a real date, today or later, at most ${TESTER_MAX_DAYS} days ahead (YYYY-MM-DD).`);

  const code = newInviteCode();
  const id = await deps.db.service(a.actor, async (tx) => {
    await oneAtATime(tx);
    const phoneHash = await phoneHashOf(tx, e164);
    const [live] = await tx`select 1 from public.tester_codes where phone_hash = ${phoneHash} and cancelled_at is null and ends_at > now()`;
    if (live) throw conflict("conflict", "That number already has a live code. Cancel it first, then make a new one.");
    if (await isDemoPerson(tx, e164)) throw conflict("conflict", "That number belongs to a made-up demo person. Use the tester's own number.");
    // Tied to an account the number already has, so deleting that account takes the code too.
    const [r] = await tx<{ id: string }[]>`
      insert into public.tester_codes (label, phone_hash, code_hash, ends_at, user_id, created_by)
      values (${label}, ${phoneHash}, ${inviteHash(deps, code)}, ${endsAt}, private.user_by_phone(${e164}), ${a.actor})
      returning id`;
    await tx`select private.log('tester_code.made', 'tester_codes', ${r!.id}, ${tx.json({ by: a.actor ? "staff" : "server command" })})`;
    return r!.id;
  });
  return { id, label, code, endsAt: isoReq(endsAt) };
}

/** Cancels a code and signs its tester out everywhere, at once. */
export async function cancelTesterCode(deps: Deps, a: { id: string; actor: string | null }): Promise<{ id: string; signedOut: number }> {
  notInProduction(deps);
  return deps.db.service(a.actor, async (tx) => {
    const [t] = await tx<{ userId: string | null; cancelled: boolean }[]>`
      select user_id, cancelled_at is not null as cancelled from public.tester_codes where id = ${a.id} for update`;
    if (!t) throw notFound("No such code.");
    if (t.cancelled) throw conflict("conflict", "That code is already cancelled.");
    await tx`update public.tester_codes set cancelled_at = now(), updated_at = now() where id = ${a.id}`;
    const gone = await tx`update public.api_sessions set revoked_at = now(), revoked_reason = 'staff', updated_at = now()
                           where tester_code_id = ${a.id} and revoked_at is null returning id`;
    // No more push to their phone, unless a newer code still has them signed in. Other sign-ins don't count.
    if (t.userId) await tx`delete from public.devices d where d.user_id = ${t.userId} and not ${signedInByLiveCode(tx)}`;
    await tx`select private.log('tester_code.cancelled', 'tester_codes', ${a.id}, ${tx.json({ ended: gone.length, by: a.actor ? "staff" : "server command" })})`;
    return { id: a.id, signedOut: gone.length };
  });
}

/** Every code still kept, newest first. Never the code or the number: neither is stored. */
export async function listTesterCodes(deps: Deps): Promise<TesterCode[]> {
  const rows = await deps.db.service(null, (tx) => tx<
    { id: string; label: string; state: TesterCodeState; endsAt: Date; createdAt: Date; firstUsedAt: Date | null }[]
  >`select id, label, ends_at, created_at, first_used_at,
           case when cancelled_at is not null then 'cancelled' when ends_at <= now() then 'ended'
                when first_used_at is null then 'not used yet' else 'in use' end as state
      from public.tester_codes order by created_at desc, id limit 500`);
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    state: r.state,
    endsAt: isoReq(r.endsAt),
    createdAt: isoReq(r.createdAt),
    firstUsedAt: r.firstUsedAt ? isoReq(r.firstUsedAt) : null,
  }));
}
