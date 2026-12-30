/**
 * PARTIES off (packages/contracts/src/parties-switch.ts): the API acts as if parties did not exist.
 *
 * - Every address under /parties answers the same 404 as an address we never had, before sign-in, limits
 *   or the database. A party route added later is covered too.
 * - A party is a Plan of kind `party`, so the plan routes would open its host's own party as an ordinary
 *   plan, or call it off with no guest told. While parties are off, a party's ID is no plan. Plans are
 *   answered as before.
 *
 * PARTIES on: a host can't leave a party as if it were a plan (`partyNotLeft`).
 */
import type { Hono } from "hono";
import type { Config } from "../../config";
import type { Deps } from "../../deps";
import { ApiError, notFound } from "../../lib/errors";

/** Off unless the setting says on. A test's bare deps have no config: off. */
export const partiesAreOn = (deps: { config?: Pick<Config, "parties"> }): boolean => deps.config?.parties === true;

/** What a plan route says when it is asked to end a party. */
export const CALL_OFF_ON_ITS_PAGE = "This is a party. Call it off on the party's own page, so your guests are told.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Leaving a plan with nobody else in it calls it off, and tells `plan_members` only. A party's guests are not
 * in that table, so its host would end it with no guest told. A party ends one way: `cancelParty`.
 */
function partyNotLeft(app: Hono, deps: Deps): void {
  app.use("/plans/:planId/members/:userId", async (c, next) => {
    const { planId, userId } = c.req.param();
    if (c.req.method === "DELETE" && UUID.test(planId) && UUID.test(userId) && c.req.header("authorization")) {
      const [party] = await deps.db.service(null, (tx) => tx`
        select 1 from public.plans where id = ${planId} and kind = 'party' and organiser_id = ${userId}`);
      if (party) throw new ApiError(409, "conflict", CALL_OFF_ON_ITS_PAGE);
    }
    await next();
  });
}

export function partiesOffGate(app: Hono, deps: Deps): void {
  if (partiesAreOn(deps)) return partyNotLeft(app, deps);
  // "/parties/*" matches "/parties" too.
  app.use("/parties/*", async () => {
    throw new ApiError(404, "not_found", "No such endpoint.");
  });
  app.use("/plans/:planId/*", async (c, next) => {
    const id = c.req.param("planId");
    // Signed out, the route itself answers 401, as for a plan.
    if (UUID.test(id) && c.req.header("authorization")) {
      const [party] = await deps.db.service(null, (tx) => tx`select 1 from public.plans where id = ${id} and kind = 'party'`);
      if (party) throw notFound("No such Plan.");
    }
    await next();
  });
}
