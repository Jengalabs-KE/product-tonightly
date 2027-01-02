import { createClient, type Client, type Session } from "@tonightly/contracts";
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from "jose";
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { PHONE_COUNTER } from "./phone-counter";
import { buildApp } from "../src/app";
import { loadConfig, type Config } from "../src/config";
import { connect, type Db } from "../src/lib/db";
import { JoseIdTokenVerifier, MemoryStorage, MockSmsProvider, silentLogger } from "../src/lib/providers";
import { makeDeps, type Deps } from "../src/deps";
import { Worker } from "../src/worker/worker";

export const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test";
export const GOOGLE_CLIENT = "test-google-client.apps.example";
export const APPLE_CLIENT = "test.apple.service";

export interface IdKeys {
  privateKey: CryptoKey;
  jwk: JWK;
}

export async function idKeys(): Promise<IdKeys> {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256", use: "sig" };
  return { privateKey, jwk };
}

/** An ID token as Google or Apple would sign it, with our test key. */
export async function idToken(keys: IdKeys, claims: Record<string, unknown> & { iss: string; aud: string; sub: string }, expiresIn = "10m") {
  return new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid: "test-key" }).setIssuedAt().setExpirationTime(expiresIn).sign(keys.privateKey);
}

export interface TestEnv {
  deps: Deps;
  sms: MockSmsProvider;
  storage: MemoryStorage;
  keys: IdKeys;
  app: ReturnType<typeof buildApp>;
  /** The connection's own login (postgres): for test set-up only, never used by the API's code paths. */
  admin: Db;
  worker: Worker;
  config: Config;
  close(): Promise<void>;
}

export async function testEnv(over: Partial<Config> = {}): Promise<TestEnv> {
  // The company-wide SMS caps are raised for tests (every test signs people in); one test checks them.
  const config = {
    ...loadConfig({
      TONIGHTLY_ENV: "test", DATABASE_URL: TEST_DB_URL, TRUST_PROXY: "1", WORKER_ID: `test-${randomUUID().slice(0, 8)}`,
      SMS_COUNTRIES: "254", SMS_MAX_PER_HOUR: "1000000", SMS_MAX_PER_DAY: "1000000",
    }),
    ...over,
  };
  const sms = new MockSmsProvider();
  const storage = new MemoryStorage();
  const keys = await idKeys();
  const db = connect(TEST_DB_URL, { max: 5 });
  const deps = makeDeps({
    config,
    db,
    sms,
    idTokens: JoseIdTokenVerifier.local({ keys: [keys.jwk] }, { google: [GOOGLE_CLIENT], apple: [APPLE_CLIENT] }),
    storage,
    log: silentLogger,
  });
  return {
    deps,
    sms,
    storage,
    keys,
    app: buildApp(deps),
    admin: db,
    worker: new Worker(deps),
    config,
    close: () => db.close(),
  };
}

/**
 * A phone number in the reserved fake range (+254 000 1NN NNN), different on every call in a run,
 * so two tests never share a number or its limits. The counter lives in a file the global setup
 * resets (test files run one after another, so there is no race).
 */
export function fakePhone(): string {
  let n = 0;
  try {
    n = Number(readFileSync(PHONE_COUNTER, "utf8")) || 0;
  } catch {
    n = randomInt(0, 100_000);
  }
  n = (n + 1) % 100_000;
  writeFileSync(PHONE_COUNTER, String(n));
  return `+2540001${String(n).padStart(5, "0")}`;
}

export function fakeIp(): string {
  return `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`;
}

export interface Caller {
  client: Client;
  ip: string;
  token: string | null;
  session: Session | null;
  phone: string | null;
  /** Raw request, for status and header checks. */
  raw(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Response>;
}

export function caller(env: TestEnv, opts: { ip?: string; token?: string | null; headers?: Record<string, string> } = {}): Caller {
  const c: Caller = {
    ip: opts.ip ?? fakeIp(),
    token: opts.token ?? null,
    session: null,
    phone: null,
    client: null as unknown as Client,
    async raw(method, path, body, headers) {
      return env.app.request(`http://api.test${path}`, {
        method,
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": c.ip,
          ...(c.token ? { authorization: `Bearer ${c.token}` } : {}),
          ...opts.headers,
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    },
  };
  c.client = createClient({
    baseUrl: "http://api.test",
    validate: true,
    getToken: () => c.token,
    headers: { "x-forwarded-for": c.ip, ...opts.headers },
    fetch: ((url: string, init?: RequestInit) => env.app.request(url, init)) as typeof fetch,
  });
  return c;
}

/** Signs in with the mock SMS provider, as a member or as a web guest. */
export async function signIn(env: TestEnv, opts: { phone?: string; guest?: string; ip?: string } = {}): Promise<Caller & { session: Session; userId: string }> {
  const c = caller(env, { ip: opts.ip });
  const phone = opts.phone ?? fakePhone();
  await c.client.call("otpStart", { body: { phone } });
  const code = env.sms.lastCode(phone);
  if (!code) throw new Error("no code sent");
  const session = await c.client.call("otpVerify", { body: { phone, code, ...(opts.guest ? { guest: { firstName: opts.guest } } : {}) } });
  c.token = session.accessToken;
  c.session = session;
  c.phone = phone;
  return Object.assign(c, { session, userId: session.user.id });
}

export async function nairobi(env: TestEnv): Promise<string> {
  const [c] = await env.admin.sql<{ id: string }[]>`select id from public.cities where slug = 'nairobi'`;
  return c!.id;
}

export const OPEN_LATE = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["10:00-02:00"]]));

/** Made-up live places (no real venue). Each call makes new ones. */
export async function seedPlaces(env: TestEnv, n = 4, over: { priceMinor?: number; tags?: string[] } = {}): Promise<string[]> {
  const city = await nairobi(env);
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const [p] = await env.admin.sql<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, listing_status, price_per_head_minor, currency, hours, booking_method)
      values (${`Test Place ${randomUUID().slice(0, 6)}`}, 'food',
              extensions.st_setsrid(extensions.st_makepoint(${36.78 + i * 0.01}, ${-1.29 - i * 0.005}), 4326)::extensions.geography,
              ${city}, 'live', ${over.priceMinor ?? 150000 + i * 10000}, 'KES', ${env.admin.sql.json(OPEN_LATE)}, 'whatsapp')
      returning id`;
    ids.push(p!.id);
  }
  return ids;
}

/** Gives a place a web address that staff opened and marked as its own; only then does any screen show it. */
export async function ownWebsite(env: TestEnv, placeId: string, url: string): Promise<void> {
  await env.admin.sql`update public.places set website = ${url} where id = ${placeId}`;
  await env.admin.sql`insert into public.place_website_checks (place_id, url, checked_by_kind, how) values (${placeId}, ${url}, 'person', 'a test opened it')
                      on conflict (place_id) do update set url = excluded.url`;
}

export async function seedEvent(env: TestEnv, placeId: string): Promise<string> {
  const city = await nairobi(env);
  const [e] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id, price_from_minor, currency)
    values (${`Test Gig ${randomUUID().slice(0, 6)}`}, 'events', now() + interval '1 day 2 hours', now() + interval '1 day 6 hours',
            ${city}, 'live', 'verified', ${placeId}, 100000, 'KES')
    returning id`;
  return e!.id;
}

/** A window tomorrow evening (Nairobi), and its date. */
export function tomorrowEvening(): { planDate: string; proposedWindow: { start: string; end: string } } {
  const d = new Date(Date.now() + 86_400_000);
  const day = d.toISOString().slice(0, 10);
  return { planDate: day, proposedWindow: { start: `${day}T16:30:00.000Z`, end: `${day}T19:00:00.000Z` } };
}

/** Moves a Plan's deadline into the past, as if time had passed (timers and the Plan row). */
export async function passDeadline(env: TestEnv, planId: string): Promise<void> {
  await env.admin.sql`update public.plans set deadline = now() - interval '1 minute', created_at = created_at - interval '1 day' where id = ${planId}`;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${planId} and fired_at is null and kind = 'plan_deadline'`;
}

export async function expectApiError(p: Promise<unknown>, status: number, code?: string): Promise<{ status: number; code: string; message: string; retryAfterSeconds?: number }> {
  try {
    await p;
  } catch (e) {
    const err = e as { status: number; code: string; message: string; retryAfterSeconds?: number };
    if (err.status !== status || (code && err.code !== code)) {
      throw new Error(`expected ${status} ${code ?? ""}, got ${err.status} ${err.code}: ${err.message}`);
    }
    return err;
  }
  throw new Error(`expected ${status} ${code ?? ""}, but the call succeeded`);
}
