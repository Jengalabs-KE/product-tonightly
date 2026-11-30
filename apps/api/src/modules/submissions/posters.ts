/**
 * Posters in the private `posters` bucket (migration b31_02). The API hands out one-time upload
 * links with the service key, so the apps never get rights on the bucket. Files live under
 * "<user id>/<random>.<ext>". Deletion is B08's: a poster goes 30 days after the decision unless
 * the submitter allowed reuse, or with the submission (`storage_deletions` queue, B09 worker).
 */
import type { Deps } from "../../deps";

export const POSTER_BUCKET = "posters";
export const POSTER_MAX_BYTES = 5 * 1024 * 1024;
export const POSTER_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export interface PosterInfo {
  contentType: string;
  bytes: number;
}

export interface PosterStore {
  /** A link the app PUTs the file to, once. */
  signUpload(path: string): Promise<{ url: string; expiresAt: Date }>;
  /** The stored file's type and size, or null if nothing was uploaded there. */
  info(path: string): Promise<PosterInfo | null>;
  download(path: string): Promise<Uint8Array>;
  /** A short-lived link to read the file (staff only). */
  signDownload(path: string, seconds: number): Promise<{ url: string; expiresAt: Date }>;
}

/** Supabase Storage over its REST API with the service key. */
export class SupabasePosterStore implements PosterStore {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly f: typeof fetch = fetch,
  ) {}

  private headers(json = true): Record<string, string> {
    return { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, ...(json ? { "content-type": "application/json" } : {}) };
  }

  private objectPath(path: string): string {
    return `${POSTER_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
  }

  async signUpload(path: string): Promise<{ url: string; expiresAt: Date }> {
    const res = await this.f(`${this.url}/storage/v1/object/upload/sign/${this.objectPath(path)}`, {
      method: "POST",
      headers: this.headers(),
      body: "{}",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`storage refused an upload link (${res.status})`);
    const body = (await res.json()) as { url?: string };
    if (!body.url || !body.url.startsWith("/")) throw new Error("storage sent no upload link");
    // Supabase signed upload links last two hours.
    return { url: `${this.url}/storage/v1${body.url}`, expiresAt: new Date(Date.now() + 2 * 3600_000) };
  }

  async info(path: string): Promise<PosterInfo | null> {
    const slash = path.lastIndexOf("/");
    const res = await this.f(`${this.url}/storage/v1/object/list/${POSTER_BUCKET}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ prefix: path.slice(0, slash), search: path.slice(slash + 1), limit: 2 }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`storage refused a lookup (${res.status})`);
    const items = (await res.json()) as { name: string; metadata?: { size?: number; mimetype?: string } | null }[];
    const it = items.find((i) => i.name === path.slice(slash + 1));
    if (!it?.metadata) return null;
    return { contentType: it.metadata.mimetype ?? "", bytes: it.metadata.size ?? 0 };
  }

  async signDownload(path: string, seconds: number): Promise<{ url: string; expiresAt: Date }> {
    const res = await this.f(`${this.url}/storage/v1/object/sign/${this.objectPath(path)}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ expiresIn: seconds }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`storage refused a download link (${res.status})`);
    const body = (await res.json()) as { signedURL?: string };
    if (!body.signedURL || !body.signedURL.startsWith("/")) throw new Error("storage sent no download link");
    return { url: `${this.url}/storage/v1${body.signedURL}`, expiresAt: new Date(Date.now() + seconds * 1000) };
  }

  async download(path: string): Promise<Uint8Array> {
    const res = await this.f(`${this.url}/storage/v1/object/authenticated/${this.objectPath(path)}`, {
      headers: this.headers(false),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`storage refused a download (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  }
}

/** For tests and local runs without Storage. */
export class MemoryPosterStore implements PosterStore {
  readonly files = new Map<string, { contentType: string; data: Uint8Array }>();
  readonly signed: string[] = [];
  async signUpload(path: string) {
    this.signed.push(path);
    return { url: `http://storage.test/upload/${path}?token=t`, expiresAt: new Date(Date.now() + 2 * 3600_000) };
  }
  async info(path: string) {
    const f = this.files.get(path);
    return f ? { contentType: f.contentType, bytes: f.data.byteLength } : null;
  }
  async download(path: string) {
    const f = this.files.get(path);
    if (!f) throw new Error("no such file");
    return f.data;
  }
  async signDownload(path: string, seconds: number) {
    return { url: `http://storage.test/sign/${path}?token=d`, expiresAt: new Date(Date.now() + seconds * 1000) };
  }
}

let override: PosterStore | null | undefined;

/** Tests: use this store (null: as if Storage were not set up). Pass undefined to go back to the config. */
export function setPosterStore(s: PosterStore | null | undefined): void {
  override = s;
}

/** The store from the API's settings (STORAGE_URL and the service key), or null if not set up. */
export function posterStore(deps: Deps): PosterStore | null {
  if (override !== undefined) return override;
  const { url, serviceKey } = deps.config.storage;
  return url && serviceKey ? new SupabasePosterStore(url.replace(/\/$/, ""), serviceKey) : null;
}
