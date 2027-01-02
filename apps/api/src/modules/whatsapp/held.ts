import type { Deps } from "../../deps";
import { isoReq, type Tx } from "../../lib/db";
import type { Row } from "../consents/switch";
import type { PhoneHasher } from "./lib";
import { stopWaits, waitingForgets } from "./waits";

/**
 * What the app says about WhatsApp for an account: its own stored answer, corrected by what the gateway holds for
 * the account's own number. The list of consents and the WhatsApp page both read it here, so they agree.
 */

/** The gateway knows a number by a keyed hash; the key is a setting of WhatsApp. Without it only stored answers are told. */
const hashers = new WeakMap<Deps, PhoneHasher>();
export const knowNumbers = (deps: Deps, hasher: PhoneHasher): void => void hashers.set(deps, hasher);
export const knowsNumbers = (deps: Deps): boolean => hashers.has(deps);

/** The apps send the wording back with a later no; the contract takes only these letters. */
const wording = (v: string) => (/^[a-z0-9_.-]{1,40}$/.test(v) ? v : "wa-chat-v1");

/**
 * - A stored no stays a no.
 * - A STOP on WhatsApp, also one that came in and is still to be handled, is a no, whatever was said in the app since:
 *   nothing is sent until they send START.
 * - No stored answer: a yes they gave in a chat on WhatsApp is told, while messages go by it. No other yes is.
 */
export async function whatsappAnswer(tx: Tx, deps: Deps, userId: string, stored: Row | null): Promise<Row | null> {
  const hasher = hashers.get(deps);
  if (!hasher || stored?.granted === false) return stored;
  const [u] = await tx<{ phone: string | null }[]>`select private.wa_user_phone(${userId}) as phone`;
  if (!u?.phone) return stored;
  const hash = hasher.hash(u.phone);
  const [out] = await tx<{ since: Date }[]>`select since from public.whatsapp_optouts where phone_hash = ${hash}`;
  const stop = out ? new Date(isoReq(out.since)) : await stopWaits(tx, hash);
  if (stop) return { type: "whatsapp_reminders", granted: false, wordingVersion: "wa-stop-v1", surface: "whatsapp", at: stop };
  if (stored) return stored;
  const [chat] = await tx<{ granted: boolean; source: string; noticeVersion: string; at: Date }[]>`
    select l.granted, l.source, l.notice_version, l.at from public.whatsapp_consent_log l
     where l.phone_hash = ${hash} and l.kind = 'wa_plan_updates'
       and exists (select 1 from public.whatsapp_contacts c where c.phone_hash = l.phone_hash and c.phone_enc is not null
                                                              and (c.user_id is null or c.user_id = ${userId}))
     order by l.seq desc limit 1`;
  if (!chat?.granted || chat.source !== "whatsapp_reply") return null;
  // It was said by an account that is gone: the gateway is still to forget it.
  if ((await waitingForgets(tx, hash, u.phone.replace(/\D/g, ""))).length) return null;
  return { type: "whatsapp_reminders", granted: true, wordingVersion: wording(chat.noticeVersion), surface: "whatsapp", at: chat.at };
}
