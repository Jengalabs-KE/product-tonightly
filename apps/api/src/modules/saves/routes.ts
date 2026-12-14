import { readLink } from "@tonightly/contracts";
import { isoReq, type Tx } from "../../lib/db";
import { bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";

interface Row {
  id: string;
  placeId: string | null;
  eventId: string | null;
  collectionId: string | null;
  folder: string | null;
  sourceLink: string | null;
  createdAt: Date;
}
const SAVE_COLS = "id, place_id, event_id, collection_id, folder, source_link, created_at";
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

/** Saves are the person's own rows; read and written as them, under their own policy. */
export const saveHandlers: Handlers = {
  listSaves: handler("listSaves", async ({ deps, user }) => {
    const rows = await deps.db.asUser(user.userId, (tx) =>
      // A hidden or removed place or event is left out; the row stays, so it returns if relisted.
      tx.unsafe(
        `select ${SAVE_COLS} from public.saves where user_id = $1
            and (place_id is null or private.place_is_live(place_id)) and (event_id is null or private.event_is_live(event_id))
          order by created_at desc limit 500`,
        [user.userId],
      ) as unknown as Promise<Row[]>,
    );
    return { saves: rows.map(toSave) };
  }),

  createSave: handler("createSave", async ({ deps, user, body }) => {
    const row = await deps.db.asUser(user.userId, async (tx) => {
      if (!(await liveTarget(tx, body.placeId, body.eventId))) throw notFound("That place or event isn't listed.");
      // The link is kept as a note only. It is cleaned here again and never fetched.
      let sourceLink: string | null = null;
      if (body.sourceLink) {
        const read = readLink(body.sourceLink);
        if (!read.ok) throw bad(read.message);
        if (!(await goingOut(tx, body.placeId!))) throw bad("Pick a place for going out.");
        sourceLink = read.link;
      }
      const conflictCols = body.placeId ? "(user_id, place_id) where place_id is not null" : "(user_id, event_id) where event_id is not null";
      const [r] = (await tx.unsafe(
        `insert into public.saves (user_id, place_id, event_id, folder, source_link) values ($1, $2, $3, $4, $5)
         on conflict ${conflictCols} do update set folder = coalesce(excluded.folder, public.saves.folder),
           source_link = coalesce(excluded.source_link, public.saves.source_link), updated_at = now()
         returning ${SAVE_COLS}`,
        [user.userId, body.placeId ?? null, body.eventId ?? null, body.folder ?? null, sourceLink],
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
