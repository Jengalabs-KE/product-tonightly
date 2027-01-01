import type { ConsentType } from "@tonightly/contracts";
import type { z } from "zod";
import type { Tx } from "../../lib/db";
import { tellWhatsapp } from "../whatsapp/enqueue";

type ConsentTypeT = z.infer<typeof ConsentType>;

/** Upload links for voice notes work for 2 hours (ask/voice.ts); a few minutes more, to be sure. */
const VOICE_LINK_LIFE = "2 hours 5 minutes";

/**
 * Queues every waiting voice note of one person for deletion: now, and once more when its upload link
 * has run out, because a phone may still be sending it. The worker's file queue deletes them.
 */
async function dropVoiceNotes(tx: Tx, userId: string): Promise<void> {
  await tx`
    with gone as (delete from public.ask_voice_uploads where user_id = ${userId} returning path)
    insert into public.storage_deletions (path, from_table, reason, not_before)
    select g.path, 'take_drafts', 'microphone withdrawn', t.at
      from gone g cross join (values (null::timestamptz), (now() + ${VOICE_LINK_LIFE}::interval)) t (at)`;
  // The draft's words stay; its recording goes (a trigger queues the file).
  await tx`update public.take_drafts set audio_path = null, updated_at = now() where author_id = ${userId} and audio_path is not null`;
}

/**
 * Removes what one consent let us keep. Only for a person whose latest answer is a no, with that
 * consent's lock held (`lockConsent`), in the transaction that saw or wrote the no. Used for a
 * withdrawal (`recordConsent`) and for the one-time clean-up of older ones (`cleanup.ts`).
 */
export async function clearAfterNo(tx: Tx, userId: string, type: ConsentTypeT, noticeVersion: string): Promise<void> {
  switch (type) {
    case "personalisation":
      // The list of places closest to their taste goes too. First, because it is cleared through the
      // profile, which is already marked off here (the answer did that).
      await tx`select ranking.refresh_taste_neighbours(${userId}, 1)`;
      await tx`delete from public.taste_profiles where user_id = ${userId}`;
      return;
    case "sensitive_profile":
      await tx`delete from public.user_sensitive where user_id = ${userId}`;
      await tx`update public.plan_private_needs set diet = null, allergies = null, updated_at = now()
                where user_id = ${userId} and (cardinality(diet) > 0 or cardinality(allergies) > 0)`;
      return;
    case "contacts":
      await tx`delete from public.contact_matches where user_id = ${userId}`;
      return;
    case "location":
      await tx`update public.plan_private_needs set start_point = null, updated_at = now()
                where user_id = ${userId} and start_point is not null`;
      await tx`delete from public.take_location_checks where user_id = ${userId}`;
      return;
    case "notifications":
      await tx`delete from public.devices where user_id = ${userId}`;
      return;
    case "microphone":
      return dropVoiceNotes(tx, userId);
    // The gateway keeps the number and its own yes, so it is told in this same transaction (where WhatsApp was ever on).
    case "whatsapp_reminders":
      return tellWhatsapp(tx, { name: "contact_off", userId, noticeVersion });
    case "marketing":
      return tellWhatsapp(tx, { name: "marketing_off", userId, noticeVersion });
    default:
  }
}
