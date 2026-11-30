/**
 * Voice notes in the private `voice-notes` bucket (migration b28_01). The API hands out one-time
 * upload links with the service key, so the apps never get rights on the bucket. Files live under
 * "<user id>/<random id>.<ext>". A note is deleted as soon as it is text; anything left (an upload
 * that was never sent to Tilly) goes after 7 days at most through B09's file-deletion job
 * (C-MIC; STATUS request for the `voice-notes` mapping).
 */
import type { Deps } from "../../deps";

export const VOICE_BUCKET = "voice-notes";
export const VOICE_MAX_BYTES = 640 * 1024;
export const VOICE_TYPES: Record<string, string> = {
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/3gpp": "3gp",
};

export interface VoiceStore {
  signUpload(path: string): Promise<{ url: string; expiresAt: Date }>;
  info(path: string): Promise<{ contentType: string; bytes: number } | null>;
  download(path: string): Promise<Uint8Array>;
  remove(path: string): Promise<void>;
}

export class SupabaseVoiceStore implements VoiceStore {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly f: typeof fetch = fetch,
  ) {}

  private headers(json = true): Record<string, string> {
    return { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, ...(json ? { "content-type": "application/json" } : {}) };
  }

  private objectPath(path: string): string {
    return `${VOICE_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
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
    return { url: `${this.url}/storage/v1${body.url}`, expiresAt: new Date(Date.now() + 2 * 3600_000) };
  }

  async info(path: string): Promise<{ contentType: string; bytes: number } | null> {
    const slash = path.lastIndexOf("/");
    const res = await this.f(`${this.url}/storage/v1/object/list/${VOICE_BUCKET}`, {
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

  async download(path: string): Promise<Uint8Array> {
    const res = await this.f(`${this.url}/storage/v1/object/authenticated/${this.objectPath(path)}`, {
      headers: this.headers(false),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`storage refused a download (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  }

  async remove(path: string): Promise<void> {
    const res = await this.f(`${this.url}/storage/v1/object/${VOICE_BUCKET}`, {
      method: "DELETE",
      headers: this.headers(),
      body: JSON.stringify({ prefixes: [path] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`storage refused a delete (${res.status})`);
  }
}

/** For tests and local runs without Storage. */
export class MemoryVoiceStore implements VoiceStore {
  readonly files = new Map<string, { contentType: string; data: Uint8Array }>();
  readonly removed: string[] = [];
  async signUpload(path: string) {
    return { url: `http://storage.test/upload/${VOICE_BUCKET}/${path}?token=t`, expiresAt: new Date(Date.now() + 2 * 3600_000) };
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
  async remove(path: string) {
    this.files.delete(path);
    this.removed.push(path);
  }
}

export function voiceStoreFrom(deps: Deps): VoiceStore | null {
  const { url, serviceKey } = deps.config.storage;
  return url && serviceKey ? new SupabaseVoiceStore(url.replace(/\/$/, ""), serviceKey) : null;
}

/**
 * Deletes every voice note path once its upload link has expired (links last 2 hours): notes that
 * never reached Tilly, and any upload made again with an old link after the note was heard. B09: run
 * it hourly from the worker (STATUS request). A note is gone within 3 to 4 hours at most.
 */
export async function sweepVoiceNotes(deps: Deps, store: VoiceStore | null = voiceStoreFrom(deps), olderThanHours = 3): Promise<number> {
  const rows = await deps.db.service(null, (tx) => tx<{ path: string }[]>`
    select path from public.ask_voice_uploads where created_at < now() - make_interval(hours => ${olderThanHours}) order by created_at limit 500`);
  let n = 0;
  for (const r of rows) {
    if (store) {
      try {
        await store.remove(r.path);
      } catch {
        continue; // tried again next hour
      }
    }
    await deps.db.service(null, (tx) => tx`delete from public.ask_voice_uploads where path = ${r.path}`);
    n++;
  }
  return n;
}
