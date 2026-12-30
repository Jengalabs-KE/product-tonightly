/**
 * Tilly's live set-up from environment variables. Everything defaults to fixtures, so nothing
 * calls out and nothing costs money until the founder adds a key (plan/03 section 1a rule 6).
 *
 * Code names tiers, never models (decision #33). Hosts and models are config:
 *
 * | Tier | Variables | Notes |
 * | --- | --- | --- |
 * | S, L (chat) | TILLY_MODEL_PROVIDER (fixture, off, http, openai-compat), TILLY_MODEL_BASE_URL, TILLY_MODEL_API_KEY, TILLY_MODEL_SMALL (S), TILLY_MODEL_LARGE (L), TILLY_MODEL_PRICES | `model/config.ts`. Tier S = `small`; tier L = `medium` and `large` |
 * | Free chain | TILLY_MODEL_CHAIN, GROQ_API_KEY, CEREBRAS_API_KEY, GEMINI_API_KEY, TILLY_GROQ_MODEL, TILLY_CEREBRAS_MODEL, TILLY_GEMINI_MODEL, TILLY_BOOKING_HOSTS | With openai-compat. `model/config.ts` `chainFromEnv`; no usable host = mode off (rules) |
 * | STT | TILLY_STT_PROVIDER (fixture, compat, off), TILLY_STT_BASE_URL, TILLY_STT_API_KEY, TILLY_STT_MODEL, TILLY_STT_PRICE_PER_MIN, TILLY_STT_MIN_SECONDS | Any `/audio/transcriptions` host or our own server |
 * | EMB | EMBEDDINGS_URL, EMBEDDINGS_API_KEY, EMBEDDINGS_MODEL | B25's embedder (packages/ranking); the finder uses it through search |
 * | Search | TILLY_SEARCH_PROVIDER (fixture, brave, off), TILLY_BRAVE_API_KEY, TILLY_SEARCH_PRICE_PER_CALL | Brave Search API |
 * | Pages | TILLY_READER (fixture, own, off), TILLY_READER_USER_AGENT, TILLY_READER_OPT_OUT (comma-separated domains) | Our own polite reader |
 *
 * Keys are read here and passed to their adapter only. `describeLive` shows what is set up without them.
 */
import { chainFromEnv, chainNames, providerFromEnv, providerName } from '../model/config.js';
import { ModelError, type ModelProvider } from '../model/provider.js';
import { withRedaction } from '../model/redact.js';
import type { PageExtract, WebSearch } from '../tools/interfaces.js';
import { optedOut } from './opt-out.js';
import { PoliteReader } from './page-reader.js';
import type { PageReadRows } from './page-reads.js';
import { CompatSpeechToText, FixtureSpeechToText, type SpeechToText } from './stt.js';
import { BraveWebSearch } from './web-search.js';

export type Mode = 'fixture' | 'live' | 'off';

export interface LiveSetup {
  model: ModelProvider;
  /** Undefined: use the fixture tools' own web search (the mocks). */
  web?: WebSearch;
  pages?: PageExtract;
  stt?: SpeechToText;
  modes: { model: Mode; search: Mode; pages: Mode; stt: Mode };
  /** Level 2 can run (search and pages are both on). */
  liveWeb: boolean;
}

function mode(v: string | undefined, live: string[], name: string): Mode {
  const k = providerName(v);
  if (k === 'fixture') return 'fixture';
  if (k === 'off') return 'off';
  if (live.includes(k)) return 'live';
  throw new ModelError(`${name} must be one of fixture, off, ${live.join(', ')}`, 'config');
}

export function liveFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  opts: { isOptedOut?: (host: string, url: string) => boolean | Promise<boolean>; pageReads?: PageReadRows; evaluation?: boolean } = {},
): LiveSetup {
  let modelMode = mode(env.TILLY_MODEL_PROVIDER, ['http', 'openai-compat'], 'TILLY_MODEL_PROVIDER');
  // The free-host chain with no host that has both a key and a model: no model, so the rules answer.
  if (modelMode === 'live' && isCompat(env) && chainNames(env).length && !chainFromEnv(env).provider) modelMode = 'off';
  const searchMode = mode(env.TILLY_SEARCH_PROVIDER, ['brave'], 'TILLY_SEARCH_PROVIDER');
  const pagesMode = mode(env.TILLY_READER, ['own'], 'TILLY_READER');
  const sttMode = mode(env.TILLY_STT_PROVIDER, ['compat'], 'TILLY_STT_PROVIDER');

  // Wrapped here too, so a caller that uses `LiveSetup.model` directly (not through createTilly) is covered.
  const model = withRedaction(providerFromEnv(env, { evaluation: opts.evaluation }));

  let web: WebSearch | undefined;
  if (searchMode === 'live') {
    web = new BraveWebSearch({ apiKey: env.TILLY_BRAVE_API_KEY ?? '', pricePerCall: num(env.TILLY_SEARCH_PRICE_PER_CALL, 0.005) });
  }

  let pages: PageExtract | undefined;
  if (pagesMode === 'live') {
    const optOut = (env.TILLY_READER_OPT_OUT ?? '').split(',').filter((d: string) => d.trim()).map((value: string) => ({ scope: 'domain' as const, value }));
    // The reader always says who it is: a different name would disguise it (hard rule 1).
    const ua = env.TILLY_READER_USER_AGENT;
    if (ua !== undefined && !/^PlansyReader\/\S+ \(/.test(ua)) throw new ModelError('TILLY_READER_USER_AGENT must start with "PlansyReader/<version> (" and give a contact', 'config');
    pages = new PoliteReader({
      userAgent: ua,
      reads: opts.pageReads,
      isOptedOut: async (host, url) => optedOut(optOut, host, url) || Boolean(await opts.isOptedOut?.(host, url)),
    });
  }

  let stt: SpeechToText | undefined;
  if (sttMode === 'live') {
    stt = new CompatSpeechToText({
      baseUrl: env.TILLY_STT_BASE_URL ?? '',
      apiKey: env.TILLY_STT_API_KEY,
      model: env.TILLY_STT_MODEL ?? '',
      pricePerMinute: num(env.TILLY_STT_PRICE_PER_MIN, 0.0007),
      minBilledSeconds: num(env.TILLY_STT_MIN_SECONDS, 0),
    });
  } else if (sttMode === 'fixture') stt = new FixtureSpeechToText();

  return {
    model,
    web,
    pages,
    stt,
    modes: { model: modelMode, search: searchMode, pages: pagesMode, stt: sttMode },
    liveWeb: searchMode !== 'off' && pagesMode !== 'off' && (searchMode === 'live') === (pagesMode === 'live'),
  };
}

function isCompat(env: NodeJS.ProcessEnv): boolean {
  return providerName(env.TILLY_MODEL_PROVIDER) === 'openai-compat';
}

function num(v: string | undefined, d: number): number {
  if (v === undefined || v === '') return d;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new ModelError(`Expected a number, got "${v}"`, 'config');
  return n;
}

/** What is switched on, for logs and the health check. Never prints a key or a URL with one. */
export function describeLive(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const host = (u: string | undefined) => {
    if (!u) return 'unset';
    try {
      return new URL(u).host;
    } catch {
      return 'invalid';
    }
  };
  const chain: Record<string, string> = {};
  if (isCompat(env) && chainNames(env).length) {
    const c = chainFromEnv(env);
    chain.chain = [...c.used.map((h) => `${h} ready`), ...c.skipped.map((s) => `${s.host} skipped (${s.why})`)].join(', ') || 'none';
    chain.bookingHosts = c.bookingHosts.join(', ') || 'none (rules or a person)';
    if (c.bookingRefused.length) chain.bookingRefused = c.bookingRefused.map((r) => `${r.host} (${r.why})`).join(', ');
  }
  return {
    model: `${providerName(env.TILLY_MODEL_PROVIDER)}${env.TILLY_MODEL_BASE_URL ? ` @ ${host(env.TILLY_MODEL_BASE_URL)}` : ''}`,
    ...chain,
    tierS: env.TILLY_MODEL_SMALL ? 'set' : 'unset',
    tierL: env.TILLY_MODEL_LARGE ?? env.TILLY_MODEL_MEDIUM ? 'set' : 'falls back to S',
    stt: `${env.TILLY_STT_PROVIDER ?? 'fixture'}${env.TILLY_STT_BASE_URL ? ` @ ${host(env.TILLY_STT_BASE_URL)}` : ''}`,
    emb: env.EMBEDDINGS_URL ? `@ ${host(env.EMBEDDINGS_URL)}` : 'text search only',
    search: env.TILLY_SEARCH_PROVIDER ?? 'fixture',
    pages: env.TILLY_READER ?? 'fixture',
  };
}
