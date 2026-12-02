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

export const UPLOAD_BUCKETS = {
  take_photo: { bucket: "takes", maxBytes: 5 * 1024 * 1024 },
  avatar: { bucket: "avatars", maxBytes: 2 * 1024 * 1024 },
} as const;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Links a person may ask for in a day, across both buckets. */
export const UPLOADS_PER_DAY = 60;

export interface UploadSigner {
  signUpload(bucket: string, path: string): Promise<{ url: string; expiresAt: Date }>;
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
}

/** Tests and local runs without Storage: a link that only looks real. */
export class MemoryUploadSigner implements UploadSigner {
  readonly signed: { bucket: string; path: string }[] = [];
  async signUpload(bucket: string, path: string) {
    this.signed.push({ bucket, path });
    return { url: `http://storage.test/upload/sign/${bucket}/${path}?token=t`, expiresAt: new Date(Date.now() + 2 * 3600_000) };
  }
}

let override: UploadSigner | null = null;
/** Tests: swap the signer. Pass null to go back to the config's. */
export function setUploadSigner(s: UploadSigner | null): void {
  override = s;
}

function signerFor(deps: Deps): UploadSigner | null {
  if (override) return override;
  const { url, serviceKey } = deps.config.storage;
  return url && serviceKey ? new SupabaseUploadSigner(url.replace(/\/$/, ""), serviceKey) : null;
}

export const uploadHandlers: Handlers = {
  createUploadLink: handler("createUploadLink", async ({ deps, user, body }) => {
    const signer = signerFor(deps);
    if (!signer) throw new ApiError(503, "unavailable", "Photo uploads are not switched on here yet.");
    const { bucket, maxBytes } = UPLOAD_BUCKETS[body.kind];
    const path = `${user.userId}/${randomUUID()}.${EXT[body.contentType]}`;
    await deps.db.service(user.userId, async (tx) => {
      const [n] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.upload_links where user_id = ${user.userId} and created_at > now() - interval '1 day'`;
      if (n!.n >= UPLOADS_PER_DAY) throw new ApiError(429, "rate_limited", "That's a lot of photos for one day. Try again tomorrow.");
      await tx`insert into public.upload_links (bucket, path, user_id) values (${bucket}, ${path}, ${user.userId})`;
    });
    const link = await signer.signUpload(bucket, path);
    return { bucket, path, uploadUrl: link.url, expiresAt: link.expiresAt.toISOString(), maxBytes };
  }),
};
