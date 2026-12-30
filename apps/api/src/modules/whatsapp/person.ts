import { type Db, isoReq, type Tx } from "../../lib/db";
import { DELETION_WORDING } from "../consents/deletion";
import { sentNoEarlier, type PersonKind } from "./lib";

/**
 * The person behind a WhatsApp number, and their own setting in the app.
 *
 * A no in the app is told to the gateway by a job, which may come late. So the gateway asks here before each
 * message to a person: a no holds from the moment it is saved, whatever becomes of the job.
 */

/** What somebody wrote to us that is being handled now, and when they sent it. */
export interface Said {
  hash: string;
  at: Date;
}

type Setting = "whatsapp_reminders" | "marketing";
export interface Answer {
  userId: string;
  granted: boolean;
  wordingVersion: string;
  surface: string;
  at: Date;
}

/**
 * The accounts behind a number: the one whose number it is now, else the ones it was linked to. `owner` is set
 * for the first. `digits`: the number itself, from the gateway's vault. An account marked for deletion counts too:
 * its no holds. `deleting`: when they last asked for that.
 */
export async function accountsBehind(tx: Tx, hash: string, digits: string | undefined): Promise<{ userId: string; owner: boolean; deleting: Date | null }[]> {
  return tx<{ userId: string; owner: boolean; deleting: Date | null }[]>`
    with own as (select private.user_by_phone(${digits ? `+${digits}` : null}) as id)
    select u.id as user_id, u.id is not distinct from (select id from own) as owner,
           case when u.deleted_at is not null then greatest(
             coalesce((select max(r.created_at) from public.data_requests r where r.user_id = u.id and r.type = 'delete'
                                                                             and r.status in ('received', 'in_progress')), u.updated_at),
             -- Asked again: the first date stands, and the no is saved anew (consents/deletion.ts).
             (select c.at from public.consents c where c.user_id = u.id and c.type = 'whatsapp_reminders' and not c.granted
                                                   and c.wording_version = ${DELETION_WORDING} order by c.seq desc limit 1)) end as deleting
      from public.users u
     where u.id in (select id from own
                    union select user_id from public.whatsapp_contacts where phone_hash = ${hash}
                    union select member_ref::uuid from public.whatsapp_member_links
                     where phone_hash = ${hash} and member_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
     order by u.id`;
}

/** Accounts read at a time when a number is looked for by its hash. */
const BATCH = 1000;

/**
 * Does an account that stays have this number? One that is not to be deleted, and was there at `at`, when the number
 * was to be forgotten: a new account on an old number has given no answer yet. `digits`: the number, while the gateway
 * holds it. Without it, and with `search`, every account's own number is hashed and compared, in memory; that is only
 * for a number that is gone from the table and still has a yes.
 */
export async function accountStays(db: Db, hash: string, digits: string | undefined, at: Date, search: ((phone: string) => string) | null): Promise<boolean> {
  const [known] = await db.service(null, (tx) => tx`
    select 1 from public.users u
     where u.deleted_at is null and u.created_at <= ${at}
       and u.id in (select private.user_by_phone(${digits ? `+${digits}` : null})
                    union select user_id from public.whatsapp_contacts where phone_hash = ${hash}
                    union select member_ref::uuid from public.whatsapp_member_links
                     where phone_hash = ${hash} and member_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
     limit 1`);
  if (known) return true;
  if (digits || !search) return false;
  for (let after = "00000000-0000-0000-0000-000000000000"; ; ) {
    const rows = await db.service(null, (tx) => tx<{ id: string; phone: string | null }[]>`
      select id, private.decrypt_contact(phone_enc) as phone from public.users
       where phone_enc is not null and deleted_at is null and created_at <= ${at} and id > ${after} order by id limit ${BATCH}`);
    if (rows.some((r) => r.phone && search(r.phone) === hash)) return true;
    if (rows.length < BATCH) return false;
    after = rows.at(-1)!.id;
  }
}

/**
 * The no that counts for this number, or null. The answer of the account whose number it is decides; if there is
 * none, any no of an account the number was linked to. News and offers need both yeses. An account that is to be
 * deleted says no, whatever it answered before.
 */
export async function noOf(tx: Tx, hash: string, digits: string | undefined, setting: Setting): Promise<Answer | null> {
  const accounts = await accountsBehind(tx, hash, digits);
  if (!accounts.length) return null;
  const rows = await tx<Answer[]>`
    select distinct on (user_id) user_id, granted, wording_version, surface, at from public.consents
     where user_id = any(${accounts.map((a) => a.userId)}::uuid[]) and type = ${setting} order by user_id, seq desc`;
  const deciding = accounts.find((a) => a.owner);
  const going = deciding ? (deciding.deleting ? deciding : undefined) : accounts.find((a) => a.deleting);
  if (going) return { userId: going.userId, granted: false, wordingVersion: DELETION_WORDING, surface: "app", at: new Date(isoReq(going.deleting!)) };
  const owner = deciding?.userId;
  const own = rows.find((r) => r.userId === owner);
  const no = own ? (own.granted ? undefined : own) : rows.find((r) => !r.granted);
  return no ? { ...no, at: new Date(isoReq(no.at)) } : null;
}

/**
 * Did the person send this before they said no in the app? Then the no is their last word. A no they gave on
 * WhatsApp itself is not judged here: the gateway keeps the order of those (OptOutList.lift).
 */
export function saidBefore(said: Date, no: Answer): boolean {
  return no.surface !== "whatsapp" && !sentNoEarlier(said, no.at);
}

/**
 * The gateway's question before every message to a person (Sender.personSaysNo). A plain answer to what they
 * wrote after their no still goes: they asked. Nothing else does.
 */
export function personSaysNo(db: Db, hash: string, digits: string | undefined, kind: PersonKind, said: Said | null): Promise<boolean> {
  return db.service(null, async function personSaysNo(tx) {
    const answered = said && said.hash === hash ? said.at : null;
    for (const setting of kind === "wa_marketing" ? (["whatsapp_reminders", "marketing"] as const) : (["whatsapp_reminders"] as const)) {
      const no = await noOf(tx, hash, digits, setting);
      if (no && !(answered && !saidBefore(answered, no))) return true;
    }
    return false;
  });
}
