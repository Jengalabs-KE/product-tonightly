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
export const VENUE_PHOTO_BUCKET = "venue-photos" as const;
export const VENUE_PHOTO_MAX_BYTES = 6 * 1024 * 1024;
/** Venue photo links one person may ask for in a day. */
export const VENUE_PHOTO_UPLOADS_PER_DAY = 30;

/** How long a signed read link lasts (seconds). */
export const READ_LINK_SECONDS = 3600;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Links a person may ask for in a day, across both buckets. */
export const UPLOADS_PER_DAY = 60;

export interface UploadSigner {
  signUpload(bucket: string, path: string): Promise<{ url: string; expiresAt: Date }>;
  /** A short-lived link that reads one object of a private bucket. */
  signRead(bucket: string, path: string, seconds: number): Promise<string>;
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
