import { readFileSync } from 'node:fs';
import { FixtureProvider, RecordingProvider, type RecordingSet } from './fixture-provider.js';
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
 */
export function providerFromEnv(env: NodeJS.ProcessEnv = process.env): ModelProvider {
  const kind = (env.TILLY_MODEL_PROVIDER ?? 'fixture').toLowerCase();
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
    });
    return env.TILLY_RECORD === '1' ? new RecordingProvider(http) : http;
  }

  if (kind === 'openai-compat') {
    const p = compatFromEnv(env, prices);
    return env.TILLY_RECORD === '1' ? new RecordingProvider(p) : p;
  }

  throw new ModelError(`Unknown TILLY_MODEL_PROVIDER "${kind}"`, 'config');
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
export function compatFromEnv(env: NodeJS.ProcessEnv, prices: Record<ModelTier, TierPrice> = parsePrices(env.TILLY_MODEL_PRICES)): OpenAICompatProvider {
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
  return new OpenAICompatProvider({ tiers, vision, name: env.TILLY_MODEL_NAME ?? 'openai-compat' });
}

function jsonMode(raw: string | undefined): JsonMode | undefined {
  if (!raw) return undefined;
  if (raw === 'json_object' || raw === 'prompt') return raw;
  throw new ModelError(`JSON mode "${raw}" must be json_object or prompt`, 'config');
}
