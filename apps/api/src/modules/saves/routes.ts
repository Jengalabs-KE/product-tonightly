import { isoReq, type Tx } from "../../lib/db";
import { notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";

interface Row {
  id: string;
  placeId: string | null;
  eventId: string | null;
  collectionId: string | null;
  folder: string | null;
  createdAt: Date;
}
const SAVE_COLS = "id, place_id, event_id, collection_id, folder, created_at";
const toSave = (r: Row) => ({ ...r, createdAt: isoReq(r.createdAt) });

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
      const conflictCols = body.placeId ? "(user_id, place_id) where place_id is not null" : "(user_id, event_id) where event_id is not null";
      const [r] = (await tx.unsafe(
        `insert into public.saves (user_id, place_id, event_id, folder) values ($1, $2, $3, $4)
         on conflict ${conflictCols} do update set folder = coalesce(excluded.folder, public.saves.folder), updated_at = now()
         returning ${SAVE_COLS}`,
        [user.userId, body.placeId ?? null, body.eventId ?? null, body.folder ?? null],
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
