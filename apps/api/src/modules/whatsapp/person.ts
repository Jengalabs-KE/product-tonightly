import { type Db, isoReq, type Tx } from "../../lib/db";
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
 * for the first. `digits`: the number itself, from the gateway's vault.
 */
export async function accountsBehind(tx: Tx, hash: string, digits: string | undefined): Promise<{ userId: string; owner: boolean }[]> {
  return tx<{ userId: string; owner: boolean }[]>`
    with own as (select private.user_by_phone(${digits ? `+${digits}` : null}) as id)
    select u.id as user_id, u.id is not distinct from (select id from own) as owner from public.users u
     where u.deleted_at is null
       and u.id in (select id from own
                    union select user_id from public.whatsapp_contacts where phone_hash = ${hash}
                    union select member_ref::uuid from public.whatsapp_member_links
                     where phone_hash = ${hash} and member_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
     order by u.id`;
}

/**
 * The no that counts for this number, or null. The answer of the account whose number it is decides; if there is
 * none, any no of an account the number was linked to. News and offers need both yeses.
 */
export async function noOf(tx: Tx, hash: string, digits: string | undefined, setting: Setting): Promise<Answer | null> {
  const accounts = await accountsBehind(tx, hash, digits);
  if (!accounts.length) return null;
  const rows = await tx<Answer[]>`
    select distinct on (user_id) user_id, granted, wording_version, surface, at from public.consents
     where user_id = any(${accounts.map((a) => a.userId)}::uuid[]) and type = ${setting} order by user_id, seq desc`;
  const owner = accounts.find((a) => a.owner)?.userId;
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
