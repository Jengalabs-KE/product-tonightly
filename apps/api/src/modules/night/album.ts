/**
 * pt41 (plan/17 T41): the shared photo album on a Plan that has happened. Rules: the comment in
 * `packages/contracts/src/album.ts`. Everything runs with the service key, so every query is scoped
 * to the Plan the caller was checked against.
 *
 * Who: an approved member of the Plan (member routes), or a guest of that Plan by their own guest
 * token (guest routes: the link must still work, then the token must name an approved guest of that
 * Plan). The link code alone reads nothing. A removed member or guest has no row, so no access.
 *
 * Location data, enforced here: a photo is listed only after "done", and "done" fetches the uploaded
 * file with the service key, checks its first bytes say jpg, png or webp (as asked), takes out every
 * metadata block that can hold a place (`stripImageMeta`), and writes the clean file back over the
 * upload before it is marked ready. Read links are signed only for ready photos.
 */
import { randomUUID } from "node:crypto";
import { ALBUM_LIMITS, ImageMetaError, sniffImage, stripImageMeta, type AlbumUpload, type AlbumView } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import type { Tx } from "../../lib/db";
import { ApiError, conflict, forbidden, notFound, rateLimited, unavailable } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { guardLinkMisses, loadGuest, loadPlan } from "../guests/routes";
import { requireMember } from "../plans/read";
import { ALBUM_BUCKET, readSignerFor, signedRead } from "../system/uploads";

/** An upload not finished within this many minutes is dropped (its row and any file) on the next add. */
export const ALBUM_PENDING_MINUTES = 120;

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
type ImageType = keyof typeof EXT;

/** Who is calling, once checked against the Plan. */
export type AlbumCaller =
  | { kind: "member"; planId: string; userId: string; organiser: boolean }
  | { kind: "guest"; planId: string; guestId: string };

const noAlbum = () => conflict("conflict", "The album opens once the night has happened.");
const switchedOff = () => unavailable("Photos are not switched on here yet.");
const badGuest = () => new ApiError(401, "guest_token_invalid", "This browser is not on this plan.");

/** An approved member of a Plan that has happened. `lock` takes the Plan row first, as every writer does. */
export async function asMember(tx: Tx, planId: string, userId: string, lock = false): Promise<AlbumCaller> {
  await requireMember(tx, planId, userId);
  const [p] = await tx<{ status: string; organiserId: string | null }[]>`
    select status, organiser_id from public.plans where id = ${planId} ${lock ? tx`for update` : tx``}`;
  if (!p) throw notFound("No such Plan.");
  if (p.status !== "happened") throw noAlbum();
  return { kind: "member", planId, userId, organiser: p.organiserId === userId };
}

/** A guest of the Plan the link names, by their own token. No token, or not approved: 401. */
export async function asGuest(tx: Tx, code: string, header: string | undefined, lock = false): Promise<AlbumCaller> {
  const p = await loadPlan(tx, code, lock);
  const g = await loadGuest(tx, p, header);
  if (!g || !g.joinApproved) throw badGuest();
  if (p.status !== "happened") throw noAlbum();
  return { kind: "guest", planId: p.id, guestId: g.id };
}

const byCaller = (tx: Tx, c: AlbumCaller) => (c.kind === "member" ? tx`a.user_id = ${c.userId}` : tx`a.guest_id = ${c.guestId}`);

interface Row { id: string; path: string; userId: string | null; guestId: string | null; firstName: string | null; createdAt: Date }
interface Counts { mine: number; plan: number; today: number }

async function readRows(tx: Tx, c: AlbumCaller): Promise<{ rows: Row[]; counts: Counts }> {
  // A member does not see the photos of somebody on the other side of a block. The limits still count them.
  const across = c.kind === "member" ? tx`and (a.user_id is null or not private.is_blocked_between(a.user_id, ${c.userId}::uuid))` : tx``;
  const rows = await tx<Row[]>`
    select a.id, a.path, a.user_id, a.guest_id, coalesce(u.first_name, g.first_name) as first_name, a.created_at
      from public.plan_album_photos a
      left join public.users u on u.id = a.user_id
      left join public.plan_guests g on g.id = a.guest_id
     where a.plan_id = ${c.planId} and a.removed_at is null and a.held_at is null and a.ready_at is not null ${across}
     order by a.created_at, a.id`;
  // Unfinished uploads still inside their window count too, so parallel adds cannot pass a limit.
  const live = tx`a.removed_at is null and (a.ready_at is not null or a.created_at > now() - make_interval(mins => ${ALBUM_PENDING_MINUTES}))`;
  const [n] = await tx<Counts[]>`
    select count(*) filter (where ${byCaller(tx, c)} and ${live})::int as mine,
           count(*) filter (where ${live})::int as plan,
           count(*) filter (where ${byCaller(tx, c)} and a.created_at > now() - interval '1 day')::int as today
      from public.plan_album_photos a where a.plan_id = ${c.planId}`;
  return { rows, counts: n! };
}

function underLimits(n: Counts): boolean {
  return n.mine < ALBUM_LIMITS.perPerson && n.plan < ALBUM_LIMITS.perPlan && n.today < ALBUM_LIMITS.addsPerPersonPerDay;
}

/** The album as this caller sees it. Read links are signed after the transaction. */
async function view(deps: Deps, c: AlbumCaller, read: { rows: Row[]; counts: Counts }): Promise<AlbumView> {
  const signer = readSignerFor(deps);
  const on = signer !== null && typeof deps.storage.download === "function";
  const mine = (r: Row) => (c.kind === "member" ? r.userId === c.userId : r.guestId === c.guestId);
  const photos = await Promise.all(read.rows.map(async (r) => ({
    photoId: r.id,
    url: on ? await signedRead(signer, ALBUM_BUCKET, r.path) : null,
    addedBy: { kind: r.userId ? ("member" as const) : ("guest" as const), firstName: r.firstName },
    mine: mine(r),
    canRemove: mine(r) || (c.kind === "member" && c.organiser),
    addedAt: r.createdAt.toISOString(),
  })));
  return {
    planId: c.planId,
    switchedOn: on,
    canAdd: on && underLimits(read.counts),
    photos,
    limits: { perPerson: ALBUM_LIMITS.perPerson, perPlan: ALBUM_LIMITS.perPlan, maxBytes: ALBUM_LIMITS.maxBytes },
  };
}

type Check = (tx: Tx, lock: boolean) => Promise<AlbumCaller>;

export async function getAlbum(deps: Deps, actor: string | null, check: Check): Promise<AlbumView> {
  const { c, read } = await deps.db.service(actor, async (tx) => {
    const c = await check(tx, false);
    return { c, read: await readRows(tx, c) };
  });
  return view(deps, c, read);
}

export async function startPhoto(deps: Deps, actor: string | null, check: Check, body: { contentType: ImageType; bytes: number }): Promise<AlbumUpload> {
  const signer = readSignerFor(deps);
  if (!signer || typeof deps.storage.download !== "function") throw switchedOff();
  if (body.bytes > ALBUM_LIMITS.maxBytes) throw new ApiError(400, "bad_request", `That photo is too big. The limit is ${ALBUM_LIMITS.maxBytes / 1024 / 1024} MB.`);
  // The Plan is checked before anything is signed, so a stranger learns nothing and costs nothing.
  const first = await deps.db.service(actor, (tx) => check(tx, false));
  const path = `${first.planId}/${randomUUID()}.${EXT[body.contentType]}`;
  const link = await signer.signUpload(ALBUM_BUCKET, path);
  const photoId = await deps.db.service(actor, async (tx) => {
    // Under the Plan row lock, so parallel adds take turns and cannot pass a limit together.
    const c = await check(tx, true);
    // Uploads never finished: the row goes, and the trigger queues any file that did arrive.
    await tx`delete from public.plan_album_photos
              where plan_id = ${c.planId} and ready_at is null and removed_at is null
                and created_at <= now() - make_interval(mins => ${ALBUM_PENDING_MINUTES})`;
    const { counts } = await readRows(tx, c);
    if (counts.today >= ALBUM_LIMITS.addsPerPersonPerDay) throw rateLimited(3600);
    if (counts.mine >= ALBUM_LIMITS.perPerson) throw conflict("conflict", `You've added ${ALBUM_LIMITS.perPerson} photos to this album, the most one person can.`);
    if (counts.plan >= ALBUM_LIMITS.perPlan) throw conflict("conflict", `This album is full (${ALBUM_LIMITS.perPlan} photos).`);
    const [row] = await tx<{ id: string }[]>`
      insert into public.plan_album_photos (plan_id, user_id, guest_id, path, content_type, bytes, consent_at)
      values (${c.planId}, ${c.kind === "member" ? c.userId : null}, ${c.kind === "guest" ? c.guestId : null},
              ${path}, ${body.contentType}, ${body.bytes}, now())
      returning id`;
    return row!.id;
  });
  return { photoId, uploadUrl: link.url, method: "PUT", headers: { "content-type": body.contentType }, expiresAt: link.expiresAt.toISOString(), maxBytes: ALBUM_LIMITS.maxBytes };
}

/** Drops a refused upload: the row goes and the trigger queues its file. */
async function refuse(deps: Deps, actor: string | null, photoId: string, message: string): Promise<never> {
  await deps.db.service(actor, (tx) => tx`delete from public.plan_album_photos where id = ${photoId} and ready_at is null`);
  throw new ApiError(400, "bad_request", message);
}

export async function finishPhoto(deps: Deps, actor: string | null, check: Check, photoId: string): Promise<AlbumView> {
  const storage = deps.storage;
  if (!readSignerFor(deps) || !storage.download || !storage.upload) throw switchedOff();
  const row = await deps.db.service(actor, async (tx) => {
    const c = await check(tx, false);
    const [r] = await tx<{ path: string; contentType: ImageType; ready: boolean }[]>`
      select a.path, a.content_type, a.ready_at is not null as ready from public.plan_album_photos a
       where a.id = ${photoId} and a.plan_id = ${c.planId} and a.removed_at is null and ${byCaller(tx, c)}`;
    if (!r) throw notFound("No such photo in this album.");
    return r;
  });
  if (!row.ready) {
    const got = await storage.download(ALBUM_BUCKET, row.path, ALBUM_LIMITS.maxBytes);
    if (got === null) throw conflict("conflict", "The photo hasn't arrived yet. Try again in a moment.");
    if (got === "too_big") return refuse(deps, actor, photoId, `That photo is too big. The limit is ${ALBUM_LIMITS.maxBytes / 1024 / 1024} MB.`);
    if (sniffImage(got) !== row.contentType) return refuse(deps, actor, photoId, "That file isn't a jpg, png or webp photo.");
    let clean: Uint8Array;
    try {
      const s = stripImageMeta(got);
      clean = s.bytes;
      if (s.removed.length && !(await storage.upload(ALBUM_BUCKET, row.path, clean, row.contentType)))
        throw unavailable("We couldn't save the photo just now. Try again.");
    } catch (e) {
      if (e instanceof ImageMetaError) return refuse(deps, actor, photoId, "That photo file is damaged. Try another one.");
      throw e;
    }
    await deps.db.service(actor, async (tx) => {
      await check(tx, true);
      await tx`update public.plan_album_photos set ready_at = now(), bytes = ${clean.length}
                where id = ${photoId} and removed_at is null and ready_at is null`;
    });
  }
  return getAlbum(deps, actor, check);
}

export async function removePhoto(deps: Deps, actor: string | null, check: Check, photoId: string): Promise<AlbumView> {
  await deps.db.service(actor, async (tx) => {
    const c = await check(tx, true);
    const [r] = await tx<{ userId: string | null; guestId: string | null }[]>`
      select user_id, guest_id from public.plan_album_photos
       where id = ${photoId} and plan_id = ${c.planId} and removed_at is null for update`;
    if (!r) throw notFound("No such photo in this album.");
    const mine = c.kind === "member" ? r.userId === c.userId : r.guestId === c.guestId;
    if (!mine && !(c.kind === "member" && c.organiser)) throw forbidden("Only the person who added a photo, or the organiser, can remove it.");
    await tx`select set_config('tonightly.storage_reason', 'album photo removed', true)`;
    // Clearing the path queues the file for deletion (the table's trigger); the row stays as a record.
    await tx`update public.plan_album_photos set removed_at = now(), path = null where id = ${photoId}`;
    await tx`select set_config('tonightly.storage_reason', '', true)`;
  });
  return getAlbum(deps, actor, check);
}

/**
 * Anyone on the Plan can report a photo: the report is a takedown request (channel listing_button) naming
 * it, so the 24-hour promise covers it. A photo already under an open request is not reported twice.
 * The reporter is not stored; the request carries only the photo and the optional note.
 */
export async function reportPhoto(deps: Deps, actor: string | null, check: Check, photoId: string, note: string | undefined): Promise<{ received: true }> {
  await deps.db.service(actor, async (tx) => {
    const c = await check(tx, false);
    const [r] = await tx<{ id: string }[]>`
      select id from public.plan_album_photos
       where id = ${photoId} and plan_id = ${c.planId} and removed_at is null for update`;
    if (!r) throw notFound("No such photo in this album.");
    // Sent as a JSON value (tx.json), not as text cast to jsonb: the driver would wrap a string in a
    // second layer of JSON, and staff would then find a string, not a list, in `targets`.
    const target = tx.json([{ table: "plan_album_photos", id: photoId }]);
    const [open] = await tx`
      select 1 from public.takedown_requests
       where targets @> ${target} and state in ('received', 'hidden', 'escalated')`;
    if (open) return;
    await tx`
      insert into public.takedown_requests (channel, scope, targets, details)
      values ('listing_button', 'item', ${target}, ${note ?? "Reported from a plan album."})`;
  });
  return { received: true };
}

const guestToken = (c: { req: { header(n: string): string | undefined } }) => c.req.header("x-guest-token");

export const albumHandlers: Handlers = {
  getAlbum: handler("getAlbum", ({ deps, user, params }) =>
    getAlbum(deps, user.userId, (tx, lock) => asMember(tx, params.planId, user.userId, lock))),
  startAlbumPhoto: handler("startAlbumPhoto", ({ deps, user, params, body }) =>
    startPhoto(deps, user.userId, (tx, lock) => asMember(tx, params.planId, user.userId, lock), body)),
  finishAlbumPhoto: handler("finishAlbumPhoto", ({ deps, user, params }) =>
    finishPhoto(deps, user.userId, (tx, lock) => asMember(tx, params.planId, user.userId, lock), params.photoId)),
  removeAlbumPhoto: handler("removeAlbumPhoto", ({ deps, user, params }) =>
    removePhoto(deps, user.userId, (tx, lock) => asMember(tx, params.planId, user.userId, lock), params.photoId)),
  reportAlbumPhoto: handler("reportAlbumPhoto", ({ deps, user, params, body }) =>
    reportPhoto(deps, user.userId, (tx, lock) => asMember(tx, params.planId, user.userId, lock), params.photoId, body.note)),

  getGuestAlbum: guardLinkMisses(handler("getGuestAlbum", ({ deps, params, c }) =>
    getAlbum(deps, null, (tx, lock) => asGuest(tx, params.linkCode, guestToken(c), lock)))),
  startGuestAlbumPhoto: guardLinkMisses(handler("startGuestAlbumPhoto", ({ deps, params, body, c }) =>
    startPhoto(deps, null, (tx, lock) => asGuest(tx, params.linkCode, guestToken(c), lock), body))),
  finishGuestAlbumPhoto: guardLinkMisses(handler("finishGuestAlbumPhoto", ({ deps, params, c }) =>
    finishPhoto(deps, null, (tx, lock) => asGuest(tx, params.linkCode, guestToken(c), lock), params.photoId))),
  removeGuestAlbumPhoto: guardLinkMisses(handler("removeGuestAlbumPhoto", ({ deps, params, c }) =>
    removePhoto(deps, null, (tx, lock) => asGuest(tx, params.linkCode, guestToken(c), lock), params.photoId))),
  reportGuestAlbumPhoto: guardLinkMisses(handler("reportGuestAlbumPhoto", ({ deps, params, body, c }) =>
    reportPhoto(deps, null, (tx, lock) => asGuest(tx, params.linkCode, guestToken(c), lock), params.photoId, body.note))),
};
