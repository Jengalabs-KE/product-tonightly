import { readFileSync } from 'node:fs';
import { FixtureProvider, RecordingProvider, type RecordingSet } from './fixture-provider.js';
import { HttpChatProvider } from './http-provider.js';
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
