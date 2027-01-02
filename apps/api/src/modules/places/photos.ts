/**
 * Place photos (ps204): the list the place detail returns, and the venue's own add and remove.
 * The rules are in photo-list.ts (pure); this file reads the rows and signs the links.
 */
import type { Deps } from "../../deps";
import { isoReq, type Tx } from "../../lib/db";
import { bad, conflict, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { imageExt, readSignerFor, signedRead, VENUE_PHOTO_BUCKET, venuePhotoUploadLink } from "../system/uploads";
import { creditFor, PLACE_PHOTO_CAP, placePhotoList, signPhotoList, TAKE_PHOTO_MAX_AGE_DAYS, type PlacePhotoOut, type TakePhotoRow, type VenuePhotoRow } from "./photo-list";

/** Live venue photos a place may hold at once. */
export const VENUE_PHOTOS_PER_PLACE = 30;

/** "<place id>/<random id>.<ext>" with the place's own id. */
export function venuePhotoPathOk(placeId: string, path: string, contentType: string): boolean {
  const ext = imageExt(contentType);
  return !!ext && new RegExp(`^${placeId}/[0-9a-f-]{36}\\.${ext}$`, "i").test(path);
}

/**
 * The place's photo list, read as a signed-out visitor (the page is the same for everyone), so the
 * database's read rules apply on top of the pure checks. Any failure gives an empty list: the place
 * page shows its "No photo yet" art and still loads.
 */
export async function placePhotos(deps: Deps, place: { id: string; name: string; website: string | null }, now = new Date()): Promise<PlacePhotoOut[]> {
  try {
    const rows = await deps.db.asCaller(null, async (tx: Tx) => {
      const venue = await tx<VenuePhotoRow[]>`
        select p.id, p.origin, p.storage_path, p.consent_kind, p.consent_at, p.page_url, p.removed_at, p.created_at,
               true as source_readable
          from public.place_photos p
         where p.place_id = ${place.id} and p.origin = 'venue' and p.removed_at is null
         order by p.created_at desc
         limit ${PLACE_PHOTO_CAP * 4}`;
      // Never selects who wrote the Take: the list holds no person's name, handle or ID.
      const takes = await tx<TakePhotoRow[]>`
        select m.id, m.place_copy_path as copy_path, m.share_consent, k.status as take_status, k.deleted_at as take_deleted_at,
               private.audience_allows(k.author_id, 'takes') as take_public, (k.former_user or k.author_id is null) as former_user,
               k.created_at as take_created_at, m.created_at as media_created_at
          from public.take_media m join public.takes k on k.id = m.take_id
         where k.place_id = ${place.id} and m.share_consent and m.place_copy_path is not null and k.status = 'live' and k.deleted_at is null
           and not k.former_user and k.author_id is not null
           and k.created_at > now() - make_interval(days => ${TAKE_PHOTO_MAX_AGE_DAYS})
         order by k.created_at desc, m.created_at
         limit ${PLACE_PHOTO_CAP * 4}`;
      return { venue, takes };
    });
    const choices = placePhotoList({ venueName: place.name, website: place.website, venue: rows.venue, takes: rows.takes, now });
    const signer = readSignerFor(deps);
    return await signPhotoList(choices, (bucket, path) => signedRead(signer, bucket, path));
  } catch {
    return [];
  }
}

async function mayManage(tx: Tx, placeId: string, userId: string): Promise<boolean> {
  const [r] = await tx<{ ok: boolean }[]>`select private.can_manage_place_photos(${placeId}::uuid, ${userId}::uuid) as ok`;
  return !!r?.ok;
}

async function placeName(tx: Tx, placeId: string): Promise<string> {
  const [p] = await tx<{ name: string }[]>`select name from public.places where id = ${placeId}`;
  if (!p) throw notFound("That place isn't listed.");
  return p.name;
}

const NOT_STAFF = "Only the owner or a manager of this place, with a verified claim, can change its photos.";

export const placePhotoHandlers: Handlers = {
  startPlacePhotoUpload: handler("startPlacePhotoUpload", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      await placeName(tx, params.placeId);
      if (!(await mayManage(tx, params.placeId, user.userId))) throw forbidden(NOT_STAFF);
    });
    return venuePhotoUploadLink(deps, user.userId, params.placeId, body.contentType, body.bytes);
  }),

  addPlacePhoto: handler("addPlacePhoto", async ({ deps, user, params, body }) => {
    const photo = await deps.db.service(user.userId, async (tx) => {
      const name = await placeName(tx, params.placeId);
      if (!(await mayManage(tx, params.placeId, user.userId))) throw forbidden(NOT_STAFF);
      if (!venuePhotoPathOk(params.placeId, body.path, body.contentType)) {
        throw bad("Check the photo.", [{ path: "body.path", message: "Upload the photo with this place's upload link first." }]);
      }
      // The path must be one this person was given a link for, for this bucket.
      const [link] = await tx`select 1 from public.upload_links where bucket = ${VENUE_PHOTO_BUCKET} and path = ${body.path} and user_id = ${user.userId}`;
      if (!link) throw bad("Check the photo.", [{ path: "body.path", message: "Upload the photo with this place's upload link first." }]);
      await tx`select pg_advisory_xact_lock(hashtextextended(${"place_photos:" + params.placeId}, 0))`;
      const [dup] = await tx`select 1 from public.place_photos where place_id = ${params.placeId} and storage_path = ${body.path}`;
      if (dup) throw conflict("conflict", "That photo is already on the page.");
      const [n] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.place_photos where place_id = ${params.placeId} and origin = 'venue' and removed_at is null`;
      if (n!.n >= VENUE_PHOTOS_PER_PLACE) throw conflict("conflict", `A place can show ${VENUE_PHOTOS_PER_PLACE} of its own photos. Remove one first.`);
      const credit = creditFor("venue", name);
      const [row] = await tx<{ id: string; createdAt: Date }[]>`
        insert into public.place_photos (place_id, storage_path, origin, uploaded_by, credit, licence, content_type,
                                         consent_kind, consent_at, consent_by)
        values (${params.placeId}, ${body.path}, 'venue', ${user.userId}, ${credit}, 'venue', ${body.contentType},
                'venue_upload', now(), ${user.userId})
        returning id, created_at`;
      await tx`select private.log('place_photo.added', 'place_photos', ${row!.id}, ${tx.json({ place_id: params.placeId })})`;
      return { id: row!.id, placeId: params.placeId, credit, createdAt: isoReq(row!.createdAt) };
    });
    return { photo };
  }),

  removePlacePhoto: handler("removePlacePhoto", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      await placeName(tx, params.placeId);
      if (!(await mayManage(tx, params.placeId, user.userId))) throw forbidden(NOT_STAFF);
      // The row stays as the record of the removal; the path is cleared, so its file is queued for
      // deletion (migration b08_19's trigger). Venue photos only: Take photos are the author's.
      const [r] = await tx`
        update public.place_photos
           set removed_at = now(), removed_by = ${user.userId}, removed_reason = 'venue', storage_path = null, outside_url = null
         where id = ${params.photoId} and place_id = ${params.placeId} and origin = 'venue' and removed_at is null
        returning id`;
      if (!r) throw notFound("That photo isn't on this place's page.");
      await tx`select private.log('place_photo.removed', 'place_photos', ${params.photoId}, ${tx.json({ place_id: params.placeId })})`;
    });
    return { ok: true as const };
  }),
};
