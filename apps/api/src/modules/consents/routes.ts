import { handler, type Handlers } from "../../lib/http";
import { latestConsent, lockPersonalisation, personalisationCopy, syncPersonalisationCopy, toConsent, type Row } from "./switch";

export { latestConsent };

export const consentHandlers: Handlers = {
  listConsents: handler("listConsents", async ({ deps, user }) => {
    const rows = await deps.db.asUser(user.userId, (tx) => tx<Row[]>`
      select distinct on (type) type, granted, wording_version, surface, at from public.consents
       where user_id = ${user.userId} order by type, at desc, created_at desc`);
    return { consents: rows.map(toConsent) };
  }),

  /**
   * Consents are proof (append-only). Withdrawing takes effect at once (Kenya Data Protection Act
   * 2019, s.32): sensitive_profile clears the sensitive profile; location clears the start points
   * saved in your Plans (the area you picked stays).
   */
  recordConsent: handler("recordConsent", async ({ deps, user, body }) => {
    const row = await deps.db.service(user.userId, async (tx) => {
      // Two answers in flight (a double tap, two devices) are taken one after the other.
      if (body.type === "personalisation") await lockPersonalisation(tx, user.userId);
      const [r] = await tx<Row[]>`
        insert into public.consents (user_id, type, granted, wording_version, surface)
        values (${user.userId}, ${body.type}, ${body.granted}, ${body.wordingVersion}, ${body.surface})
        returning type, granted, wording_version, surface, at`;
      // The latest answer is the one switch: the copy that ranking reads is written in this same
      // transaction, so a no (or a withdrawal) is in force on the very next request. It is set from
      // the latest stored answer (read after the lock), not from the row just inserted.
      if (body.type === "personalisation") {
        await syncPersonalisationCopy(tx, user.userId, personalisationCopy(await latestConsent(tx, user.userId, "personalisation")));
      }
      if (!body.granted && body.type === "sensitive_profile") {
        await tx`delete from public.user_sensitive where user_id = ${user.userId}`;
      }
      if (!body.granted && body.type === "location") {
        await tx`update public.plan_private_needs set start_point = null, updated_at = now()
                  where user_id = ${user.userId} and start_point is not null`;
      }
      return r!;
    });
    return { consent: toConsent(row) };
  }),
};
