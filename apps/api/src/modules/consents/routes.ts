import type { z } from "zod";
import type { Consent, ConsentType } from "@tonightly/contracts";
import { isoReq, type Tx } from "../../lib/db";
import { handler, type Handlers } from "../../lib/http";
import { personalisationCopy, syncPersonalisationCopy } from "./switch";

type ConsentT = z.infer<typeof Consent>;
type ConsentTypeT = z.infer<typeof ConsentType>;

interface Row {
  type: ConsentTypeT;
  granted: boolean;
  wordingVersion: string;
  surface: string;
  at: Date;
}
const toConsent = (r: Row): ConsentT => ({ ...r, at: isoReq(r.at) });

/** The person's latest answer for one consent, or null if they never answered. */
export async function latestConsent(tx: Tx, userId: string, type: ConsentTypeT): Promise<ConsentT | null> {
  const [r] = await tx<Row[]>`
    select type, granted, wording_version, surface, at from public.consents
     where user_id = ${userId} and type = ${type} order by at desc, created_at desc limit 1`;
  return r ? toConsent(r) : null;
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
   * 2019, s.32): sensitive_profile clears the sensitive profile; location clears the start points
   * saved in your Plans (the area you picked stays).
   */
  recordConsent: handler("recordConsent", async ({ deps, user, body }) => {
    const row = await deps.db.service(user.userId, async (tx) => {
      const [r] = await tx<Row[]>`
        insert into public.consents (user_id, type, granted, wording_version, surface)
        values (${user.userId}, ${body.type}, ${body.granted}, ${body.wordingVersion}, ${body.surface})
        returning type, granted, wording_version, surface, at`;
      // The latest answer is the one switch: the copy that ranking reads is written in this same
      // transaction, so a no (or a withdrawal) is in force on the very next request.
      if (body.type === "personalisation") {
        await syncPersonalisationCopy(tx, user.userId, personalisationCopy(r));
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
