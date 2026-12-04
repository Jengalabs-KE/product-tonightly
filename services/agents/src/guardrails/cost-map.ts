/**
 * The cost map: one list of every model task and every paid tool in the agents code.
 *
 * Each line says which rung of the ladder the call sits on (plan section 6a), how much it may use
 * (tokens for a model, a price per unit for a tool) and which breaker service pays for it. The
 * test `test/cost-map.test.ts` reads the code and fails when it finds a model call, a paid tool or
 * an outbound network file that is not listed here. A new paid call is added here first.
 *
 * The rungs (plan section 6a):
 * - a: rules and stored data, no model. $0 at question time.
 * - b: cached answers, and results worked out at night.
 * - c: a small open model on our own server, at night.
 * - d: the cheapest hosted open model (or a hosted tool), for hard cases only, with short prompts.
 *
 * The rung is where the call belongs on the ladder. Where the code still calls the model first
 * (the finder's classify step), the rung is the one the plan moves it to; `pbp74` does the move.
 */
import type { Service } from '../finder/limits.js';
import type { ModelTask, ModelTier } from '../model/provider.js';

export type Rung = 'a' | 'b' | 'c' | 'd';

/** The breaker service a call is billed to, or `none` when no breaker guards it yet (say why). */
export type BreakerService = Service | 'none';

interface Base {
  /** What the call is for, in one plain line. */
  purpose: string;
  rung: Rung;
  breaker: BreakerService;
  /** Required when `breaker` is `none`: why no breaker guards this call. */
  noBreakerReason?: string;
  /**
   * The files that make the call, relative to the repo root. They may be in `services/agents`,
   * `apps/api/src` or any `services/*` `src` folder. The test checks this list is exact.
   */
  calledFrom: string[];
}

/** One model task. The tier and output limit must match the call in the code (the test reads them). */
export interface ModelTaskEntry extends Base {
  kind: 'model';
  tier: ModelTier;
  /** The longest prompt in tokens: system text, plus the longest text the call lets in (4 characters a token). */
  maxInputTokens: number;
  maxOutputTokens: number;
}

/** One paid tool method: `Interface.method`, as declared in the code (it returns `Costed<...>`). */
export interface PaidToolEntry extends Base {
  kind: 'tool';
  /** What one unit is: a search, a page, a minute of audio. */
  unit: string;
  /** US$ a unit costs at the planning price. Where `unitUsdByCategory` is set, this is its highest price. */
  unitUsd: number;
  /** Prices by billing category, where one call can bill more than one rate (WhatsApp utility and marketing templates). */
  unitUsdByCategory?: Record<string, number>;
  /** The most units one request may use, where the code states a limit. */
  maxUnitsPerRequest?: number;
  /** The files that hold the real adapter (an outbound network call), so the test can find unlisted ones. */
  adapters?: string[];
}

// ---------- model tasks ----------

/** Every `ModelTask`. A `Record` over the union, so a new task name will not compile until it is listed. */
export const MODEL_TASKS: Record<ModelTask, ModelTaskEntry> = {
  'finder.classify': {
    kind: 'model',
    purpose: 'Read an Ask into a structured request (what, where, when, hard limits)',
    rung: 'd',
    tier: 'small',
    maxInputTokens: 435, // 250 system + 500 characters / 4 + 60 context (limits.ts stepEstimates)
    maxOutputTokens: 300,
    breaker: 'tier_s',
    calledFrom: ['services/agents/src/finder/classify.ts'],
  },
  'finder.extract': {
    kind: 'model',
    purpose: 'Pull events and places out of a page or post we fetched',
    rung: 'd',
    tier: 'small',
    maxInputTokens: 1710, // 150 system + 6,000 characters / 4 + 60 context
    maxOutputTokens: 600,
    breaker: 'tier_s',
    // reader.ts runs this step for event and place submissions, through `extractFromText`.
    calledFrom: ['apps/api/src/modules/ask/reader.ts', 'services/agents/src/finder/extract.ts'],
  },
  'booking.read_reply': {
    kind: 'model',
    purpose: "Read a venue's reply to a booking request, only when the rules cannot",
    rung: 'd',
    tier: 'small',
    maxInputTokens: 500, // 160 system + 1,000 characters / 4 + a request summary of about 400 characters
    maxOutputTokens: 120,
    breaker: 'tier_s',
    calledFrom: ['services/agents/src/booking/reply.ts'],
  },
  'plan.read_message': {
    kind: 'model',
    purpose: "Read a group member's free-text message about tonight's plan (out, late, other)",
    rung: 'd',
    tier: 'small',
    maxInputTokens: 150, // a short system text + 300 characters / 4
    maxOutputTokens: 60,
    breaker: 'tier_s',
    calledFrom: ['services/agents/src/plan/manager.ts'],
  },
  'review.draft': {
    kind: 'model',
    purpose: "Turn a person's spoken or typed review into a draft in their own words",
    rung: 'd',
    tier: 'small',
    maxInputTokens: 1200, // 200 system + 4,000 characters / 4 (limits.ts stepEstimates takeDraft)
    maxOutputTokens: 700,
    breaker: 'tier_s',
    calledFrom: ['services/agents/src/review/helper.ts'],
  },
  'discovery.read_poster': {
    kind: 'model',
    purpose: 'Read a poster photo into event fields (vision). Only the bake-off calls it today',
    rung: 'd',
    tier: 'small',
    maxInputTokens: 1200, // a short system text and prompt, plus the image
    maxOutputTokens: 300,
    breaker: 'tier_s',
    calledFrom: ['services/agents/eval/bakeoff/harness.ts'],
  },
};

// ---------- paid tools ----------

/** Paid tool methods, keyed `Interface.method`. */
export const PAID_TOOLS: Record<string, PaidToolEntry> = {
  'WebSearch.search': {
    kind: 'tool',
    purpose: 'One web search for a live Ask (level 2)',
    rung: 'd',
    breaker: 'search',
    unit: 'search',
    unitUsd: 0.005,
    maxUnitsPerRequest: 1,
    calledFrom: ['services/agents/src/finder/router.ts'],
    adapters: ['services/agents/src/live/web-search.ts'],
  },
  'PageExtract.fetch': {
    kind: 'tool',
    purpose: 'Read one page found by a search, with our own reader (obeys robots.txt, never logs in)',
    rung: 'a',
    breaker: 'pages',
    unit: 'page',
    unitUsd: 0, // our own reader costs nothing per page; a hosted reader would be about $0.004
    maxUnitsPerRequest: 4,
    // reader.ts reads the page behind a submitted link.
    calledFrom: ['apps/api/src/modules/ask/reader.ts', 'services/agents/src/finder/router.ts'],
    adapters: ['services/agents/src/live/page-reader.ts'],
  },
  'SocialSearch.search': {
    kind: 'tool',
    purpose: 'Public posts of public business accounts, official APIs only (level 3). Held: no real call before the platforms approve us',
    rung: 'd',
    breaker: 'social',
    unit: 'pull',
    unitUsd: 0.12,
    maxUnitsPerRequest: 1,
    calledFrom: ['services/agents/src/finder/router.ts'],
  },
  'SpeechToText.transcribe': {
    kind: 'tool',
    purpose: 'Turn a voice note into text for a Take',
    rung: 'd',
    breaker: 'stt',
    unit: 'minute of audio',
    unitUsd: 0.0007,
    maxUnitsPerRequest: 1, // MAX_VOICE_SECONDS is 60
    // stream.ts transcribes the voice note of a streamed Ask.
    calledFrom: ['apps/api/src/modules/ask/stream.ts', 'services/agents/src/review/take-helper.ts'],
    adapters: ['services/agents/src/live/stt.ts'],
  },
  'WhatsAppSend.send': {
    kind: 'tool',
    purpose: 'One WhatsApp message through the WhatsApp service. Template messages are billed; service replies are free',
    rung: 'a',
    breaker: 'none',
    noBreakerReason: 'Booking messages are never cut (plan section 6b); a booking is never dropped for cost',
    unit: 'template message',
    // Priced at the dearer category so the line never under-prices: `flows/notify.ts` sends marketing
    // templates. The two prices are the "Rest of Africa" rates in `services/whatsapp/src/cost/rates.ts`
    // (the test reads that file, so they cannot drift).
    unitUsd: 0.0248,
    unitUsdByCategory: { utility: 0.004, marketing: 0.0248 },
    // Every file that sends through the service: the agents and notify tools, the service's own
    // sends (its flows, people, gateway), the sender that posts to the transport, and the two
    // files that build the live `FetchTransport`.
    calledFrom: [
      'apps/api/src/modules/whatsapp/runtime.ts',
      'services/agents/src/booking/agent.ts',
      'services/notify/src/service.ts',
      'services/whatsapp/src/flows/notify.ts',
      'services/whatsapp/src/flows/poster.ts',
      'services/whatsapp/src/flows/user.ts',
      'services/whatsapp/src/flows/venue.ts',
      'services/whatsapp/src/gateway.ts',
      'services/whatsapp/src/people/service.ts',
      'services/whatsapp/src/send/sender.ts',
    ],
    // The real sender: `FetchTransport` posts the template to Meta's Graph API. Its second fetch
    // downloads media people send us, which is free (see FREE_NETWORK_FILES).
    adapters: ['services/whatsapp/src/send/transport.ts'],
  },
  'MapsTravel.travelMinutes': {
    kind: 'tool',
    purpose: 'Travel time between two areas for the plan on the night',
    rung: 'a',
    breaker: 'none',
    noBreakerReason: 'The code has no breaker service for maps yet (a mock today). The plan does not name one: Nilay decides when a maps host is chosen',
    unit: 'route lookup',
    unitUsd: 0.005,
    calledFrom: ['services/agents/src/plan/manager.ts'],
  },
};

/**
 * Tool methods that return `Costed<...>` but cost us nothing, so they need no breaker: they read
 * our own database or call a partner or a free API. A new `Costed` method must be put here or in
 * `PAID_TOOLS` before the test passes.
 */
export const FREE_TOOLS: Record<string, string> = {
  'PlacesSearch.search': 'Our own places database',
  'EventsSearch.search': 'Our own events database',
  'AvailabilityCheck.slots': 'Partner reservation systems we are invited to use; no fee to us',
  'AvailabilityCheck.book': 'Partner reservation systems; no fee to us',
  'MpesaStkPush.request': 'The payer pays the venue; we hold no money and the call is free to us',
  'Calendar.invite': 'A calendar invite is free',
};

/**
 * Files that pass a model, search, page or speech call through to another provider without
 * naming a task of their own (spend caps, fixtures, recorders, meters). They add no new call.
 */
export const PASS_THROUGH_FILES: readonly string[] = [
  'services/agents/src/model/fixture-provider.ts',
  'services/agents/src/live/spend-cap.ts',
  'services/agents/eval/run.ts',
  'services/agents/eval/bakeoff/metered.ts',
];

/** Files that implement the model provider interface over the network (one per host shape). */
export const MODEL_ADAPTER_FILES: readonly string[] = ['services/agents/src/model/openai-compat.ts', 'services/agents/src/model/http-provider.ts'];

/**
 * Other files the scan meets that open a connection, or only import a network module, and cost us
 * nothing. Each has a plain reason. A new one must be listed here, or as an adapter above.
 */
export const FREE_NETWORK_FILES: Record<string, string> = {
  'services/notify/src/channels/expo.ts': 'Expo push service: free, no fee per push',
  'services/whatsapp/src/server/http.ts': 'Receives Meta webhooks: a server, it makes no outbound call',
  'apps/api/src/lib/limits.ts': 'Imports isIPv6 only to check an address: opens no connection',
  'apps/api/src/modules/takes/shared.ts': 'Imports isIPv6 only to check an address: opens no connection',
};

/** Every file that may make an outbound network call: the model adapters, each tool's adapter and the free files. */
export function networkFiles(paid: Record<string, PaidToolEntry> = PAID_TOOLS): string[] {
  const out = new Set<string>([...MODEL_ADAPTER_FILES, ...Object.keys(FREE_NETWORK_FILES)]);
  for (const t of Object.values(paid)) for (const f of t.adapters ?? []) out.add(f);
  return [...out].sort();
}

/**
 * The most one model call can cost, in US$: the longest input and output at the given prices, and
 * half again for languages that use more tokens. Same margin as the step estimates in
 * `finder/limits.ts`.
 */
export function maxModelCallUsd(e: ModelTaskEntry, price: { inputPerM: number; outputPerM: number }): number {
  return ((e.maxInputTokens * price.inputPerM + e.maxOutputTokens * price.outputPerM) / 1_000_000) * 1.5;
}
