import { hideAdultTarget } from "../../lib/age";
import { notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { eventFlags } from "./map";
import { buzzForSheet } from "./read";

/**
 * Why it's buzzing (pui41): the label and the sheet of sources for one place or event. The item is read
 * as the caller (signed out: anon), so one that is not live answers "not listed" like the detail routes.
 * Buzz is the same for everyone and never personal; an 18+ one is not opened for someone who said they are under 18.
 */
export const buzzHandlers: Handlers = {
  getPlaceBuzz: handler("getPlaceBuzz", async ({ deps, auth, params, c }) => {
    const [p] = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<{ id: string }[]>`
      select p.id from public.places p where p.id = ${params.placeId}`);
    if (!p) throw notFound("That place isn't listed.");
    await hideAdultTarget(deps, auth?.userId, params, c);
    // A place has no sold-out, cancelled or not-re-checked warning; its label is as the database gives it.
    return buzzForSheet(deps, "place", params.placeId, []);
  }),

  getEventBuzz: handler("getEventBuzz", async ({ deps, auth, params, c }) => {
    const [e] = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<{ status: string; startsAt: Date; lastChecked: Date | null }[]>`
      select e.status, e.starts_at, e.last_checked from public.events e where e.id = ${params.eventId}`);
    if (!e) throw notFound("That event isn't listed.");
    await hideAdultTarget(deps, auth?.userId, params, c);
    return buzzForSheet(deps, "event", params.eventId, eventFlags(e, new Date()));
  }),
};
