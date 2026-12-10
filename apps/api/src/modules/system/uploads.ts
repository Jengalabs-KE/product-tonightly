/**
 * One-time upload links for the private `takes` and `avatars` buckets (migration b42_01). The API
 * signs each link with the service key, so the apps never hold rights on a bucket, and writes every
 * link it gave in `upload_links`. Files live under "<user id>/<random id>.<ext>", the path Takes
 * already require for photos.
 */
import { randomUUID } from "node:crypto";
import type { Deps } from "../../deps";
import { ApiError } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";

/** The phone's purposes (apps/mobile/src/features/me/data/types.ts). Voice notes go through Ask's own route. */
export const UPLOAD_BUCKETS = {
  take_photo: { bucket: "takes", maxBytes: 5 * 1024 * 1024 },
  profile_photo: { bucket: "avatars", maxBytes: 2 * 1024 * 1024 },
} as const;

/**
 * Venue photos (ps204): a private bucket of their own, under "<place id>/<random id>.<ext>", for
 * staff of a verified claim only (places/photos.ts checks that before asking for a link).
 */
/** The worker already deletes place_photos files from this bucket (worker/handlers.ts BUCKET_BY_TABLE). */
export const VENUE_PHOTO_BUCKET = "place-photos" as const;
export const VENUE_PHOTO_MAX_BYTES = 6 * 1024 * 1024;
/** Venue photo links one person may ask for in a day. */
export const VENUE_PHOTO_UPLOADS_PER_DAY = 30;

/**
 * pt41: the private bucket of the shared album on a happened Plan (migration pt41_01). Paths are
 * "<plan id>/<random id>.<ext>", because guests have no account. Its links come from
 * modules/night/album.ts, not from this route: members and guests of the Plan add to it.
 */
export const ALBUM_BUCKET = "plan-albums";

/** How long a signed read link lasts (seconds). */
export const READ_LINK_SECONDS = 3600;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Links a person may ask for in a day, across both buckets. */
export const UPLOADS_PER_DAY = 60;

export interface UploadSigner {
  signUpload(bucket: string, path: string): Promise<{ url: string; expiresAt: Date }>;
  /** A short-lived link that reads one object of a private bucket. */
  signRead(bucket: string, path: string, seconds: number): Promise<string>;
  /**
   * ps204: copies one object inside a bucket. A consented Take photo is shown on the place page
   * from a copy under "<place id>/<photo id>.<ext>", so the link never carries the author's folder
   * (their account ID). Optional: without it, Take photos stay off the place page.
   */
  copy?(bucket: string, from: string, to: string): Promise<void>;
}

/** Supabase Storage: `POST /storage/v1/object/upload/sign/<bucket>/<path>` with the service key. */
export class SupabaseUploadSigner implements UploadSigner {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly f: typeof fetch = fetch,
  ) {}

  async signUpload(bucket: string, path: string): Promise<{ url: string; expiresAt: Date }> {
    const object = [bucket, ...path.split("/")].map(encodeURIComponent).join("/");
    const res = await this.f(`${this.url}/storage/v1/object/upload/sign/${object}`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`storage refused an upload link (${res.status})`);
    const body = (await res.json()) as { url?: string };
    if (!body.url || !body.url.startsWith("/")) throw new Error("storage sent no upload link");
    // Supabase's signed upload links last two hours.
    return { url: `${this.url}/storage/v1${body.url}`, expiresAt: new Date(Date.now() + 2 * 3600_000) };
  }

  /** `POST /storage/v1/object/sign/<bucket>/<path>` with the service key (as submissions/posters.ts does). */
  async signRead(bucket: string, path: string, seconds: number): Promise<string> {
    const object = [bucket, ...path.split("/")].map(encodeURIComponent).join("/");
    const res = await this.f(`${this.url}/storage/v1/object/sign/${object}`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, "content-type": "application/json" },
      body: JSON.stringify({ expiresIn: seconds }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`storage refused a read link (${res.status})`);
    const body = (await res.json()) as { signedURL?: string };
    if (!body.signedURL || !body.signedURL.startsWith("/")) throw new Error("storage sent no read link");
    return `${this.url}/storage/v1${body.signedURL}`;
  }

  /** `POST /storage/v1/object/copy` with the service key. */
  async copy(bucket: string, from: string, to: string): Promise<void> {
    const res = await this.f(`${this.url}/storage/v1/object/copy`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, "content-type": "application/json" },
      body: JSON.stringify({ bucketId: bucket, sourceKey: from, destinationKey: to }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`storage refused a copy (${res.status})`);
  }
}

/** Tests and local runs without Storage: a link that only looks real. */
export class MemoryUploadSigner implements UploadSigner {
  readonly signed: { bucket: string; path: string }[] = [];
  async signUpload(bucket: string, path: string) {
    this.signed.push({ bucket, path });
    return { url: `http://storage.test/upload/sign/${bucket}/${path}?token=t`, expiresAt: new Date(Date.now() + 2 * 3600_000) };
  }
  readonly reads: { bucket: string; path: string }[] = [];
  async signRead(bucket: string, path: string, seconds: number) {
    this.reads.push({ bucket, path });
    return `http://storage.test/object/sign/${bucket}/${path}?token=r&expiresIn=${seconds}`;
  }
  readonly copies: { bucket: string; from: string; to: string }[] = [];
  async copy(bucket: string, from: string, to: string) {
    this.copies.push({ bucket, from, to });
  }
}

let override: UploadSigner | null = null;
/** Tests: swap the signer. Pass null to go back to the config's. */
export function setUploadSigner(s: UploadSigner | null): void {
  override = s;
}

export function readSignerFor(deps: Deps): UploadSigner | null {
  return signerFor(deps);
}

/** A signed read link, or null (no Storage, odd path, or Storage refused). Never throws. */
export async function signedRead(signer: UploadSigner | null, bucket: string, path: string): Promise<string | null> {
  if (!signer || !/^[0-9a-f-]{36}\/[^/]+$/i.test(path)) return null;
  try {
    return await signer.signRead(bucket, path, READ_LINK_SECONDS);
  } catch {
    return null;
  }
}

/**
 * ps204: makes the place-page copy of each consented photo of a Take that has none yet, and records
 * it. Runs after the Take is saved; a failed copy leaves that photo off the place page (never an
 * error for the author) and is tried again on the Take's next save. The copy goes when consent is
 * withdrawn or the photo is deleted (migration ps204's triggers queue the file).
 */
export async function copyConsentedTakePhotos(deps: Deps, takeId: string): Promise<number> {
  const signer = signerFor(deps);
  if (!signer?.copy) return 0;
  const due = await deps.db.service(null, (tx) => tx<{ id: string; storagePath: string; placeId: string }[]>`
    select m.id, m.storage_path, k.place_id from public.take_media m join public.takes k on k.id = m.take_id
     where m.take_id = ${takeId} and m.share_consent and m.place_copy_path is null and k.place_id is not null and k.deleted_at is null`);
  let made = 0;
  for (const m of due) {
    const ext = /\.(jpg|png|webp)$/i.exec(m.storagePath)?.[1]?.toLowerCase();
    if (!ext || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(m.storagePath)) continue;
    const to = `${m.placeId}/${m.id}.${ext}`;
    try {
      await signer.copy(TAKES_BUCKET, m.storagePath, to);
    } catch {
      continue;
    }
    // Only if consent still stands: a withdrawal in between wins, and the stray copy is queued.
    const [set] = await deps.db.service(null, (tx) => tx`
      update public.take_media set place_copy_path = ${to} where id = ${m.id} and share_consent and place_copy_path is null returning id`);
    if (set) made++;
    else await deps.db.service(null, (tx) => tx`insert into public.storage_deletions (path, from_table, reason) values (${to}, 'take_media', 'consent withdrawn')`);
  }
  return made;
}

const TAKES_BUCKET = UPLOAD_BUCKETS.take_photo.bucket;

/** The file name ending for an image type the upload routes accept. */
export function imageExt(contentType: string): string | null {
  return EXT[contentType] ?? null;
}

/**
 * A one-time link to upload a venue photo. The caller has already checked that `userId` may manage
 * the place's photos. Same pattern as createUploadLink: sign first, then count and write under a
 * per-person lock, so parallel calls cannot pass the daily cap together.
 */
export async function venuePhotoUploadLink(deps: Deps, userId: string, placeId: string, contentType: string, bytes: number) {
  const ext = imageExt(contentType);
  if (!ext) throw new ApiError(400, "bad_request", "Use a JPEG, PNG or WebP photo.");
  if (bytes > VENUE_PHOTO_MAX_BYTES) throw new ApiError(400, "bad_request", `That file is too big. The limit is ${Math.floor(VENUE_PHOTO_MAX_BYTES / 1024 / 1024)} MB.`);
  const signer = signerFor(deps);
  if (!signer) throw new ApiError(503, "unavailable", "Photo uploads are not switched on here yet.");
  const path = `${placeId}/${randomUUID()}.${ext}`;
  const link = await signer.signUpload(VENUE_PHOTO_BUCKET, path);
  await deps.db.service(userId, async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${"upload_links:" + userId}, 0))`;
    const [n] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.upload_links
       where user_id = ${userId} and bucket = ${VENUE_PHOTO_BUCKET} and created_at > now() - interval '1 day'`;
    if (n!.n >= VENUE_PHOTO_UPLOADS_PER_DAY) throw new ApiError(429, "rate_limited", "That's a lot of photos for one day. Try again tomorrow.");
    await tx`insert into public.upload_links (bucket, path, user_id) values (${VENUE_PHOTO_BUCKET}, ${path}, ${userId})`;
  });
  return {
    bucket: VENUE_PHOTO_BUCKET,
    path,
    uploadUrl: link.url,
    method: "PUT" as const,
    headers: { "content-type": contentType },
    expiresAt: link.expiresAt.toISOString(),
    maxBytes: VENUE_PHOTO_MAX_BYTES,
  };
}

function signerFor(deps: Deps): UploadSigner | null {
  if (override) return override;
  const { url, serviceKey } = deps.config.storage;
  return url && serviceKey ? new SupabaseUploadSigner(url.replace(/\/$/, ""), serviceKey) : null;
}

export const uploadHandlers: Handlers = {
  createUploadLink: handler("createUploadLink", async ({ deps, user, body }) => {
    if (body.purpose === "take_voice") throw new ApiError(400, "bad_request", "Voice notes are uploaded through Ask (POST /ask/voice-uploads).");
    const { bucket, maxBytes } = UPLOAD_BUCKETS[body.purpose];
    if (body.bytes > maxBytes) throw new ApiError(400, "bad_request", `That file is too big. The limit is ${Math.floor(maxBytes / 1024 / 1024)} MB.`);
    const signer = signerFor(deps);
    if (!signer) throw new ApiError(503, "unavailable", "Photo uploads are not switched on here yet.");
    const path = `${user.userId}/${randomUUID()}.${EXT[body.contentType]}`;
    // Sign first, then count and write under a per-person lock: a failed signing costs nothing and
    // parallel calls cannot pass the daily cap together.
    const link = await signer.signUpload(bucket, path);
    await deps.db.service(user.userId, async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${"upload_links:" + user.userId}, 0))`;
      const [n] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.upload_links where user_id = ${user.userId} and created_at > now() - interval '1 day'`;
      if (n!.n >= UPLOADS_PER_DAY) throw new ApiError(429, "rate_limited", "That's a lot of photos for one day. Try again tomorrow.");
      await tx`insert into public.upload_links (bucket, path, user_id) values (${bucket}, ${path}, ${user.userId})`;
    });
    return { bucket, path, uploadUrl: link.url, method: "PUT" as const, headers: { "content-type": body.contentType }, expiresAt: link.expiresAt.toISOString(), maxBytes };
  }),
};
