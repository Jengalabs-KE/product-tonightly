/**
 * Settings from the environment. Every variable has a line in apps/api/.env.example.
 * Local and test runs work with no variables set (the local stack's demo values); staging and
 * production refuse to start with a demo secret or the mock SMS provider.
 */
import { iDecideOn, iDecideWordsOn, partiesOn } from "@tonightly/contracts";

export type Env = "local" | "test" | "staging" | "production";

export interface Config {
  env: Env;
  host: string;
  port: number;
  databaseUrl: string;
  /** Signs access tokens so PostgREST and Realtime accept them (the project's JWT secret). */
  jwtSecret: string;
  accessTokenSeconds: number;
  memberSessionDays: number;
  guestSessionDays: number;
  /** Keys the API's own hashes: sign-in codes, device IDs, rate-limit buckets. */
  hashKey: string;
  sms: {
    provider: "mock" | "none";
    senderName: string;
    /** Country calling codes we send codes to (SMS pumping guard). Kenya first. */
    countries: string[];
    /** Company-wide caps on codes sent; over them, sign-in by phone pauses (fails closed). */
    maxPerHour: number;
    maxPerDay: number;
  };
  google: { clientIds: string[]; jwksUrl: string };
  apple: { clientIds: string[]; jwksUrl: string };
  /** If set, staff routes also need this value in x-staff-gateway (the access gateway adds it). */
  staffGatewaySecret: string | null;
  /** Shared with the guest web site so the API can tell guests apart (GUEST_GATEWAY_SECRET). Optional. */
  guestGatewaySecret: string | null;
  /**
   * Use the last X-Forwarded-For address as the caller's IP. Only behind our own front door, which writes
   * the visitor's address last: anything to its left came from the caller (`callerIp`, lib/http.ts).
   */
  trustProxy: boolean;
  storage: { url: string | null; serviceKey: string | null };
  version: string;
  commit: string | null;
  workerId: string;
  workerPollMs: number;
  /**
   * STAGING_SEED_SIGNIN (decision 44): on staging only, any phone number signs a tester in with no
   * real code, and the account is made on first use. True only when the variable is exactly "on".
   * It does nothing outside staging, and the API refuses to start with it set in production.
   */
  stagingSeedSignIn: boolean;
  /**
   * TESTER_CODES (pt1): nobody signs in without a live personal invite code (modules/auth/testers.ts).
   * Closes every other way in: the open test sign-in, SMS codes, Google, Apple and the store reviewer's
   * number. "on", "off" or empty; anything else stops the API, and so does any value in production.
   */
  testerCodes: boolean;
  /**
   * STORE_REVIEW_PHONE and STORE_REVIEW_CODE (app store review): one fixed number in the reserved
   * +254 000 range signs in with one fixed 6-digit code and no SMS, so Apple and Google reviewers can
   * sign in from anywhere. Off unless both are set. Works in every environment, production included,
   * because store review runs against the live app. Never in git or seed data: the values live only in
   * the server's settings and in the store consoles' reviewer notes. STORE_REVIEW_UNTIL (a date, required
   * with them) switches it off at the end of that day (UTC), so a forgotten setting does not stay open.
   */
  storeReview: { phone: string; code: string; until: Date } | null;
  /** I_DECIDE (plan/25): "Ask the group" can be started. On outside production unless set; links already sent always work. */
  iDecide: boolean;
  /** I_DECIDE_WORDS: guests may type a suggestion of their own. Off: the rest of "I decide" still works. */
  iDecideWords: boolean;
  /** PARTIES: private parties. Off unless exactly "on": every party route answers 404 and no party shows anywhere. Nothing is deleted. */
  parties: boolean;
}

const LOCAL_JWT_SECRET = "super-secret-jwt-token-with-at-least-32-characters-long";
const LOCAL_HASH_KEY = "local-only-hash-key-change-me-in-every-real-environment";
export const API_PORT = 5185;

function list(v: string | undefined): string[] {
  return (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

function int(v: string | undefined, fallback: number): number {
  const n = v === undefined || v === "" ? fallback : Number(v);
  if (!Number.isInteger(n)) throw new Error(`expected a whole number, got ${v}`);
  return n;
}

export const SEED_SIGNIN_IN_PRODUCTION =
  "refusing to start: STAGING_SEED_SIGNIN is set but TONIGHTLY_ENV is production. " +
  "That switch lets any phone number sign in with no code and is for staging only. Remove it from the production settings.";

export const TESTER_CODES_IN_PRODUCTION =
  "refusing to start: TESTER_CODES is set but TONIGHTLY_ENV is production. " +
  "Tester invite codes are for the test group only. Remove it from the production settings.";

export const TESTER_CODES_AND_SEED =
  "refusing to start: TESTER_CODES and STAGING_SEED_SIGNIN are both set. " +
  "One asks for a personal code, the other lets any phone number in with none. Empty STAGING_SEED_SIGNIN.";

/** pt4: settings that set up a real sender by email, text or call. None is read by this code yet; any of them set stops a test start. */
const SENDER_SETTINGS = /^(SMTP|RESEND|SENDGRID|POSTMARK|MAILGUN|BREVO|TWILIO|AFRICASTALKING|VONAGE|INFOBIP|MESSAGEBIRD)_|^AT_API_KEY$/;

/**
 * pt4: the names of the settings that would let a message reach a real phone or inbox. Push is not one: it reaches
 * only the devices of people who signed in to the app. Names only, never a value.
 */
export function realSendersIn(e: NodeJS.ProcessEnv): string[] {
  const set = (k: string) => (e[k] ?? "").trim();
  const out = Object.keys(e).filter((k) => SENDER_SETTINGS.test(k) && set(k) !== "");
  if (!["", "mock", "none"].includes(set("SMS_PROVIDER"))) out.push("SMS_PROVIDER");
  if (set("WA_ACCESS_TOKEN") !== "") out.push("WA_ACCESS_TOKEN");
  if (!["", "0"].includes(set("WA_LIVE_TRANSPORT"))) out.push("WA_LIVE_TRANSPORT");
  // On staging the WhatsApp gateway always talks to Meta; local and test runs use the stand-in.
  if (set("WA_ENABLED") === "1" && set("TONIGHTLY_ENV") === "staging") out.push("WA_ENABLED");
  return out.sort();
}

export const TESTER_CODES_AND_SENDER =
  "refusing to start: TESTER_CODES is on and a real sender is set up. " +
  "During the test no message may reach a real venue or phone. Empty these settings, or switch TESTER_CODES off: ";

export const TESTER_CODES_BAD = 'refusing to start: TESTER_CODES must be "on", "off" or empty.';

export const STORE_REVIEW_BAD =
  "refusing to start: STORE_REVIEW_PHONE and STORE_REVIEW_CODE must be set together, the phone must be in the " +
  "reserved +254 000 range (+254000 and six digits), the code must be 6 digits that are not all the same or a run like 123456, " +
  "and STORE_REVIEW_UNTIL must be a real date (YYYY-MM-DD), today or later and at most 90 days ahead, when the reviewer sign-in stops working.";

/** The reviewer sign-in may be set up at most this many days ahead. */
export const STORE_REVIEW_MAX_DAYS = 90;

/** Reads the reviewer sign-in pair; null when both are empty, an error when only one is set or either is unsafe. */
export function storeReviewFrom(e: NodeJS.ProcessEnv): { phone: string; code: string; until: Date } | null {
  const phone = (e.STORE_REVIEW_PHONE ?? "").trim();
  const code = (e.STORE_REVIEW_CODE ?? "").trim();
  const untilRaw = (e.STORE_REVIEW_UNTIL ?? "").trim();
  if (!phone && !code && !untilRaw) return null;
  const until = /^\d{4}-\d{2}-\d{2}$/.test(untilRaw) ? new Date(`${untilRaw}T23:59:59.999Z`) : null;
  // The day must be real (2026-02-30 would roll over), not past, and at most 90 days ahead.
  const realDay = until !== null && !Number.isNaN(until.getTime()) && until.toISOString().slice(0, 10) === untilRaw;
  const now = Date.now();
  if (!/^\+254000\d{6}$/.test(phone) || !/^\d{6}$/.test(code) || /^(\d)\1{5}$/.test(code) ||
      "0123456789".includes(code) || "9876543210".includes(code) || !until || !realDay ||
      until.getTime() < now || untilRaw > new Date(now + STORE_REVIEW_MAX_DAYS * 86_400_000).toISOString().slice(0, 10)) {
    throw new Error(STORE_REVIEW_BAD);
  }
  return { phone, code, until };
}

export function loadConfig(e: NodeJS.ProcessEnv = process.env): Config {
  const env = (e.TONIGHTLY_ENV ?? "local") as Env;
  if (!["local", "test", "staging", "production"].includes(env)) throw new Error(`TONIGHTLY_ENV ${env} is not known`);
  // Any value at all counts as set here ("ON", "true", "1" too): a typo must not slip into production.
  if (env === "production" && (e.STAGING_SEED_SIGNIN ?? "").trim() !== "") throw new Error(SEED_SIGNIN_IN_PRODUCTION);
  const testers = (e.TESTER_CODES ?? "").trim();
  if (env === "production" && testers !== "") throw new Error(TESTER_CODES_IN_PRODUCTION);
  // A typo must not leave the door in a state nobody meant.
  if (!["", "on", "off"].includes(testers)) throw new Error(TESTER_CODES_BAD);
  if (testers === "on" && !["", "off"].includes((e.STAGING_SEED_SIGNIN ?? "").trim())) throw new Error(TESTER_CODES_AND_SEED);
  const senders = testers === "on" ? realSendersIn(e) : [];
  if (senders.length) throw new Error(TESTER_CODES_AND_SENDER + senders.join(", "));
  const port = int(e.API_PORT, API_PORT);
  if (env === "local" && (port < 5180 || port > 5189)) throw new Error("local API port must be in 5180-5189");
  const cfg: Config = {
    env,
    host: e.API_HOST ?? "127.0.0.1",
    port,
    databaseUrl: e.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/postgres",
    jwtSecret: e.SUPABASE_JWT_SECRET ?? LOCAL_JWT_SECRET,
    accessTokenSeconds: int(e.ACCESS_TOKEN_SECONDS, 900),
    memberSessionDays: int(e.MEMBER_SESSION_DAYS, 60),
    guestSessionDays: int(e.GUEST_SESSION_DAYS, 7),
    hashKey: e.API_HASH_KEY ?? LOCAL_HASH_KEY,
    sms: {
      provider: (e.SMS_PROVIDER ?? "mock") as "mock" | "none",
      senderName: e.SMS_SENDER_NAME ?? "Plansy",
      countries: list(e.SMS_COUNTRIES ?? "254"),
      maxPerHour: int(e.SMS_MAX_PER_HOUR, 300),
      maxPerDay: int(e.SMS_MAX_PER_DAY, 2000),
    },
    google: { clientIds: list(e.GOOGLE_CLIENT_IDS), jwksUrl: e.GOOGLE_JWKS_URL ?? "https://www.googleapis.com/oauth2/v3/certs" },
    apple: { clientIds: list(e.APPLE_CLIENT_IDS), jwksUrl: e.APPLE_JWKS_URL ?? "https://appleid.apple.com/auth/keys" },
    staffGatewaySecret: e.STAFF_GATEWAY_SECRET || null,
    guestGatewaySecret: e.GUEST_GATEWAY_SECRET || null,
    trustProxy: e.TRUST_PROXY === "1",
    storage: { url: e.SUPABASE_URL ?? null, serviceKey: e.SUPABASE_SERVICE_ROLE_KEY ?? null },
    version: e.API_VERSION ?? "0.1.0",
    commit: e.GIT_COMMIT ?? null,
    workerId: e.WORKER_ID ?? `worker-${process.pid}`,
    workerPollMs: int(e.WORKER_POLL_MS, 1000),
    stagingSeedSignIn: e.STAGING_SEED_SIGNIN === "on",
    testerCodes: testers === "on",
    storeReview: storeReviewFrom(e),
    iDecide: iDecideOn(e),
    iDecideWords: iDecideWordsOn(e),
    parties: partiesOn(e),
  };
  checkConfig(cfg);
  return cfg;
}

/** True when `e164` is the configured store-review number and its end date has not passed. */
export function isStoreReviewPhone(cfg: Config, e164: string, now: Date = new Date()): boolean {
  return cfg.storeReview !== null && cfg.storeReview.phone === e164 && now <= cfg.storeReview.until;
}

/** Things that are allowed but should be loud in the log at start (staging and production). */
export function configWarnings(cfg: Config): string[] {
  const out: string[] = [];
  if ((cfg.env === "staging" || cfg.env === "production") && !cfg.trustProxy)
    out.push("TRUST_PROXY is not set to 1: behind a front door every visitor is counted as one address and shares one set of rate limits");
  if (cfg.env === "staging" && !cfg.guestGatewaySecret)
    out.push("GUEST_GATEWAY_SECRET is not set: every guest on the guest site shares one set of rate limits");
  return out;
}

/** True when the staging seeded sign-in is in force: the switch is on and this is staging. */
export function seedSignInActive(cfg: Config): boolean {
  return cfg.stagingSeedSignIn && cfg.env === "staging";
}

/** Refuses demo values outside local and test. */
export function checkConfig(cfg: Config): void {
  if (cfg.env === "production" && cfg.stagingSeedSignIn) throw new Error(SEED_SIGNIN_IN_PRODUCTION);
  if (cfg.env === "production" && cfg.testerCodes) throw new Error(TESTER_CODES_IN_PRODUCTION);
  if (cfg.testerCodes && cfg.stagingSeedSignIn) throw new Error(TESTER_CODES_AND_SEED);
  if (cfg.testerCodes && !["mock", "none"].includes(cfg.sms.provider)) throw new Error(`${TESTER_CODES_AND_SENDER}SMS_PROVIDER`);
  if (cfg.env === "staging" || cfg.env === "production") {
    const problems: string[] = [];
    if (cfg.jwtSecret === LOCAL_JWT_SECRET || cfg.jwtSecret.length < 32) problems.push("SUPABASE_JWT_SECRET");
    if (cfg.hashKey === LOCAL_HASH_KEY || cfg.hashKey.length < 32) problems.push("API_HASH_KEY");
    if (cfg.env === "production" && cfg.sms.provider === "mock") problems.push("SMS_PROVIDER (mock in production)");
    if (cfg.env === "production" && !cfg.staffGatewaySecret) problems.push("STAFF_GATEWAY_SECRET");
    // The guest site tells the API each guest's address only with this shared secret. Without it in
    // production every guest shares one rate-limit bucket; a short one could be guessed, letting a
    // caller choose the address they are counted under. Staging may run without it (a warning).
    if (cfg.env === "production" && !cfg.guestGatewaySecret) problems.push("GUEST_GATEWAY_SECRET");
    if (cfg.guestGatewaySecret && cfg.guestGatewaySecret.length < 32) problems.push("GUEST_GATEWAY_SECRET (32+ characters)");
    if (problems.length) throw new Error(`refusing to start: set ${problems.join(", ")}`);
  }
  if (cfg.accessTokenSeconds < 60 || cfg.accessTokenSeconds > 3600) throw new Error("ACCESS_TOKEN_SECONDS must be 60-3600");
}
