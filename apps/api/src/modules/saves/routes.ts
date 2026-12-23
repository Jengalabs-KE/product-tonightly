import { readLink } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { adultIds, hideAdultTarget, saidUnder18 } from "../../lib/age";
import { isoReq, type Tx } from "../../lib/db";
import { bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";

interface Row {
  id: string;
  placeId: string | null;
  eventId: string | null;
  collectionId: string | null;
  activityId: string | null;
  folder: string | null;
  sourceLink: string | null;
  createdAt: Date;
}
const SAVE_COLS = "id, place_id, event_id, collection_id, activity_id, folder, source_link, created_at";
const toSave = (r: Row) => ({ ...r, createdAt: isoReq(r.createdAt) });

/** A place that is for going out. Everyday places (a pharmacy, a bank) are not saved from a link. */
async function goingOut(tx: Tx, placeId: string): Promise<boolean> {
  const [r] = await tx<{ ok: boolean }[]>`
    select private.is_going_out(category, subcategory) as ok from public.places where id = ${placeId}::uuid`;
  return !!r?.ok;
}

async function liveTarget(tx: Tx, placeId?: string, eventId?: string): Promise<boolean> {
  const [r] = placeId
    ? await tx<{ ok: boolean }[]>`select private.place_is_live(${placeId}::uuid) as ok`
    : await tx<{ ok: boolean }[]>`select private.event_is_live(${eventId!}::uuid) as ok`;
  return !!r?.ok;
}

/**
 * Which of these things to do are listed now. The rule (private.activity_is_listed) is the service
 * connection's to call, so it is asked there; the saves themselves are still read as the person.
 */
async function listedActivities(db: Deps["db"], ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db.service(null, (tx) => tx<{ id: string }[]>`
    select id from unnest(${ids}::uuid[]) as t(id) where private.activity_is_listed(t.id)`);
  return new Set(rows.map((r) => r.id));
}

/** Saves are the person's own rows; read and written as them, under their own policy. */
export const saveHandlers: Handlers = {
  listSaves: handler("listSaves", async ({ deps, user, query }) => {
    const rows = await deps.db.asUser(user.userId, (tx) =>
      // A hidden or removed place or event is left out; the row stays, so it returns if relisted.
      tx.unsafe(
        `select ${SAVE_COLS} from public.saves where user_id = $1
            and (place_id is null or private.place_is_live(place_id)) and (event_id is null or private.event_is_live(event_id))
          order by created_at desc limit 500`,
        [user.userId],
      ) as unknown as Promise<Row[]>,
    );
    // The same for a thing to do that is no longer listed. Only rows the app can open are sent: an app
    // from before things to do would show one as an event with no ID, so it gets them only when it asks.
    const listed = await listedActivities(deps.db, query.things ? rows.flatMap((r) => (r.activityId ? [r.activityId] : [])) : []);
    // Someone who said they are under 18 is not shown the 18+ ones. The rows stay, as above.
    const adult = await deps.db.service(user.userId, async (tx) =>
      (await saidUnder18(tx, user.userId)) ? adultIds(tx, rows.map((r) => (r.placeId ?? r.eventId ?? r.activityId)!).filter(Boolean)) : new Set<string>());
    return { saves: rows.filter((r) => !adult.has((r.placeId ?? r.eventId ?? r.activityId)!)).filter((r) => r.placeId || r.eventId || (r.activityId && listed.has(r.activityId))).map(toSave) };
  }),

  createSave: handler("createSave", async ({ deps, user, body }) => {
    if (body.activityId && !(await listedActivities(deps.db, [body.activityId])).size) {
      throw notFound("That thing to do isn't listed.");
    }
    await hideAdultTarget(deps, user.userId, body);
    const row = await deps.db.asUser(user.userId, async (tx) => {
      if (!body.activityId && !(await liveTarget(tx, body.placeId, body.eventId))) throw notFound("That place or event isn't listed.");
      // The link is kept as a note only. It is cleaned here again and never fetched.
      let sourceLink: string | null = null;
      if (body.sourceLink) {
        const read = readLink(body.sourceLink);
        if (!read.ok) throw bad(read.message);
        if (!(await goingOut(tx, body.placeId!))) throw bad("Pick a place for going out.");
        sourceLink = read.link;
      }
      const target = body.placeId ? "place_id" : body.eventId ? "event_id" : "activity_id";
      const conflictCols = `(user_id, ${target}) where ${target} is not null`;
      const [r] = (await tx.unsafe(
        `insert into public.saves (user_id, place_id, event_id, folder, source_link, activity_id) values ($1, $2, $3, $4, $5, $6)
         on conflict ${conflictCols} do update set folder = coalesce(excluded.folder, public.saves.folder),
           source_link = coalesce(excluded.source_link, public.saves.source_link), updated_at = now()
         returning ${SAVE_COLS}`,
        [user.userId, body.placeId ?? null, body.eventId ?? null, body.folder ?? null, sourceLink, body.activityId ?? null],
      )) as unknown as Row[];
      return r!;
    });
    return { save: toSave(row) };
  }),

  deleteSave: handler("deleteSave", async ({ deps, user, params }) => {
    const rows = await deps.db.asUser(user.userId, (tx) => tx`
      delete from public.saves where id = ${params.saveId} and user_id = ${user.userId} returning id`);
    if (rows.length === 0) throw notFound("No such save.");
    return { ok: true as const };
  }),
};
