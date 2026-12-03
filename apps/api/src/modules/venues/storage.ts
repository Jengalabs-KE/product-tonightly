/**
 * Venue files in Supabase Storage (buckets from migration b44v_01): place-photos (public read; the deletion worker empties it),
 * venue-menus and venue-claims (private). The API hands out one-time upload links with the service
 * key, so the venue page never gets rights on a bucket. Same approach as B31's posters.
 */
import type { Deps } from "../../deps";

export interface StoredInfo {
  contentType: string;
  bytes: number;
}

export interface VenueFileStore {
  /** A link the page PUTs the file to, once. */
  signUpload(bucket: string, path: string): Promise<{ url: string; headers: Record<string, string> }>;
  /** The stored file's type and size, or null if nothing was uploaded there. */
  info(bucket: string, path: string): Promise<StoredInfo | null>;
  /** The address a guest's app loads a public photo from. */
  publicUrl(bucket: string, path: string): string;
}

const enc = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/** Supabase Storage over its REST API with the service key (free locally; no paid service). */
export class SupabaseVenueFiles implements VenueFileStore {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly f: typeof fetch = fetch,
  ) {}

  private headers(): Record<string, string> {
    return { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, "content-type": "application/json" };
  }

  async signUpload(bucket: string, path: string) {
    const res = await this.f(`${this.url}/storage/v1/object/upload/sign/${bucket}/${enc(path)}`, {
      method: "POST",
      headers: this.headers(),
      body: "{}",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`storage refused an upload link (${res.status})`);
    const body = (await res.json()) as { url?: string };
    if (!body.url || !body.url.startsWith("/")) throw new Error("storage sent no upload link");
    return { url: `${this.url}/storage/v1${body.url}`, headers: {} };
  }

  async info(bucket: string, path: string): Promise<StoredInfo | null> {
    const slash = path.lastIndexOf("/");
    const res = await this.f(`${this.url}/storage/v1/object/list/${bucket}`, {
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

  publicUrl(bucket: string, path: string): string {
    return `${this.url}/storage/v1/object/public/${bucket}/${enc(path)}`;
  }
}

/** For tests and local runs without Storage: "uploads" are put here by the test. */
export class MemoryVenueFiles implements VenueFileStore {
  readonly files = new Map<string, StoredInfo>();
  readonly signed: string[] = [];
  async signUpload(bucket: string, path: string) {
    this.signed.push(`${bucket}/${path}`);
    return { url: `http://storage.test/upload/${bucket}/${path}?token=t`, headers: {} };
  }
  async info(bucket: string, path: string) {
    return this.files.get(`${bucket}/${path}`) ?? null;
  }
  publicUrl(bucket: string, path: string) {
    return `http://storage.test/public/${bucket}/${path}`;
  }
  /** Test helper: as if the page had uploaded the file. */
  put(bucket: string, path: string, contentType: string, bytes: number) {
    this.files.set(`${bucket}/${path}`, { contentType, bytes });
  }
}

/** The store from the API's settings (SUPABASE_URL and the service key), or null if not set up. */
export function venueFilesFromConfig(deps: Deps): VenueFileStore | null {
  const { url, serviceKey } = deps.config.storage ?? {};
  return url && serviceKey ? new SupabaseVenueFiles(url.replace(/\/$/, ""), serviceKey) : null;
}
