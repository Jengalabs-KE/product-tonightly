import { createLocalJWKSet, createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { sha256 } from "./crypto";
import { isFakePhone } from "./phone";

// SMS ------------------------------------------------------------------------------------------

export interface SmsProvider {
  readonly name: string;
  send(input: { to: string; body: string }): Promise<{ id: string; status: "sent" | "failed" }>;
}

export interface SmsMessage {
  id: string;
  to: string;
  body: string;
  at: string;
  status: "sent" | "failed";
}

/**
 * The mock SMS provider (no SMS account yet: founder decision, plan/00 accounts #12). Messages
 * stay in memory. It refuses any number outside the reserved fake range (+254 000 ...), so a
 * real person's number can never end up in a local log or test. `failNext()` tests the
 * "code didn't arrive" path.
 */
export class MockSmsProvider implements SmsProvider {
  readonly name = "mock";
  readonly sent: SmsMessage[] = [];
  private failures = 0;
  private n = 0;

  constructor(private readonly onSend?: (m: SmsMessage) => void) {}

  async send(input: { to: string; body: string }): Promise<{ id: string; status: "sent" | "failed" }> {
    if (!isFakePhone(input.to)) throw new Error("the mock SMS provider only sends to the fake range (+254 000 ...)");
    const status = this.failures > 0 ? "failed" : "sent";
    if (this.failures > 0) this.failures--;
    const m: SmsMessage = { id: `mock-sms-${++this.n}`, to: input.to, body: input.body, at: new Date().toISOString(), status };
    this.sent.push(m);
    this.onSend?.(m);
    return { id: m.id, status };
  }

  failNext(times = 1): void {
    this.failures += times;
  }

  /** The last code sent to this number. */
  lastCode(phone: string): string | undefined {
    for (let i = this.sent.length - 1; i >= 0; i--) {
      const m = this.sent[i]!;
      if (m.to === phone && m.status === "sent") return m.body.match(/\b(\d{6})\b/)?.[1];
    }
    return undefined;
  }

  count(phone: string): number {
    return this.sent.filter((m) => m.to === phone).length;
  }
}

/** For environments with no SMS set up: every send fails, so sign-in by phone says so plainly. */
export class NoSmsProvider implements SmsProvider {
  readonly name = "none";
  async send(): Promise<{ id: string; status: "failed" }> {
    return { id: "none", status: "failed" };
  }
}

// Google and Apple ID tokens ---------------------------------------------------------------------

export type IdProvider = "google" | "apple";

export interface VerifiedIdentity {
  subject: string;
  givenName: string | null;
}

export interface IdTokenVerifier {
  configured(provider: IdProvider): boolean;
  /** Throws if the token is not valid for one of our apps, has expired, or the nonce does not match. */
  verify(provider: IdProvider, idToken: string, nonce: string | undefined): Promise<VerifiedIdentity>;
}

export interface ProviderKeys {
  clientIds: string[];
  issuers: string[];
  keys: JWTVerifyGetKey;
}

export class IdTokenError extends Error {}

/**
 * Checks ID tokens with the providers' published keys (jose). Google tokens carry the raw nonce
 * when one was asked for; Apple tokens carry its SHA-256 (hex).
 */
export class JoseIdTokenVerifier implements IdTokenVerifier {
  constructor(private readonly providers: Partial<Record<IdProvider, ProviderKeys>>) {}

  static fromConfig(cfg: {
    google: { clientIds: string[]; jwksUrl: string };
    apple: { clientIds: string[]; jwksUrl: string };
  }): JoseIdTokenVerifier {
    const p: Partial<Record<IdProvider, ProviderKeys>> = {};
    if (cfg.google.clientIds.length)
      p.google = {
        clientIds: cfg.google.clientIds,
        issuers: ["https://accounts.google.com", "accounts.google.com"],
        keys: createRemoteJWKSet(new URL(cfg.google.jwksUrl)),
      };
    if (cfg.apple.clientIds.length)
      p.apple = {
        clientIds: cfg.apple.clientIds,
        issuers: ["https://appleid.apple.com"],
        keys: createRemoteJWKSet(new URL(cfg.apple.jwksUrl)),
      };
    return new JoseIdTokenVerifier(p);
  }

  /** For tests and local runs: a fixed key set instead of the providers' published ones. */
  static local(jwks: { keys: object[] }, clientIds: Partial<Record<IdProvider, string[]>>): JoseIdTokenVerifier {
    const keys = createLocalJWKSet(jwks as Parameters<typeof createLocalJWKSet>[0]);
    return new JoseIdTokenVerifier({
      google: { clientIds: clientIds.google ?? [], issuers: ["https://accounts.google.com"], keys },
      apple: { clientIds: clientIds.apple ?? [], issuers: ["https://appleid.apple.com"], keys },
    });
  }

  configured(provider: IdProvider): boolean {
    return (this.providers[provider]?.clientIds.length ?? 0) > 0;
  }

  async verify(provider: IdProvider, idToken: string, nonce: string | undefined): Promise<VerifiedIdentity> {
    const p = this.providers[provider];
    if (!p || p.clientIds.length === 0) throw new IdTokenError(`${provider} sign-in is not set up`);
    let payload;
    try {
      ({ payload } = await jwtVerify(idToken, p.keys, {
        issuer: p.issuers,
        audience: p.clientIds,
        algorithms: ["RS256", "ES256"],
        clockTolerance: 30,
      }));
    } catch {
      throw new IdTokenError("token not valid");
    }
    if (typeof payload.sub !== "string" || !payload.sub) throw new IdTokenError("token has no subject");
    if (provider === "apple") {
      if (!nonce || payload.nonce !== sha256(nonce)) throw new IdTokenError("nonce does not match");
    } else if (nonce !== undefined && payload.nonce !== nonce) {
      throw new IdTokenError("nonce does not match");
    }
    if (provider === "google" && payload.email_verified === false) throw new IdTokenError("email not verified");
    const given = typeof payload.given_name === "string" ? payload.given_name.slice(0, 40) : null;
    return { subject: payload.sub, givenName: given };
  }
}

// Storage (for the file-deletion queue) ----------------------------------------------------------

export interface StorageClient {
  /** Deletes one object, or everything under a prefix. Returns false if Storage refused. */
  remove(bucket: string, path: string, isFolder: boolean): Promise<boolean>;
  /**
   * pt41: reads one object with the service key, up to `maxBytes` (null: not there; "too_big": larger).
   * Throws when Storage cannot be reached. Optional: a client without it cannot check album photos.
   */
  download?(bucket: string, path: string, maxBytes: number): Promise<Uint8Array | null | "too_big">;
  /** pt41: writes (or overwrites) one object with the service key. Returns false if Storage refused. */
  upload?(bucket: string, path: string, bytes: Uint8Array, contentType: string): Promise<boolean>;
}

const objectPath = (bucket: string, path: string) => [bucket, ...path.split("/")].map(encodeURIComponent).join("/");

/** Supabase Storage over its REST API with the service key. */
export class SupabaseStorage implements StorageClient {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly f: typeof fetch = fetch,
  ) {}

  private headers() {
    return { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, "content-type": "application/json" };
  }

  async remove(bucket: string, path: string, isFolder: boolean): Promise<boolean> {
    let prefixes = [path];
    if (isFolder) {
      const res = await this.f(`${this.url}/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ prefix: path, limit: 1000 }),
      });
      if (!res.ok) return false;
      const items = (await res.json()) as { name: string }[];
      prefixes = items.map((i) => `${path.replace(/\/$/, "")}/${i.name}`);
      if (prefixes.length === 0) return true;
    }
    const res = await this.f(`${this.url}/storage/v1/object/${encodeURIComponent(bucket)}`, {
      method: "DELETE",
      headers: this.headers(),
      body: JSON.stringify({ prefixes }),
    });
    return res.ok || res.status === 404;
  }

  async download(bucket: string, path: string, maxBytes: number): Promise<Uint8Array | null | "too_big"> {
    const res = await this.f(`${this.url}/storage/v1/object/authenticated/${objectPath(bucket, path)}`, {
      headers: { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 404) return null;
    // Supabase also says "not there" as a 400 with 404 in the body. Any other 400 is an error.
    if (res.status === 400 && String(((await res.json().catch(() => null)) as { statusCode?: unknown } | null)?.statusCode) === "404") return null;
    if (!res.ok) throw new Error(`storage refused a read (${res.status})`);
    const said = Number(res.headers.get("content-length") ?? "0");
    if (said > maxBytes) return "too_big";
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length > maxBytes ? "too_big" : bytes;
  }

  async upload(bucket: string, path: string, bytes: Uint8Array, contentType: string): Promise<boolean> {
    const res = await this.f(`${this.url}/storage/v1/object/${objectPath(bucket, path)}`, {
      method: "PUT",
      headers: { authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, "content-type": contentType, "x-upsert": "true" },
      // A Uint8Array is a valid body in Node's fetch; the cast keeps other type settings (the phone's) happy.
      body: bytes as unknown as NonNullable<Parameters<typeof fetch>[1]>["body"],
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok;
  }
}

/** Records what would be deleted. Used in tests and when Storage is not configured. */
export class MemoryStorage implements StorageClient {
  readonly removed: { bucket: string; path: string; isFolder: boolean }[] = [];
  /** pt41: objects by "<bucket>/<path>", for album tests (a test puts what a phone would upload). */
  readonly objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  fail = false;
  async remove(bucket: string, path: string, isFolder: boolean): Promise<boolean> {
    if (this.fail) return false;
    this.removed.push({ bucket, path, isFolder });
    for (const k of [...this.objects.keys()]) if (isFolder ? k.startsWith(`${bucket}/${path}`) : k === `${bucket}/${path}`) this.objects.delete(k);
    return true;
  }
  async download(bucket: string, path: string, maxBytes: number): Promise<Uint8Array | null | "too_big"> {
    if (this.fail) throw new Error("storage is down");
    const o = this.objects.get(`${bucket}/${path}`);
    if (!o) return null;
    return o.bytes.length > maxBytes ? "too_big" : o.bytes;
  }
  async upload(bucket: string, path: string, bytes: Uint8Array, contentType: string): Promise<boolean> {
    if (this.fail) return false;
    this.objects.set(`${bucket}/${path}`, { bytes, contentType });
    return true;
  }
}

// Logging ------------------------------------------------------------------------------------------

/** One JSON line per entry. IDs only: never names, numbers, codes or message text (plan/01 6.5). */
export interface Logger {
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, fields?: Record<string, unknown>): void;
}

export function jsonLogger(service: string, out: (line: string) => void = (l) => process.stdout.write(l + "\n")): Logger {
  const w = (level: string) => (msg: string, fields?: Record<string, unknown>) =>
    out(JSON.stringify({ t: new Date().toISOString(), level, service, msg, ...fields }));
  return { info: w("info"), warn: w("warn"), error: w("error") };
}

export const silentLogger: Logger = { info: () => {}, warn: () => {}, error: () => {} };
