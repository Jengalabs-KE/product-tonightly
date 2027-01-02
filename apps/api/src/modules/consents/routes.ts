import type { ConsentType } from "@tonightly/contracts";
import type { z } from "zod";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { tellWhatsapp } from "../whatsapp/enqueue";
import { knowsNumbers, whatsappAnswer } from "../whatsapp/held";
import { clearAfterNo } from "./clear";
import { retrying } from "./retry";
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

export const consentHandlers: Handlers = {
  /**
   * The latest answer for each consent. The line for WhatsApp says what happens: a STOP on WhatsApp is a no, and a
   * yes given in a chat there, before any answer in the app, is a yes (whatsapp/held.ts).
   */
  listConsents: handler("listConsents", async ({ deps, user }) => {
    const rows = await deps.db.asUser(user.userId, (tx) => tx<Row[]>`
      select distinct on (type) type, granted, wording_version, surface, at from public.consents
       where user_id = ${user.userId} order by type, seq desc`);
    if (!knowsNumbers(deps)) return { consents: rows.map(toConsent) };
    const stored = rows.find((r) => r.type === "whatsapp_reminders") ?? null;
    const now = await deps.db.service(user.userId, (tx) => whatsappAnswer(tx, deps, user.userId, stored));
    return { consents: [...rows.filter((r) => r !== stored), ...(now ? [now] : [])].map(toConsent) };
  }),

  /**
   * The person's last word counts: with `lastKnownAt` a yes is refused when a no it did not know of is the latest answer.
   *
   * Consents are proof (append-only). Withdrawing takes effect at once (Kenya Data Protection Act
   * 2019, s.32): sensitive_profile clears the sensitive profile and the diet and allergies saved in
   * your Plans (your other limits stay); location clears the start points saved in your Plans (the
   * area you picked stays) and your passed location checks; contacts deletes your friend matches;
   * personalisation deletes your taste profile and the list of places closest to it; notifications
   * deletes your push tokens; microphone deletes your waiting voice notes; whatsapp_reminders unlinks
   * your number and marketing takes back the WhatsApp marketing yes (both by a job for the gateway;
   * turned on again, a job brings back what was there).
   */
  recordConsent: handler("recordConsent", async ({ deps, user, body }) => {
    const row = await retrying(() => deps.db.service(user.userId, async (tx) => {
      // Two answers in flight (a double tap, two devices) are taken one after the other, and never
      // alongside a save that needs this consent (latestConsent).
      await lockConsent(tx, user.userId, body.type);
      const onWhatsapp = body.type === "whatsapp_reminders" || body.type === "marketing";
      const before = body.granted && (onWhatsapp || body.lastKnownAt !== undefined) ? await readConsent(tx, user.userId, body.type) : null;
      // A yes that was still on its way when the person said no on another device. Only here are the two in order. The no
      // must be the very answer the client knew: a clock can step back, so "older" cannot be read from the times.
      if (body.lastKnownAt !== undefined && before?.granted === false && (body.lastKnownAt === null || Date.parse(before.at) !== Date.parse(body.lastKnownAt))) {
        throw new ApiError(409, "answered_since", "You said no to this in the meantime, so that no stands. To change it, answer again.");
      }
      const [r] = await tx<Row[]>`
        insert into public.consents (user_id, type, granted, wording_version, surface)
        values (${user.userId}, ${body.type}, ${body.granted}, ${body.wordingVersion}, ${body.surface})
        returning type, granted, wording_version, surface, at`;
      // The latest answer is the one switch: the copy that ranking reads is written in this same
      // transaction, so a no (or a withdrawal) is in force on the very next request. It is set from
      // the latest stored answer (read after the lock), not from the row just inserted.
      if (body.type === "personalisation") {
        if (personalisationCopy(await readConsent(tx, user.userId, "personalisation"))) await syncPersonalisationCopy(tx, user.userId, true);
        else await clearAfterNo(tx, user.userId, "personalisation", body.wordingVersion);
      } else if (!body.granted) {
        await clearAfterNo(tx, user.userId, body.type, body.wordingVersion);
      }
      // On again after a no: the job links the number, and takes the marketing yes, that were there before.
      if (onWhatsapp && before?.granted === false) {
        await tellWhatsapp(tx, { name: "contact_again", userId: user.userId, noticeVersion: body.wordingVersion });
      }
      return r!;
    }));
    return { consent: toConsent(row) };
  }),
};
