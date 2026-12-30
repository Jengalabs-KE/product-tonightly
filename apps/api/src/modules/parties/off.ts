/**
 * PARTIES off (packages/contracts/src/parties-switch.ts): the API acts as if parties did not exist.
 *
 * - Every address under /parties answers the same 404 as an address we never had, before sign-in, limits
 *   or the database. A party route added later is covered too.
 * - A party is a Plan of kind `party`, so the plan routes would open its host's own party as an ordinary
 *   plan, or call it off with no guest told. While parties are off, a party's ID is no plan. Plans are
 *   answered as before.
 *
 * PARTIES on: a host can't leave a party as if it were a plan (`removeMember` in plans/routes.ts).
 */
import type { Hono } from "hono";
import type { Config } from "../../config";
import type { Deps } from "../../deps";
import { ApiError, notFound } from "../../lib/errors";

/** Off unless the setting says on. A test's bare deps have no config: off. */
export const partiesAreOn = (deps: { config?: Pick<Config, "parties"> }): boolean => deps.config?.parties === true;

/** What a plan route says when it is asked to end a party. */
export const CALL_OFF_ON_ITS_PAGE = "This is a party. Call it off on the party's own page. It says who gets a notice.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function partiesOffGate(app: Hono, deps: Deps): void {
  if (partiesAreOn(deps)) return;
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
