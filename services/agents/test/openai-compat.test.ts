import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classifyRequest } from '../src/finder/classify.js';
import { readReply } from '../src/booking/reply.js';
import { compatFromEnv, providerFromEnv } from '../src/model/config.js';
import { replayFetch, recordingFetch, type Cassette } from '../src/model/http-cassette.js';
import { OpenAICompatProvider, stripThinking, type CompatEndpoint } from '../src/model/openai-compat.js';
import { ModelError, type ModelRequest, type ModelTier } from '../src/model/provider.js';

const cassette = (name: string): Cassette =>
  JSON.parse(readFileSync(new URL(`./fixtures/openai-compat/${name}.json`, import.meta.url), 'utf8')) as Cassette;

const DI = 'https://api.deepinfra.com/v1/openai';
const LOCAL = 'http://127.0.0.1:8080/v1';
const OR = 'https://openrouter.ai/api/v1';
const GROQ = 'https://api.groq.com/openai/v1';

const same = (ep: CompatEndpoint): Record<ModelTier, CompatEndpoint> => ({ small: ep, medium: ep, large: ep });
const noSleep = async () => {};
const waits: number[] = [];
const recSleep = async (ms: number) => void waits.push(ms);

const req = (over: Partial<ModelRequest> = {}): ModelRequest => ({
  task: 'finder.classify',
  tier: 'small',
  system: 'sys',
  prompt: 'hello',
  json: true,
  recordKey: 'k',
  ...over,
});

describe('OpenAI-compatible provider', () => {
  it('sends the chat-completions shape with JSON mode, the tier model and the key; prices from the tier', async () => {
    const { fetch, seen } = replayFetch(cassette('hosted-json-object'));
    const p = new OpenAICompatProvider({
      tiers: same({ baseUrl: `${DI}/`, model: 'google/gemma-4-26b-a4b-it', apiKey: 'test-key', price: { inputPerM: 0.07, outputPerM: 0.34 } }),
      fetchImpl: fetch,
      name: 'deepinfra',
    });
    const q = await classifyRequest(p, 'sushi in westlands tonight for 4, under 2k each', { city: 'Nairobi', localDate: '2026-12-03', channel: 'app' });
    expect(q.query.area).toBe('Westlands');
    expect(q.query.partySize).toBe(4);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toBe(`${DI}/chat/completions`);
    expect(seen[0]!.headers.authorization).toBe('Bearer test-key');
    expect(seen[0]!.body).toMatchObject({ model: 'google/gemma-4-26b-a4b-it', temperature: 0, stream: false, response_format: { type: 'json_object' } });
    expect(q.response.usage).toEqual({ inputTokens: 412, outputTokens: 88 });
    expect(q.response.costUsd).toBeCloseTo((412 * 0.07 + 88 * 0.34) / 1e6, 12);
    expect(p.name).toBe('deepinfra');
  });

  it('removes <think> blocks from reasoning models before the JSON is read', async () => {
    const { fetch } = replayFetch(cassette('reasoning-think-block'));
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: GROQ, model: 'qwen/qwen3-32b', apiKey: 'k' }), fetchImpl: fetch });
    const r = await readReply(p, 'Friday at 8 is tight, 9 would work for us', 'Table for 6, Fri 8pm');
    expect(r.by).toBe('model');
    expect(r.reply).toEqual({ kind: 'counter', confidence: 0.93, time: '21:00' });
    expect(stripThinking('</think>{"a":1}')).toBe('{"a":1}');
  });

  it('a local server needs no key; when it refuses JSON mode it retries once in prompt mode and remembers', async () => {
    const { fetch, seen } = replayFetch(cassette('local-no-json-mode'));
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: LOCAL, model: 'gemma-4-e4b' }), fetchImpl: fetch, sleep: noSleep });
    const first = await p.complete(req());
    expect(first.text).toContain('"kind":"no"');
    expect(seen[0]!.headers.authorization).toBeUndefined();
    expect(seen[0]!.body.response_format).toBeDefined();
    expect(seen[1]!.body.response_format).toBeUndefined();
    expect(JSON.stringify(seen[1]!.body.messages)).toContain('Reply with one JSON object only');
    await p.complete(req());
    expect(seen[2]!.body.response_format).toBeUndefined(); // remembered
    expect(first.usage.inputTokens).toBeGreaterThan(0); // estimated when the server sends no usage
  });

  it('review fix: a reasoning model cut off mid-thought never yields a "yes" from its draft', async () => {
    for (const name of ['think-cut-off', 'think-unclosed']) {
      const { fetch } = replayFetch(cassette(name));
      const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'qwen3', apiKey: 'k' }), fetchImpl: fetch });
      const r = await readReply(p, 'Should be fine I think, let me confirm later', 'Table for 6, Fri 8pm');
      expect(r.reply, name).toEqual({ kind: 'unclear', confidence: 0 });
    }
    expect(stripThinking('<think>draft {"kind":"yes"}')).toBe('');
  });

  it('review fix: no key text from the host reaches an error message', async () => {
    const p1 = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm', apiKey: 'test-secret-123' }), fetchImpl: replayFetch(cassette('auth-error-echoes-key')).fetch });
    const e1 = await p1.complete(req()).catch((e: Error) => e);
    expect(String(e1)).toMatch(/HTTP 401/);
    expect(String(e1)).not.toContain('test-secret-123');
    const p2 = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm', apiKey: 'test-secret-123' }), fetchImpl: replayFetch(cassette('bad-request-echoes-key')).fetch });
    const e2 = await p2.complete(req({ json: false })).catch((e: Error) => e);
    expect(String(e2)).toContain('[key]');
    expect(String(e2)).not.toContain('test-secret-123');
  });

  it('review fix: a 200 that is not JSON is a bad_json ModelError, not a crash', async () => {
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm' }), fetchImpl: replayFetch(cassette('ok-status-not-json')).fetch });
    await expect(p.complete(req())).rejects.toMatchObject({ code: 'bad_json' });
  });

  it('review fix: the timeout covers a body that never finishes, and retries share one budget', async () => {
    let calls = 0;
    const stalls = (async (_u: unknown, init?: RequestInit) => {
      calls++;
      const signal = init?.signal;
      const body = new ReadableStream({
        start(controller) {
          signal?.addEventListener('abort', () => controller.error(new Error('aborted')));
        },
      });
      return new Response(body, { status: 200 });
    }) as typeof fetch;
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm' }), fetchImpl: stalls, sleep: noSleep, timeoutMs: 20, retries: 2 });
    await expect(p.complete(req())).rejects.toThrow(/timed out/);
    expect(calls).toBe(3);
  });

  it('sends one request unless retries are asked for: the caller books one call, so a retry would pass its budget', async () => {
    let calls = 0;
    const failsTwice = (async () => {
      calls++;
      if (calls <= 2) return new Response(`busy, request ${calls}`, { status: 503 });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }] }), { status: 200 });
    }) as typeof fetch;
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm' }), fetchImpl: failsTwice, sleep: noSleep });
    await expect(p.complete(req())).rejects.toThrow('request 1');
    expect(calls).toBe(1);
  });

  it('retries 429 (honouring Retry-After) and 5xx, then succeeds', async () => {
    waits.length = 0;
    const { fetch, seen } = replayFetch(cassette('rate-limited-then-ok'));
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm', apiKey: 'k' }), fetchImpl: fetch, sleep: recSleep, retries: 2 });
    const r = await p.complete(req({ task: 'finder.extract' }));
    expect(r.text).toBe('{"items":[]}');
    expect(seen).toHaveLength(3);
    expect(waits).toEqual([2000, 1000]);
  });

  it('gives up after the retry limit with an http ModelError (callers fall back safely)', async () => {
    const { fetch, seen } = replayFetch(cassette('always-500'));
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm', apiKey: 'k' }), fetchImpl: fetch, sleep: noSleep, retries: 2 });
    await expect(p.complete(req())).rejects.toMatchObject({ code: 'http' });
    expect(seen).toHaveLength(3);
  });

  it('network errors are retried and then reported as http errors', async () => {
    let n = 0;
    const failing = (async () => {
      n++;
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm' }), fetchImpl: failing, sleep: noSleep, retries: 1 });
    await expect(p.complete(req())).rejects.toThrow(/fetch failed/);
    expect(n).toBe(2);
  });

  it('sends images as content parts to the vision endpoint and joins array replies', async () => {
    const { fetch, seen } = replayFetch(cassette('vision-content-parts'));
    const p = new OpenAICompatProvider({
      tiers: same({ baseUrl: DI, model: 'text-only', apiKey: 'k' }),
      vision: { baseUrl: OR, model: 'google/gemma-4-31b-it', apiKey: 'vk', vision: true },
      fetchImpl: fetch,
    });
    const r = await p.complete(req({ task: 'discovery.read_poster', images: [{ url: 'data:image/jpeg;base64,AAAA' }] }));
    expect(JSON.parse(r.text)).toEqual({ title: 'Amapiano Sundays', date: '2026-12-06', venue: 'Rooftop 44' });
    expect(seen[0]!.headers.authorization).toBe('Bearer vk');
    const content = (seen[0]!.body.messages as { content: unknown }[])[1]!.content as { type: string }[];
    expect(content.map((c) => c.type)).toEqual(['text', 'image_url']);
  });

  it('refuses an image request when no vision model is set', async () => {
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'text-only' }), fetchImpl: replayFetch(cassette('hosted-json-object')).fetch });
    await expect(p.complete(req({ images: [{ url: 'https://x.example/p.jpg' }] }))).rejects.toMatchObject({ code: 'config' });
  });

  it('routes each tier to its own host (S on our server, L hosted)', async () => {
    const { fetch, seen } = replayFetch(cassette('split-hosts'));
    const p = new OpenAICompatProvider({
      tiers: {
        small: { baseUrl: LOCAL, model: 'gemma-4-e4b' },
        medium: { baseUrl: LOCAL, model: 'gemma-4-e4b' },
        large: { baseUrl: DI, model: 'deepseek-ai/DeepSeek-V4-Flash', apiKey: 'k' },
      },
      fetchImpl: fetch,
    });
    await p.complete(req({ tier: 'small' }));
    const l = await p.complete(req({ tier: 'large' }));
    expect(seen.map((s) => s.body.model)).toEqual(['gemma-4-e4b', 'deepseek-ai/DeepSeek-V4-Flash']);
    expect(l.tier).toBe('large');
  });

  it('rejects bad config: missing model, bad URL, key in headers', () => {
    expect(() => new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: '' }) })).toThrow(ModelError);
    expect(() => new OpenAICompatProvider({ tiers: same({ baseUrl: 'api.example', model: 'm' }) })).toThrow(/http/);
    expect(() => new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm', headers: { Authorization: 'x' } }) })).toThrow(/apiKey/);
  });

  it('review fix: recordingFetch never stores a key a host echoes back, or a 401 body, or a key in the URL', async () => {
    const echo = (async (_u: unknown, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('authorization') ?? '';
      return new Response(JSON.stringify({ error: { message: `model not found for ${auth.replace('Bearer ', '')}` } }), { status: 404 });
    }) as typeof fetch;
    const rec = recordingFetch(echo);
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm', apiKey: 'live-secret-987' }), fetchImpl: rec.fetch, sleep: noSleep });
    await p.complete(req()).catch(() => undefined);
    expect(JSON.stringify(rec.exchanges)).not.toContain('live-secret-987');
    expect(JSON.stringify(rec.exchanges)).toContain('[key]');

    const rec401 = recordingFetch(replayFetch(cassette('auth-error-echoes-key')).fetch);
    const p401 = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm', apiKey: 'other-value' }), fetchImpl: rec401.fetch });
    await p401.complete(req()).catch(() => undefined);
    expect(JSON.stringify(rec401.exchanges)).not.toContain('test-secret-123');

    const recUrl = recordingFetch((async () => new Response('{}', { status: 200 })) as typeof fetch);
    await recUrl.fetch('https://host.example/v1/chat/completions?api-key=url-secret-555', { method: 'POST', body: '{}' });
    expect(JSON.stringify(recUrl.exchanges)).not.toContain('url-secret-555');
  });

  it('recordingFetch saves exchanges without any key, ready to commit as a cassette', async () => {
    const inner = replayFetch(cassette('hosted-json-object'));
    const rec = recordingFetch(inner.fetch);
    const p = new OpenAICompatProvider({ tiers: same({ baseUrl: DI, model: 'm', apiKey: 'secret-value' }), fetchImpl: rec.fetch });
    await p.complete(req());
    expect(rec.exchanges).toHaveLength(1);
    expect(JSON.stringify(rec.exchanges)).not.toContain('secret-value');
    expect(rec.exchanges[0]!.response.status).toBe(200);
  });
});

describe('config from environment', () => {
  const base = {
    TILLY_MODEL_PROVIDER: 'openai-compat',
    TILLY_MODEL_BASE_URL: DI,
    TILLY_MODEL_API_KEY: 'k1',
    TILLY_MODEL_SMALL: 'google/gemma-4-26b-a4b-it',
    TILLY_MODEL_LARGE: 'deepseek-ai/DeepSeek-V4-Flash',
  };

  it('builds per-tier endpoints with fallbacks, per-tier overrides and a vision model', () => {
    const p = compatFromEnv({
      ...base,
      TILLY_MODEL_SMALL_BASE_URL: LOCAL,
      TILLY_MODEL_SMALL_API_KEY: '',
      TILLY_MODEL_SMALL_JSON_MODE: 'prompt',
      TILLY_MODEL_VISION: 'google/gemma-4-31b-it',
      TILLY_MODEL_PRICES: '{"small":{"inputPerM":0,"outputPerM":0},"large":{"inputPerM":0.09,"outputPerM":0.18}}',
      TILLY_MODEL_NAME: 'mixed',
    });
    expect(p.name).toBe('mixed');
    expect(p.endpointFor({ tier: 'small' })).toMatchObject({ baseUrl: LOCAL, model: 'google/gemma-4-26b-a4b-it', jsonMode: 'prompt', price: { inputPerM: 0 } });
    expect(p.endpointFor({ tier: 'medium' })).toMatchObject({ baseUrl: DI, model: 'google/gemma-4-26b-a4b-it', apiKey: 'k1' });
    expect(p.endpointFor({ tier: 'large' })).toMatchObject({ model: 'deepseek-ai/DeepSeek-V4-Flash', price: { inputPerM: 0.09 } });
    expect(p.endpointFor({ tier: 'small', images: [{ url: 'x' }] })).toMatchObject({ model: 'google/gemma-4-31b-it', baseUrl: DI, apiKey: 'k1' });
  });

  it('review fix: a tier on its own host never gets the default host\'s key', () => {
    const p = compatFromEnv({ ...base, TILLY_MODEL_LARGE_BASE_URL: 'https://api.other-host.example/v1', TILLY_MODEL_VISION: 'v', TILLY_MODEL_VISION_BASE_URL: 'https://vision.example/v1' });
    expect(p.endpointFor({ tier: 'large' })).toMatchObject({ baseUrl: 'https://api.other-host.example/v1', apiKey: undefined });
    expect(p.endpointFor({ tier: 'small', images: [{ url: 'x' }] }).apiKey).toBeUndefined();
    expect(p.endpointFor({ tier: 'small' }).apiKey).toBe('k1');
    const own = compatFromEnv({ ...base, TILLY_MODEL_LARGE_BASE_URL: 'https://api.other-host.example/v1', TILLY_MODEL_LARGE_API_KEY: 'k2' });
    expect(own.endpointFor({ tier: 'large' }).apiKey).toBe('k2');
  });

  it('providerFromEnv picks it; missing settings are config errors', () => {
    expect(providerFromEnv(base)).toBeInstanceOf(OpenAICompatProvider);
    expect(() => providerFromEnv({ ...base, TILLY_MODEL_SMALL: undefined })).toThrow(/TILLY_MODEL_SMALL/);
    expect(() => providerFromEnv({ ...base, TILLY_MODEL_BASE_URL: undefined })).toThrow(/BASE_URL/);
    expect(() => providerFromEnv({ ...base, TILLY_MODEL_SMALL_JSON_MODE: 'strict' })).toThrow(/JSON mode/);
  });
});
