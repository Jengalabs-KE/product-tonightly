import type { Tx } from "../../lib/db";
import { clearAfterNo } from "./clear";
import { lockConsent, readConsent } from "./switch";

/** The wording and the place of a no that was given by asking to delete the account. */
export const DELETION_WORDING = "account-delete-v1";
const DELETION_SURFACE = "account-deletion";

/**
 * Asking to delete the account is a no to WhatsApp, saved as one. So it outlives the request: a deletion that is
 * taken back leaves WhatsApp off, until the person turns it on again. Call it first in the transaction (the
 * consent's lock comes before the account's row, as in every answer). Every request is a new no, also the second one
 * in a row: a START they sent before it is older than their last word.
 *
 * `since`: when the request that is taken back now was made. A yes they gave after it (a START on WhatsApp) counts.
 */
export async function noByDeletion(tx: Tx, userId: string, since: Date | null = null): Promise<void> {
  await lockConsent(tx, userId, "whatsapp_reminders");
  const latest = await readConsent(tx, userId, "whatsapp_reminders");
  if (since && latest && (!latest.granted || new Date(latest.at) >= since)) return;
  const [u] = await tx<{ hasPhone: boolean }[]>`select phone_enc is not null as has_phone from public.users where id = ${userId}`;
  // Without a number, and without an answer, there is nothing a no could be about.
  if (!u || (!latest && !u.hasPhone)) return;
  await tx`insert into public.consents (user_id, type, granted, wording_version, surface)
           values (${userId}, 'whatsapp_reminders', false, ${DELETION_WORDING}, ${DELETION_SURFACE})`;
  await clearAfterNo(tx, userId, "whatsapp_reminders", DELETION_WORDING);
}
