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
  /** The files that make the call, relative to `services/agents`. The test checks this list is exact. */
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
  /** US$ a unit costs at the planning price. */
  unitUsd: number;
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
    calledFrom: ['src/finder/classify.ts'],
  },
  'finder.extract': {
    kind: 'model',
    purpose: 'Pull events and places out of a page or post we fetched',
    rung: 'd',
    tier: 'small',
    maxInputTokens: 1710, // 150 system + 6,000 characters / 4 + 60 context
    maxOutputTokens: 600,
    breaker: 'tier_s',
    calledFrom: ['src/finder/extract.ts'],
  },
  'booking.read_reply': {
    kind: 'model',
    purpose: "Read a venue's reply to a booking request, only when the rules cannot",
    rung: 'd',
    tier: 'small',
    maxInputTokens: 500, // 160 system + 1,000 characters / 4 + a request summary of about 400 characters
    maxOutputTokens: 120,
    breaker: 'tier_s',
    calledFrom: ['src/booking/reply.ts'],
  },
  'plan.read_message': {
    kind: 'model',
    purpose: "Read a group member's free-text message about tonight's plan (out, late, other)",
    rung: 'd',
    tier: 'small',
    maxInputTokens: 150, // a short system text + 300 characters / 4
    maxOutputTokens: 60,
    breaker: 'tier_s',
    calledFrom: ['src/plan/manager.ts'],
  },
  'review.draft': {
    kind: 'model',
    purpose: "Turn a person's spoken or typed review into a draft in their own words",
    rung: 'd',
    tier: 'small',
    maxInputTokens: 1200, // 200 system + 4,000 characters / 4 (limits.ts stepEstimates takeDraft)
    maxOutputTokens: 700,
    breaker: 'tier_s',
    calledFrom: ['src/review/helper.ts'],
  },
  'discovery.read_poster': {
    kind: 'model',
    purpose: 'Read a poster photo into event fields (vision). Only the bake-off calls it today',
    rung: 'd',
    tier: 'small',
    maxInputTokens: 1200, // a short system text and prompt, plus the image
    maxOutputTokens: 300,
    breaker: 'tier_s',
    calledFrom: ['eval/bakeoff/harness.ts'],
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
    calledFrom: ['src/finder/router.ts'],
    adapters: ['src/live/web-search.ts'],
  },
  'PageExtract.fetch': {
    kind: 'tool',
    purpose: 'Read one page found by a search, with our own reader (obeys robots.txt, never logs in)',
    rung: 'a',
    breaker: 'pages',
    unit: 'page',
    unitUsd: 0, // our own reader costs nothing per page; a hosted reader would be about $0.004
    maxUnitsPerRequest: 4,
    calledFrom: ['src/finder/router.ts'],
    adapters: ['src/live/page-reader.ts'],
  },
  'SocialSearch.search': {
    kind: 'tool',
    purpose: 'Public posts of public business accounts, official APIs only (level 3). Held: no real call before the platforms approve us',
    rung: 'd',
    breaker: 'social',
    unit: 'pull',
    unitUsd: 0.12,
    maxUnitsPerRequest: 1,
    calledFrom: ['src/finder/router.ts'],
  },
  'SpeechToText.transcribe': {
    kind: 'tool',
    purpose: 'Turn a voice note into text for a Take',
    rung: 'd',
    breaker: 'stt',
    unit: 'minute of audio',
    unitUsd: 0.0007,
    maxUnitsPerRequest: 1, // MAX_VOICE_SECONDS is 60
    calledFrom: ['src/review/take-helper.ts'],
    adapters: ['src/live/stt.ts'],
  },
  'WhatsAppSend.send': {
    kind: 'tool',
    purpose: 'One WhatsApp message to an opted-in venue. Template messages are billed; service replies are free',
    rung: 'a',
    breaker: 'none',
    noBreakerReason: 'Booking messages are never cut (plan section 6b); a booking is never dropped for cost',
    unit: 'template message',
    unitUsd: 0.004,
    calledFrom: ['src/booking/agent.ts'],
  },
  'MapsTravel.travelMinutes': {
    kind: 'tool',
    purpose: 'Travel time between two areas for the plan on the night',
    rung: 'a',
    breaker: 'none',
    noBreakerReason: 'The code has no breaker service for maps yet (a mock today). The plan does not name one: Nilay decides when a maps host is chosen',
    unit: 'route lookup',
    unitUsd: 0.005,
    calledFrom: ['src/plan/manager.ts'],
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
  'src/model/fixture-provider.ts',
  'src/live/spend-cap.ts',
  'eval/run.ts',
  'eval/bakeoff/metered.ts',
];

/** Files that implement the model provider interface over the network (one per host shape). */
export const MODEL_ADAPTER_FILES: readonly string[] = ['src/model/openai-compat.ts', 'src/model/http-provider.ts'];

/** Every file that may make an outbound network call: the model adapters and each tool's adapter. */
export function networkFiles(): string[] {
  const out = new Set<string>(MODEL_ADAPTER_FILES);
  for (const t of Object.values(PAID_TOOLS)) for (const f of t.adapters ?? []) out.add(f);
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
