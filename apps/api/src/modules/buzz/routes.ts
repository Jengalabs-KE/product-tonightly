import { notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { eventFlags } from "./map";
import { buzzForSheet } from "./read";

/**
 * Why it's buzzing (pui41): the label and the sheet of sources for one place or event. The item is read
 * as the caller (signed out: anon), so one that is not live answers "not listed" like the detail routes.
 * No sign-in changes the answer: buzz is the same for everyone and never personal.
 */
export const buzzHandlers: Handlers = {
  getPlaceBuzz: handler("getPlaceBuzz", async ({ deps, auth, params }) => {
    const [p] = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<{ id: string }[]>`
      select p.id from public.places p where p.id = ${params.placeId}`);
    if (!p) throw notFound("That place isn't listed.");
    // A place has no sold-out, cancelled or not-re-checked warning; its label is as the database gives it.
    return buzzForSheet(deps, "place", params.placeId, []);
  }),

  getEventBuzz: handler("getEventBuzz", async ({ deps, auth, params }) => {
    const [e] = await deps.db.asCaller(auth?.userId ?? null, (tx) => tx<{ status: string; startsAt: Date; lastChecked: Date | null }[]>`
      select e.status, e.starts_at, e.last_checked from public.events e where e.id = ${params.eventId}`);
    if (!e) throw notFound("That event isn't listed.");
    return buzzForSheet(deps, "event", params.eventId, eventFlags(e, new Date()));
  }),
};
