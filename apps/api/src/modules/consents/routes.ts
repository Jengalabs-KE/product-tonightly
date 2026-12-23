import type { ConsentType } from "@tonightly/contracts";
import type { z } from "zod";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { enqueueWhatsapp } from "../whatsapp/enqueue";
import { latestConsent, lockConsent, personalisationCopy, readConsent, syncPersonalisationCopy, toConsent, type Row } from "./switch";

export { latestConsent };

/**
 * Refuses (403 consent_needed) unless the person's latest answer for this consent is yes. Every
 * server use of contacts or location goes through a check like this (Kenya Data Protection Act 2019:
 * contacts and location need explicit consent), in the same transaction as the save. Location: `setPrivateNeeds` start points. Contacts:
 * no server route reads contacts yet; the first one must call this.
 */
export async function requireConsent(tx: Tx, userId: string, type: z.infer<typeof ConsentType>, ask: string): Promise<void> {
  const c = await latestConsent(tx, userId, type);
  if (!c?.granted) throw new ApiError(403, "consent_needed", ask);
}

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

/** Again, a few times, when the database broke a deadlock: a withdrawal must not fail. Nothing was written. */
async function retrying<T>(run: () => Promise<T>): Promise<T> {
  for (let left = 5; ; left--) {
    try {
      return await run();
    } catch (e) {
      if (left <= 0 || (e as { code?: string }).code !== "40P01") throw e;
    }
  }
}

export const consentHandlers: Handlers = {
  listConsents: handler("listConsents", async ({ deps, user }) => {
    const rows = await deps.db.asUser(user.userId, (tx) => tx<Row[]>`
      select distinct on (type) type, granted, wording_version, surface, at from public.consents
       where user_id = ${user.userId} order by type, at desc, created_at desc`);
    return { consents: rows.map(toConsent) };
  }),

  /**
   * Consents are proof (append-only). Withdrawing takes effect at once (Kenya Data Protection Act
   * 2019, s.32): sensitive_profile clears the sensitive profile and the diet and allergies saved in
   * your Plans (your other limits stay); location clears the start points saved in your Plans (the
   * area you picked stays) and your passed location checks; contacts deletes your friend matches;
   * personalisation deletes your taste profile and the list of places closest to it; notifications
   * deletes your push tokens; microphone deletes your waiting voice notes; whatsapp_reminders unlinks
   * your number and marketing takes back the WhatsApp marketing yes (both by a job for the gateway).
   */
  recordConsent: handler("recordConsent", async ({ deps, user, body }) => {
    const row = await retrying(() => deps.db.service(user.userId, async (tx) => {
      // Two answers in flight (a double tap, two devices) are taken one after the other, and never
      // alongside a save that needs this consent (latestConsent).
      await lockConsent(tx, user.userId, body.type);
      const [r] = await tx<Row[]>`
        insert into public.consents (user_id, type, granted, wording_version, surface)
        values (${user.userId}, ${body.type}, ${body.granted}, ${body.wordingVersion}, ${body.surface})
        returning type, granted, wording_version, surface, at`;
      // The latest answer is the one switch: the copy that ranking reads is written in this same
      // transaction, so a no (or a withdrawal) is in force on the very next request. It is set from
      // the latest stored answer (read after the lock), not from the row just inserted.
      if (body.type === "personalisation") {
        if (personalisationCopy(await readConsent(tx, user.userId, "personalisation"))) await syncPersonalisationCopy(tx, user.userId, true);
        else {
          // The list of places closest to their taste goes too. First, because it is cleared through the
          // profile, which is already marked off here (the answer above did that).
          await tx`select ranking.refresh_taste_neighbours(${user.userId}, 1)`;
          await tx`delete from public.taste_profiles where user_id = ${user.userId}`;
        }
      }
      if (!body.granted && body.type === "sensitive_profile") {
        await tx`delete from public.user_sensitive where user_id = ${user.userId}`;
        await tx`update public.plan_private_needs set diet = null, allergies = null, updated_at = now()
                  where user_id = ${user.userId} and (cardinality(diet) > 0 or cardinality(allergies) > 0)`;
      }
      if (!body.granted && body.type === "contacts") {
        await tx`delete from public.contact_matches where user_id = ${user.userId}`;
      }
      if (!body.granted && body.type === "location") {
        await tx`update public.plan_private_needs set start_point = null, updated_at = now()
                  where user_id = ${user.userId} and start_point is not null`;
        await tx`delete from public.take_location_checks where user_id = ${user.userId}`;
      }
      if (!body.granted && body.type === "notifications") {
        await tx`delete from public.devices where user_id = ${user.userId}`;
      }
      if (!body.granted && body.type === "microphone") await dropVoiceNotes(tx, user.userId);
      // The gateway keeps the number and its own yes, so it is told in this same transaction.
      if (!body.granted && (body.type === "whatsapp_reminders" || body.type === "marketing")) {
        await enqueueWhatsapp(tx, { name: body.type === "marketing" ? "marketing_off" : "contact_off", userId: user.userId, noticeVersion: body.wordingVersion });
      }
      return r!;
    }));
    return { consent: toConsent(row) };
  }),
};
