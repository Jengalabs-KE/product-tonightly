import type { ConsentType } from "@tonightly/contracts";
import type { z } from "zod";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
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

/** The consents whose values are also kept per Plan (plan_private_needs): the start point, and diet and allergies. */
const KEPT_IN_PLANS: readonly string[] = ["location", "sensitive_profile"];

class PlanAppeared extends Error {}

/**
 * Runs a withdrawal that clears values kept in Plans. Saving any limit for a Plan (putNeeds) writes
 * the whole row back, with the values it read before, under the Plan's row lock. So the withdrawal
 * takes that lock first, for every Plan that holds a value. The order is the one a save uses (the
 * Plan, then the consent). A Plan that got its first value while we waited is not locked yet: start again.
 */
async function withPlansHeld(tx: Tx, userId: string, type: string): Promise<void> {
  const holding = () => tx<{ planId: string }[]>`
    select plan_id from public.plan_private_needs
     where user_id = ${userId}
       and case when ${type} = 'location' then start_point is not null
                else cardinality(diet) > 0 or cardinality(allergies) > 0 end`;
  const held = (await holding()).map((r) => r.planId);
  if (held.length) await tx`select id from public.plans where id = any(${held}::uuid[]) order by id for no key update`;
  await lockConsent(tx, userId, type as z.infer<typeof ConsentType>);
  if ((await holding()).some((r) => !held.includes(r.planId))) throw new PlanAppeared();
}

/** Again, a few times, when a Plan appeared meanwhile or the database broke a deadlock. Nothing was written. */
async function retrying<T>(run: () => Promise<T>): Promise<T> {
  for (let left = 5; ; left--) {
    try {
      return await run();
    } catch (e) {
      if (left <= 0 || !(e instanceof PlanAppeared || (e as { code?: string }).code === "40P01")) throw e;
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
   * area you picked stays) and your passed location checks; contacts deletes your friend matches.
   */
  recordConsent: handler("recordConsent", async ({ deps, user, body }) => {
    const row = await retrying(() => deps.db.service(user.userId, async (tx) => {
      // Two answers in flight (a double tap, two devices) are taken one after the other, and never
      // alongside a save that needs this consent (latestConsent).
      if (!body.granted && KEPT_IN_PLANS.includes(body.type)) await withPlansHeld(tx, user.userId, body.type);
      else await lockConsent(tx, user.userId, body.type);
      const [r] = await tx<Row[]>`
        insert into public.consents (user_id, type, granted, wording_version, surface)
        values (${user.userId}, ${body.type}, ${body.granted}, ${body.wordingVersion}, ${body.surface})
        returning type, granted, wording_version, surface, at`;
      // The latest answer is the one switch: the copy that ranking reads is written in this same
      // transaction, so a no (or a withdrawal) is in force on the very next request. It is set from
      // the latest stored answer (read after the lock), not from the row just inserted.
      if (body.type === "personalisation") {
        await syncPersonalisationCopy(tx, user.userId, personalisationCopy(await readConsent(tx, user.userId, "personalisation")));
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
      return r!;
    }));
    return { consent: toConsent(row) };
  }),
};
