import { type GatewayConfig, testConfig } from "./lib";
import { TESTER_CODES_AND_SENDER, type Config } from "../../config";

/**
 * WhatsApp settings for the API and the WhatsApp worker. Every variable has a line in
 * apps/api/src/modules/whatsapp/.env.example.
 *
 * WA_PHONE_HASH_PEPPER and WA_CONTACT_VAULT_KEY are required everywhere, with WhatsApp on or off: there
 * are no defaults. For the rest, local and test runs work with no variables: made-up ids that can never
 * reach Meta (the fake transport is used). Staging (the Meta test number) and production (the live numbers) refuse
 * to start without the real values, and production also needs the venue number and approved templates.
 */
export interface WhatsappConfig {
  /** Off: the webhook answers 404 and no WhatsApp worker runs. */
  enabled: boolean;
  gateway: GatewayConfig;
  /** Only templates marked approved in message_templates may go out. Always on in staging and production. */
  requireApprovedTemplates: boolean;
  /** Use Meta's Graph API (true) or the in-memory fake (local and test runs). */
  liveTransport: boolean;
  /** How long one worker holds the gateway (seconds). */
  leaseSeconds: number;
  /** Where poster images go (Supabase Storage bucket). */
  posterBucket: string;
  /** Wrong signatures allowed per IP per minute before the webhook stops answering for a while. */
  badSignaturesPerMinute: number;
  /**
   * The free 1:1 plan flow (WG2): one message starts a plan, friends send JOIN. On in local and test runs. In
   * staging and production it stays off until WA_PEOPLE_FLOW=1: its consent words (C-WAC) are a draft for the advocate.
   */
  peopleFlow: boolean;
}

const env = (e: NodeJS.ProcessEnv, k: string) => (e[k] && e[k]!.trim() !== "" ? e[k]!.trim() : undefined);

/** WhatsApp is on when WA_ENABLED=1. Not set: on in local and test runs, off in staging and production. */
export function whatsappEnabled(api: Config, e: NodeJS.ProcessEnv = process.env): boolean {
  const v = env(e, "WA_ENABLED");
  return v ? v === "1" : api.env !== "staging" && api.env !== "production";
}

/** The two keys, or an error that names every missing one (never a value). */
function ownKeys(e: NodeJS.ProcessEnv): Pick<GatewayConfig, "phoneHashPepper" | "contactVaultKey"> {
  const phoneHashPepper = env(e, "WA_PHONE_HASH_PEPPER");
  const contactVaultKey = env(e, "WA_CONTACT_VAULT_KEY");
  if (phoneHashPepper && contactVaultKey) return { phoneHashPepper, contactVaultKey };
  const missing = [...(phoneHashPepper ? [] : ["WA_PHONE_HASH_PEPPER"]), ...(contactVaultKey ? [] : ["WA_CONTACT_VAULT_KEY"])];
  throw new Error(`refusing to start WhatsApp: set ${missing.join(", ")} (see apps/api/src/modules/whatsapp/.env.example)`);
}

export function loadWhatsappConfig(api: Config, e: NodeJS.ProcessEnv = process.env): WhatsappConfig {
  const real = api.env === "staging" || api.env === "production";
  const enabled = whatsappEnabled(api, e);
  const keys = ownKeys(e);
  const base = testConfig({ planLinkBase: env(e, "PLAN_LINK_BASE") ?? "https://plansy.example/p", appLinkBase: env(e, "APP_LINK_BASE") ?? "https://plansy.example/app" });
  const pick = (k: string, fallback: string) => {
    const v = env(e, k);
    if (v) return v;
    if (real && enabled) throw new Error(`refusing to start WhatsApp: set ${k} (see apps/api/src/modules/whatsapp/.env.example)`);
    return fallback;
  };
  const graphVersion = env(e, "WA_GRAPH_VERSION") ?? base.graphVersion;
  const venueId = env(e, "WA_VENUE_PHONE_NUMBER_ID");
  const venueDisplay = env(e, "WA_VENUE_DISPLAY_NUMBER");
  const budget = Number(env(e, "WA_DAILY_BUDGET_USD") ?? "5");
  if (!Number.isFinite(budget) || budget < 0) throw new Error("WA_DAILY_BUDGET_USD must be a number of US dollars, for example 5");
  const gateway: GatewayConfig = {
    ...base,
    phoneNumberId: pick("WA_PHONE_NUMBER_ID", base.phoneNumberId),
    ...(venueId ? { venuePhoneNumberId: venueId } : {}),
    businessAccountId: pick("WA_BUSINESS_ACCOUNT_ID", base.businessAccountId),
    accessToken: pick("WA_ACCESS_TOKEN", base.accessToken),
    appSecret: pick("WA_APP_SECRET", base.appSecret),
    verifyToken: pick("WA_VERIFY_TOKEN", base.verifyToken),
    graphVersion,
    graphBaseUrl: `https://graph.facebook.com/${graphVersion}`,
    displayNumber: pick("WA_DISPLAY_NUMBER", base.displayNumber).replace(/\D/g, ""),
    ...(venueDisplay ? { venueDisplayNumber: venueDisplay.replace(/\D/g, "") } : {}),
    ...keys,
    internalApiToken: "not-used-in-the-api",
    dailyBudgetUsd: budget,
    port: api.port,
    timeZone: env(e, "WA_TIME_ZONE") ?? "Africa/Nairobi",
  };
  const cfg: WhatsappConfig = {
    enabled,
    gateway,
    requireApprovedTemplates: real || env(e, "WA_REQUIRE_APPROVED_TEMPLATES") === "1",
    liveTransport: real || env(e, "WA_LIVE_TRANSPORT") === "1",
    leaseSeconds: Number(env(e, "WA_LEASE_SECONDS") ?? "30"),
    posterBucket: env(e, "WA_POSTER_BUCKET") ?? "posters",
    badSignaturesPerMinute: Number(env(e, "WA_BAD_SIGNATURES_PER_MINUTE") ?? "30"),
    peopleFlow: env(e, "WA_PEOPLE_FLOW") ? env(e, "WA_PEOPLE_FLOW") === "1" : !real,
  };
  checkWhatsappConfig(cfg, api);
  return cfg;
}

const TEST_DEFAULTS = testConfig();

/** Refuses the made-up values anywhere they could meet Meta. */
export function checkWhatsappConfig(cfg: WhatsappConfig, api: Config): void {
  if (!(cfg.leaseSeconds >= 10 && cfg.leaseSeconds <= 300)) throw new Error("WA_LEASE_SECONDS must be 10-300");
  const g = cfg.gateway;
  const oneCharacter = (s: string) => /^(.)\1*$/.test(s);
  if (g.phoneHashPepper.length < 32 || oneCharacter(g.phoneHashPepper)) throw new Error("WA_PHONE_HASH_PEPPER must be 32+ random characters");
  if (!/^[0-9a-f]{64}$/i.test(g.contactVaultKey) || oneCharacter(g.contactVaultKey)) throw new Error("WA_CONTACT_VAULT_KEY must be 64 random hex characters");
  if (!cfg.enabled) return;
  // pt4: with testers on, WhatsApp may run only on the stand-in that reaches no phone.
  if (api.testerCodes && cfg.liveTransport) throw new Error(`${TESTER_CODES_AND_SENDER}WA_ENABLED`);
  if (g.venuePhoneNumberId && g.venuePhoneNumberId === g.phoneNumberId) throw new Error("WA_VENUE_PHONE_NUMBER_ID must differ from WA_PHONE_NUMBER_ID");
  if (cfg.liveTransport) {
    const demo = (["appSecret", "verifyToken", "accessToken", "phoneNumberId"] as const).filter((k) => g[k] === TEST_DEFAULTS[k]);
    if (demo.length) throw new Error(`refusing to start WhatsApp: demo value for ${demo.join(", ")}`);
    // Links in every join reply, reminder and template must open: never the example domain.
    for (const [k, v] of [["PLAN_LINK_BASE", g.planLinkBase], ["APP_LINK_BASE", g.appLinkBase]] as const) {
      if (/\.example(\/|$)/.test(new URL(v).hostname + "/") || !v.startsWith("https://")) throw new Error(`refusing to start WhatsApp: set ${k} to the real https site`);
    }
  }
  if (api.env === "production" && !g.venuePhoneNumberId) throw new Error("refusing to start WhatsApp in production: set WA_VENUE_PHONE_NUMBER_ID (two numbers, plan/03 section 5)");
}
