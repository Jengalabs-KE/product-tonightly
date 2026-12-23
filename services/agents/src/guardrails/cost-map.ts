/**
 * The cost map: one list of every model task, discovery reader and paid tool in our code (the
 * agents package, `apps/api`, the other services, and the discovery service's Python).
 *
 * Each line says which rung of the ladder the call sits on (plan section 6a), how much it may use
 * (tokens for a model, a price per unit for a tool) and which breaker service pays for it. The
 * test `test/cost-map.test.ts` reads the code and fails when it finds a model call, a paid tool or
 * an outbound network file that is not listed here. A new paid call is added here first.
 *
 * The rungs (plan section 6a):
 * - a: rules and stored data, no model, nothing billed by a model. A tool on this rung may still
 *   carry a price a unit (a WhatsApp template, a route lookup): its `unitUsd` says so.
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

/**
 * The breaker service a call is billed to, or `none` when no breaker guards it yet (say why).
 * `discovery_extraction` is the service of the Python page reader (`budget.py`); only the
 * discovery lines use it.
 */
export type BreakerService = Service | 'none' | 'discovery_extraction';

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
  /** Planning allowance, in input tokens, for each image the call sends (a vision call). Left out when there is no image. */
  imageTokens?: number;
}

/**
 * One reader in the discovery service (Python, `services/discovery`). They are not `ModelTask`
 * names, so they are listed here and the test reads the Python text to keep each line true.
 */
export interface DiscoveryReaderEntry extends Base {
  /** Planning price of one page in millionths of a US$, by tier, where the reader bills money. */
  estimateMicroUsd?: Record<string, number>;
  /** The most pages a night, where a page cap (not money) holds the reader. */
  maxPagesPerNight?: number;
  /** The most seconds one page may take, where the reader has a time limit. */
  maxSecondsPerPage?: number;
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
    // 160 system + 1,000 characters / 4 + a request summary of about 400 characters (100) = 510.
    // `readReplyByModel` puts no length limit on `requestSummary`; callers send a short line today.
    maxInputTokens: 510,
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
    maxInputTokens: 1200, // a short system text and prompt (the text only: the image is `imageTokens`)
    imageTokens: 1600, // planning allowance for one poster photo
    maxOutputTokens: 300,
    breaker: 'tier_s',
    calledFrom: ['services/agents/eval/bakeoff/harness.ts'],
  },
};

// ---------- discovery readers (Python) ----------

/**
 * The model readers in `services/discovery` (the nightly page reader). The test reads
 * `extract.py` and `budget.py` and checks every number here.
 */
export const DISCOVERY_READERS: Record<string, DiscoveryReaderEntry> = {
  'discovery.local_reader': {
    purpose: 'Read one page on a small open model on our own server (rung c): `LocalModelProvider`, one page at a time, at night',
    rung: 'c',
    breaker: 'none',
    noBreakerReason: 'It costs no money. The page cap, the time limit and the night window (`LocalReaderBudget`) hold it instead',
    maxPagesPerNight: 500, // LOCAL_MAX_PAGES in budget.py: no setting may ask for more
    maxSecondsPerPage: 300, // LOCAL_MAX_PAGE_SECONDS in budget.py
    calledFrom: ['services/discovery/src/discovery/extract.py'],
  },
  'discovery.batch_reader': {
    purpose: 'Read pages in one hosted batch after the night run (tier S, or tier L for the hard pages)',
    rung: 'd',
    breaker: 'discovery_extraction',
    estimateMicroUsd: { S: 300, L: 6000 }, // ESTIMATE_MICRO_USD in extract.py: one page, 3,000 tokens in and 300 out, at batch prices
    calledFrom: ['services/discovery/src/discovery/extract.py'],
  },
};

/** Python files that open an outbound connection, with the reason each costs nothing (or is listed above). */
export const PYTHON_NETWORK_FILES: Record<string, string> = {
  'services/discovery/src/discovery/extract.py': 'The two readers above: our own server, and the hosted batch',
  'services/discovery/src/discovery/fetch.py': 'Reads public pages with our own fetcher (robots.txt first, no login); no fee',
  'services/discovery/src/discovery/monitor.py': 'Posts an alert to a webhook ops chooses; no fee',
  'services/discovery/src/discovery/trends/guard.py':
    'The gate every Instagram request of the trends job passes; our own saved session, no fee; ships switched off',
  'services/gmaps/tonightly_gmaps/reader.py':
    'Google Maps public place pages and robots.txt, with our own headless browser, logged out, no proxy or paid API; no fee; the source ships paused',
  'services/ingest/tonightly_ingest/categorise.py':
    'Asks the model host set in TILLY_MODEL_* (a free host or a small open model on our own server) about unclear place kinds; no host set, no call; answers cached; at most CATEGORISE_DAILY_CALLS (default 500) calls per answer-cache file. The code does not check that the host is free: a paid host would need its own line here',
  'services/ingest/tonightly_ingest/commons_fetch.py':
    'Wikimedia Commons public API, anonymous, robots.txt first, at most 400 requests a run; no fee; the source ships paused',
  'services/ingest/tonightly_ingest/geofabrik.py':
    'Geofabrik OpenStreetMap extract, public, robots.txt first; no fee; the automatic download ships switched off',
  'services/ingest/tonightly_ingest/google_ids.py':
    'Google Places Text Search asking for the place ID only, which Google lists at no charge (checked 9 Dec 2026); any other field is refused; daily and monthly caps; off unless GOOGLE_PLACES_API_KEY and INGEST_GOOGLE_IDS=on are both set',
  'services/ingest/tonightly_ingest/osm.py': 'OpenStreetMap public data; no fee',
  'services/ingest/tonightly_ingest/overture.py': 'Overture Maps public data; no fee',
  'services/ingest/tonightly_ingest/polite.py':
    'The polite fetcher for open-data downloads (named User-Agent, robots.txt first, back-off); no fee',
  'services/ingest/tonightly_ingest/tiktok_trends_client.py':
    'TikTok Creative Center public trend pages, logged out, robots.txt first; no fee; the source ships paused',
  'services/ingest/tonightly_ingest/wikidata.py': 'Wikidata open data (CC0); no fee; the source ships paused',
  'services/ingest/tonightly_ingest/wikiviews_client.py':
    'Wikimedia pageviews API and robots.txt, anonymous, capped at 400 requests a run; no fee; the source ships paused',
  'services/ingest/tonightly_ingest/youtube.py':
    'YouTube Data API v3 inside its free quota (a daily budget below it); no fee; the terms verdict in the code is forbidden, so it makes no request, and the source ships paused',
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
  'services/agents/src/model/redact.ts',
  'services/agents/src/live/spend-cap.ts',
  // The free-host chain: hands each request to one openai-compat host after another (plan/19 row 1.11).
  'services/agents/src/model/fallback-provider.ts',
  'services/agents/eval/run.ts',
  'services/agents/eval/suites/rules-first.ts',
  'services/agents/eval/bakeoff/metered.ts',
];

/** Files that implement the model provider interface over the network (one per host shape). */
export const MODEL_ADAPTER_FILES: readonly string[] = ['services/agents/src/model/openai-compat.ts', 'services/agents/src/model/http-provider.ts'];

/**
 * Other files the scan meets that open a connection, or only import a network module, and cost us
 * nothing. (An import of only `isIP`, `isIPv4` or `isIPv6` from `node:net` is not a network file: the scan ignores it.) Each has a plain reason. A new one must be listed here, or as an adapter above.
 */
export const FREE_NETWORK_FILES: Record<string, string> = {
  'services/agents/eval/tilly/run.ts': 'Loads the API ask engine from a local file when the eval starts: no network call, eval only',
  'services/notify/src/channels/expo.ts': 'Expo push service: free, no fee per push',
  'services/whatsapp/src/server/http.ts': 'Receives Meta webhooks: a server, it makes no outbound call',
  // Our own Supabase Storage (REST with the service key). They take `fetch` as a default argument.
  'services/agents/src/model/http-cassette.ts': 'Records or replays exchanges for the eval: it wraps the fetch it is given and adds no call of its own',
  'services/agents/src/model/config.ts': 'Builds the free-host chain: passes a test fetch to the openai-compat adapter (listed above) and makes no call of its own; the chain hosts are priced at 0',
  'services/agents/eval/bakeoff/pacing.ts': 'Wraps the fetch it is given to pace the free-host bake-off and wait out 429s: adds no call of its own and never runs in the app',
  'services/agents/eval/bakeoff/compare.ts': 'Hands the bake-off adapter a paced fetch for each free host (priced at zero, spend cap kept): eval only, never runs in the app',
  'apps/api/src/lib/providers.ts': 'Deletes objects in our own Supabase Storage: no fee per call',
  'apps/api/src/modules/ask/voice.ts': 'Voice-note bucket in our own Supabase Storage: no fee per call',
  'apps/api/src/modules/submissions/posters.ts': 'Poster bucket in our own Supabase Storage: no fee per call',
  'apps/api/src/modules/system/uploads.ts': 'One-time upload links in our own Supabase Storage: no fee per call',
  'apps/api/src/modules/whatsapp/adapters.ts': 'Media in our own Supabase Storage: no fee per call (the WhatsApp send itself is the paid tool above)',
  'apps/api/src/modules/system/notify.ts': 'Hands `fetch` to the Expo push channel (expo.ts above): free, no fee per push',
  'apps/api/src/modules/admin/auth.ts': 'Asks our own Supabase auth server whether a staff token is good (one GET to `/auth/v1/user`): no fee per call, and closed while the settings are empty',
  'apps/api/src/modules/admin/index.ts': 'Makes no call of its own: it takes an optional `fetch` and hands it to the staff-token check (auth.ts above)',
};

/**
 * Functions and methods outside an interface that return `Costed<...>` and cost us nothing, by
 * name. A new one must be listed here or under `FREE_TOOLS` / `PAID_TOOLS`.
 */
export const FREE_COST_FUNCTIONS: Record<string, string> = {
  searchEvents: 'The API catalog reads our own events database',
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
  return (((e.maxInputTokens + (e.imageTokens ?? 0)) * price.inputPerM + e.maxOutputTokens * price.outputPerM) / 1_000_000) * 1.5;
}
