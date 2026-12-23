import { readFileSync } from 'node:fs';
import { FixtureProvider, RecordingProvider, type RecordingSet } from './fixture-provider.js';
import { FallbackProvider, type ChainHost, type FallbackConfig } from './fallback-provider.js';
import { HttpChatProvider } from './http-provider.js';
import { OpenAICompatProvider, type CompatEndpoint, type JsonMode } from './openai-compat.js';
import { DEFAULT_PRICES, ModelError, type ModelProvider, type ModelTier, type TierPrice } from './provider.js';

/**
 * Builds the model provider from environment variables.
 *
 * TILLY_MODEL_PROVIDER   "fixture" (default) or "http"
 * TILLY_FIXTURES_PATH    JSON file of recordings for the fixture provider
 * TILLY_MODEL_BASE_URL   chat-completions base URL (http provider)
 * TILLY_MODEL_API_KEY    key for that endpoint (never committed)
 * TILLY_MODEL_SMALL / TILLY_MODEL_MEDIUM / TILLY_MODEL_LARGE   model names per tier
 * TILLY_MODEL_PRICES     optional JSON: {"small":{"inputPerM":0.3,"outputPerM":1.5},...}
 * TILLY_RECORD           "1" wraps the http provider so answers can be saved as fixtures
 *
 * "openai-compat" (any /chat/completions host, or our own llama.cpp / vLLM server):
 * TILLY_MODEL_BASE_URL, TILLY_MODEL_API_KEY       defaults for every tier (the key is optional)
 * TILLY_MODEL_SMALL / _MEDIUM / _LARGE             model per tier (medium falls back to small,
 *                                                  large to medium); plan/03 tier S = small, L = large
 * TILLY_MODEL_<TIER>_BASE_URL, _API_KEY           per-tier host and key (TIER = SMALL, MEDIUM, LARGE);
 *                                                  a tier with its own host never gets the default key
 * TILLY_MODEL_<TIER>_JSON_MODE                     "json_object" (default) or "prompt"
 * TILLY_MODEL_<TIER>_VISION                        "1" if that model takes images
 * TILLY_MODEL_VISION, TILLY_MODEL_VISION_BASE_URL, TILLY_MODEL_VISION_API_KEY   model for image jobs
 * TILLY_MODEL_PRICES     may also carry "vision": {"inputPerM":..,"outputPerM":..}
 * TILLY_MODEL_EXTRA_BODY optional JSON merged into every request body (for example {"reasoning_effort":"low"})
 * TILLY_MODEL_NAME       label for reports, for example "deepinfra"
 *
 * The free-host chain (plan/19 row 1.11), used when TILLY_MODEL_PROVIDER=openai-compat and
 * TILLY_MODEL_CHAIN is set. See `chainFromEnv`.
 */
export function providerFromEnv(env: NodeJS.ProcessEnv = process.env, opts: ProviderOptions = {}): ModelProvider {
  // A single host never reads booking replies: only the free-host chain has a list of hosts that passed.
  const bookingReplies = opts.evaluation === true;
  const kind = providerName(env.TILLY_MODEL_PROVIDER);
  const prices = parsePrices(env.TILLY_MODEL_PRICES);

  if (kind === 'fixture') {
    let recordings: RecordingSet = {};
    if (env.TILLY_FIXTURES_PATH) {
      recordings = JSON.parse(readFileSync(env.TILLY_FIXTURES_PATH, 'utf8')) as RecordingSet;
    }
    return new FixtureProvider(recordings, prices);
  }

  if (kind === 'http') {
    const models: Record<ModelTier, string> = {
      small: required(env, 'TILLY_MODEL_SMALL'),
      medium: env.TILLY_MODEL_MEDIUM ?? required(env, 'TILLY_MODEL_SMALL'),
      large: env.TILLY_MODEL_LARGE ?? env.TILLY_MODEL_MEDIUM ?? required(env, 'TILLY_MODEL_SMALL'),
    };
    const http = new HttpChatProvider({
      baseUrl: required(env, 'TILLY_MODEL_BASE_URL'),
      apiKey: required(env, 'TILLY_MODEL_API_KEY'),
      models,
      prices,
      bookingReplies,
    });
    return env.TILLY_RECORD === '1' ? new RecordingProvider(http) : http;
  }

  if (kind === 'openai-compat') {
    if (chainNames(env).length) {
      // The free-host chain. With no usable host, behave as with no model: the rules answer.
      const chain = chainFromEnv(env);
      const p: ModelProvider = chain.provider ?? new FixtureProvider({}, prices);
      return env.TILLY_RECORD === '1' && chain.provider ? new RecordingProvider(p) : p;
    }
    const p = compatFromEnv(env, prices, { bookingReplies });
    return env.TILLY_RECORD === '1' ? new RecordingProvider(p) : p;
  }

  throw new ModelError(`Unknown TILLY_MODEL_PROVIDER "${kind}"`, 'config');
}

export interface ProviderOptions {
  /**
   * The bake-off and the live eval only: made-up replies are sent to a single host to judge it.
   * Never set where real venue replies are read.
   */
  evaluation?: boolean;
}

/**
 * A provider-style setting: trimmed and lowercased; blank or unset means "fixture". Compose passes ""
 * for names the founder has not set, and a stray space must not change the answer.
 */
export function providerName(v: string | undefined): string {
  return (v?.trim() || 'fixture').toLowerCase();
}

/** A setting's value, trimmed; blank counts as unset. */
function setting(env: NodeJS.ProcessEnv, name: string): string | undefined {
  return env[name]?.trim() || undefined;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const v = env[name];
  if (!v) throw new ModelError(`${name} is not set`, 'config');
  return v;
}

/** TILLY_MODEL_PRICES: each tier given must have both prices, as finite numbers of 0 or more. */
export function parsePrices(raw: string | undefined): Record<ModelTier, TierPrice> {
  if (!raw) return DEFAULT_PRICES;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ModelError('TILLY_MODEL_PRICES is not valid JSON', 'config');
  }
  if (!parsed || typeof parsed !== 'object') throw new ModelError('TILLY_MODEL_PRICES must be an object', 'config');
  const out = { ...DEFAULT_PRICES };
  for (const [tier, p] of Object.entries(parsed as Record<string, unknown>)) {
    if (!(tier in DEFAULT_PRICES)) continue;
    const v = p as Partial<TierPrice> | null;
    const ok = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
    if (!v || !ok(v.inputPerM) || !ok(v.outputPerM)) throw new ModelError(`TILLY_MODEL_PRICES.${tier} needs inputPerM and outputPerM as numbers`, 'config');
    out[tier as ModelTier] = { inputPerM: v.inputPerM!, outputPerM: v.outputPerM! };
  }
  return out;
}

const TIERS: ModelTier[] = ['small', 'medium', 'large'];

/** Builds the OpenAI-compatible provider from TILLY_MODEL_* variables. Keys are read here and nowhere else. */
export function compatFromEnv(
  env: NodeJS.ProcessEnv,
  prices: Record<ModelTier, TierPrice> = parsePrices(env.TILLY_MODEL_PRICES),
  opts: { bookingReplies?: boolean } = {},
): OpenAICompatProvider {
  const extraBody = env.TILLY_MODEL_EXTRA_BODY ? (JSON.parse(env.TILLY_MODEL_EXTRA_BODY) as Record<string, unknown>) : undefined;
  const modelFor: Record<ModelTier, string | undefined> = {
    small: env.TILLY_MODEL_SMALL,
    medium: env.TILLY_MODEL_MEDIUM ?? env.TILLY_MODEL_SMALL,
    large: env.TILLY_MODEL_LARGE ?? env.TILLY_MODEL_MEDIUM ?? env.TILLY_MODEL_SMALL,
  };
  const tiers = {} as Record<ModelTier, CompatEndpoint>;
  for (const t of TIERS) {
    const T = t.toUpperCase();
    const model = modelFor[t];
    if (!model) throw new ModelError('TILLY_MODEL_SMALL is not set', 'config');
    const ownUrl = env[`TILLY_MODEL_${T}_BASE_URL`];
    const baseUrl = ownUrl ?? env.TILLY_MODEL_BASE_URL;
    if (!baseUrl) throw new ModelError(`TILLY_MODEL_BASE_URL (or TILLY_MODEL_${T}_BASE_URL) is not set`, 'config');
    tiers[t] = {
      baseUrl,
      model,
      // A tier on its own host gets only its own key, never the default host's.
      apiKey: ownUrl ? env[`TILLY_MODEL_${T}_API_KEY`] : (env[`TILLY_MODEL_${T}_API_KEY`] ?? env.TILLY_MODEL_API_KEY),
      price: prices[t],
      jsonMode: jsonMode(env[`TILLY_MODEL_${T}_JSON_MODE`]),
      vision: env[`TILLY_MODEL_${T}_VISION`] === '1',
      extraBody,
    };
  }
  let vision: CompatEndpoint | undefined;
  if (env.TILLY_MODEL_VISION) {
    const visionPrice = (prices as Record<string, TierPrice | undefined>).vision;
    vision = {
      baseUrl: env.TILLY_MODEL_VISION_BASE_URL ?? tiers.large.baseUrl,
      model: env.TILLY_MODEL_VISION,
      apiKey: env.TILLY_MODEL_VISION_BASE_URL ? env.TILLY_MODEL_VISION_API_KEY : (env.TILLY_MODEL_VISION_API_KEY ?? tiers.large.apiKey),
      price: visionPrice ?? prices.large,
      vision: true,
      extraBody,
    };
  }
  return new OpenAICompatProvider({ tiers, vision, name: env.TILLY_MODEL_NAME ?? 'openai-compat', bookingReplies: opts.bookingReplies ?? false });
}

/**
 * The hosts the chain knows. Base URLs checked against each host's own docs on 8 Dec 2026. There is
 * no default model: model ids change often on free tiers, so each is a setting (TILLY_<HOST>_MODEL).
 */
export const CHAIN_HOSTS: Record<string, { baseUrl: string; keyVar: string }> = {
  groq: { baseUrl: 'https://api.groq.com/openai/v1', keyVar: 'GROQ_API_KEY' },
  cerebras: { baseUrl: 'https://api.cerebras.ai/v1', keyVar: 'CEREBRAS_API_KEY' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', keyVar: 'GEMINI_API_KEY' },
};

/** Free hosts cost nothing: every tier is priced at 0. */
export const FREE_PRICE: TierPrice = { inputPerM: 0, outputPerM: 0 };

/** Per host, a short wait: three slow hosts must still leave time for the rules inside one Ask. */
const CHAIN_TIMEOUT_MS = 8_000;

/** Takes any name/value set, so a caller can hand in one setting on its own. */
export function chainNames(env: Record<string, string | undefined>): string[] {
  return (env.TILLY_MODEL_CHAIN ?? '').split(',').map((h: string) => h.trim().toLowerCase()).filter(Boolean);
}

export interface ChainSetup {
  /** Undefined when no host in the chain has both a key and a model. */
  provider?: FallbackProvider;
  /** Hosts in use, in order. */
  used: string[];
  /** Hosts left out, and why (never a key). */
  skipped: { host: string; why: string }[];
  /** Hosts in use that may read booking replies, in order. */
  bookingHosts: string[];
  /** Hosts in the booking list that may not, and why. */
  bookingRefused: { host: string; why: string }[];
}

/**
 * TILLY_BOOKING_HOSTS is `host:model` pairs, as the bake-off report writes them. A pass belongs to
 * one model, so the model is compared as written (its case matters; the host's name does not).
 */
export function bookingList(raw: string | undefined): { host: string; model?: string }[] {
  return (raw ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const at = part.indexOf(':');
      if (at < 0) return { host: part.toLowerCase() };
      return { host: part.slice(0, at).trim().toLowerCase(), model: part.slice(at + 1).trim() || undefined };
    });
}

/**
 * Builds the free-host chain.
 *
 * TILLY_MODEL_CHAIN        host order, for example "groq,cerebras,gemini"
 * GROQ_API_KEY, CEREBRAS_API_KEY, GEMINI_API_KEY   each host's own key (set on the server only)
 * TILLY_GROQ_MODEL, TILLY_CEREBRAS_MODEL, TILLY_GEMINI_MODEL   model per host (no default)
 * TILLY_GROQ_BASE_URL, ...  optional base URL override
 * TILLY_GROQ_JSON_MODE, ... optional "json_object" (default) or "prompt"
 * TILLY_BOOKING_HOSTS      `host:model` pairs allowed to read booking replies; default none (plan row 1.13)
 * TILLY_MODEL_TIMEOUT_MS   per host, default 8000
 *
 * A host with no key or no model is skipped. Each host gets only its own key, and no retries.
 */
export function chainFromEnv(
  env: NodeJS.ProcessEnv,
  opts: { fetchImpl?: typeof fetch; now?: () => number; onEvent?: FallbackConfig['onEvent'] } = {},
): ChainSetup {
  const names = chainNames(env);
  const timeoutMs = env.TILLY_MODEL_TIMEOUT_MS ? Number(env.TILLY_MODEL_TIMEOUT_MS) : CHAIN_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new ModelError('TILLY_MODEL_TIMEOUT_MS must be a number above 0', 'config');
  const hosts: ChainHost[] = [];
  const skipped: ChainSetup['skipped'] = [];
  const models = new Map<string, string>();
  for (const name of names) {
    const known = CHAIN_HOSTS[name];
    if (!known) throw new ModelError(`TILLY_MODEL_CHAIN names an unknown host "${name}" (known: ${Object.keys(CHAIN_HOSTS).join(', ')})`, 'config');
    if (hosts.some((h) => h.name === name)) continue;
    const H = name.toUpperCase();
    const apiKey = setting(env, known.keyVar);
    const model = setting(env, `TILLY_${H}_MODEL`);
    if (!apiKey) {
      skipped.push({ host: name, why: `${known.keyVar} is not set` });
      continue;
    }
    if (!model) {
      skipped.push({ host: name, why: `TILLY_${H}_MODEL is not set` });
      continue;
    }
    const ep: CompatEndpoint = {
      baseUrl: setting(env, `TILLY_${H}_BASE_URL`) ?? known.baseUrl,
      model,
      apiKey,
      price: FREE_PRICE,
      jsonMode: jsonMode(env[`TILLY_${H}_JSON_MODE`]),
    };
    const provider = new OpenAICompatProvider({
      tiers: { small: ep, medium: ep, large: ep },
      retries: 0,
      timeoutMs,
      name,
      fetchImpl: opts.fetchImpl,
      // Never used with retries 0; a guard so a future change cannot make a person's Ask wait.
      sleep: async () => {
        throw new ModelError('The model chain never waits inside an Ask', 'config');
      },
    });
    hosts.push({ name, provider, apiKey });
    models.set(name, model);
  }
  const listed = bookingList(env.TILLY_BOOKING_HOSTS);
  const passed = (host: string) => listed.some((e) => e.host === host && e.model === models.get(host));
  const bookingHosts = hosts.map((h) => h.name).filter(passed);
  const bookingRefused = [...new Set(listed.map((e) => e.host))]
    .filter((host) => !passed(host))
    .map((host) => ({
      host,
      why: !models.has(host)
        ? 'not a host in use'
        : listed.some((e) => e.host === host && e.model)
          ? 'listed for another model than the one set now'
          : `listed without its model: write ${host}:<model>`,
    }));
  const provider = hosts.length ? new FallbackProvider({ hosts, bookingHosts, now: opts.now, onEvent: opts.onEvent }) : undefined;
  return { provider, used: hosts.map((h) => h.name), skipped, bookingHosts, bookingRefused };
}

function jsonMode(raw: string | undefined): JsonMode | undefined {
  if (!raw) return undefined;
  if (raw === 'json_object' || raw === 'prompt') return raw;
  throw new ModelError(`JSON mode "${raw}" must be json_object or prompt`, 'config');
}
