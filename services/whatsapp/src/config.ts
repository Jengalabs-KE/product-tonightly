/**
 * Configuration from environment variables. No real keys exist yet; the simulator uses
 * `simConfig()` and tests `testConfig()`. See `.env.example` and the README set-up steps.
 */
export interface GatewayConfig {
  /** The people number (plans, votes, reminders, posters). */
  phoneNumberId: string;
  /**
   * The venue number (booking requests and replies only, plan 03 section 5). Optional: without it,
   * venue messages go from the people number, as in the first build.
   */
  venuePhoneNumberId?: string;
  businessAccountId: string;
  accessToken: string;
  appSecret: string;
  verifyToken: string;
  graphVersion: string;
  graphBaseUrl: string;
  /** Our public number, digits only, for wa.me links. */
  displayNumber: string;
  /** The venue number, digits only (for the venue claim link). */
  venueDisplayNumber?: string;
  phoneHashPepper: string;
  contactVaultKey: string;
  internalApiToken: string;
  dailyBudgetUsd: number;
  appLinkBase: string;
  planLinkBase: string;
  port: number;
  timeZone: string;
  /** Messages per second our number may send (Cloud API default throughput is 80). */
  sendRatePerSecond: number;
  /** Minimum gap between two messages to the same person. */
  perRecipientGapMs: number;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const v = env[name];
  if (!v) throw new Error(`Missing environment variable ${name} (see services/whatsapp/.env.example)`);
  return v;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  // pt4: this server always talks to Meta, so it never runs beside the friends' test.
  if ((env.TESTER_CODES ?? '').trim() === 'on') throw new Error('refusing to start: TESTER_CODES is on, and this gateway sends real WhatsApp messages');
  const port = Number(env.PORT ?? 5186);
  if (!(port >= 5180 && port <= 5189)) throw new Error('PORT must be between 5180 and 5189');
  const graphVersion = env.WA_GRAPH_VERSION ?? 'v21.0';
  const dailyBudgetUsd = Number(env.DAILY_BUDGET_USD ?? 5);
  if (!Number.isFinite(dailyBudgetUsd) || dailyBudgetUsd < 0) throw new Error('DAILY_BUDGET_USD must be a number of US dollars, for example 5');
  const sendRatePerSecond = Number(env.WA_SEND_RATE_PER_SECOND ?? 80);
  const perRecipientGapMs = Number(env.WA_PER_RECIPIENT_GAP_MS ?? 1000);
  if (!(sendRatePerSecond > 0) || !(perRecipientGapMs >= 0)) throw new Error('WA_SEND_RATE_PER_SECOND and WA_PER_RECIPIENT_GAP_MS must be positive numbers');
  return {
    phoneNumberId: required(env, 'WA_PHONE_NUMBER_ID'),
    ...(env.WA_VENUE_PHONE_NUMBER_ID ? { venuePhoneNumberId: env.WA_VENUE_PHONE_NUMBER_ID } : {}),
    ...(env.WA_VENUE_DISPLAY_NUMBER ? { venueDisplayNumber: env.WA_VENUE_DISPLAY_NUMBER.replace(/\D/g, '') } : {}),
    businessAccountId: required(env, 'WA_BUSINESS_ACCOUNT_ID'),
    accessToken: required(env, 'WA_ACCESS_TOKEN'),
    appSecret: required(env, 'WA_APP_SECRET'),
    verifyToken: required(env, 'WA_VERIFY_TOKEN'),
    graphVersion,
    graphBaseUrl: `https://graph.facebook.com/${graphVersion}`,
    displayNumber: required(env, 'WA_DISPLAY_NUMBER').replace(/\D/g, ''),
    phoneHashPepper: required(env, 'PHONE_HASH_PEPPER'),
    contactVaultKey: required(env, 'CONTACT_VAULT_KEY'),
    internalApiToken: required(env, 'INTERNAL_API_TOKEN'),
    dailyBudgetUsd,
    appLinkBase: env.APP_LINK_BASE ?? 'https://plansy.example/app',
    planLinkBase: env.PLAN_LINK_BASE ?? 'https://plansy.example/p',
    port,
    timeZone: env.TIME_ZONE ?? 'Africa/Nairobi',
    sendRatePerSecond,
    perRecipientGapMs,
  };
}

/** The two keys every caller must bring: there is no value for either in the code. */
export type OwnKeys = 'phoneHashPepper' | 'contactVaultKey';

/** Values for tests and the simulator, without the two keys. Clearly fake; never used against Meta. */
export function testConfig(overrides: Partial<Omit<GatewayConfig, OwnKeys>> = {}): Omit<GatewayConfig, OwnKeys> {
  return {
    phoneNumberId: '100000000000001',
    businessAccountId: '200000000000002',
    accessToken: 'test-access-token',
    appSecret: 'test-app-secret',
    verifyToken: 'test-verify-token',
    graphVersion: 'v21.0',
    graphBaseUrl: 'https://graph.facebook.com/v21.0',
    displayNumber: '15550100000',
    internalApiToken: 'test-internal-token',
    dailyBudgetUsd: 5,
    appLinkBase: 'https://plansy.example/app',
    planLinkBase: 'https://plansy.example/p',
    port: 5186,
    timeZone: 'Africa/Nairobi',
    sendRatePerSecond: 80,
    perRecipientGapMs: 1000,
    ...overrides,
  };
}
