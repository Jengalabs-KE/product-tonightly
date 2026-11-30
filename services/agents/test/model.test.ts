import { describe, expect, it } from 'vitest';
import { providerFromEnv } from '../src/model/config.js';
import { FixtureProvider, RecordingProvider } from '../src/model/fixture-provider.js';
import { HttpChatProvider } from '../src/model/http-provider.js';
import { ModelError, parseJsonReply, type ModelRequest } from '../src/model/provider.js';

const req: ModelRequest = {
  task: 'finder.classify',
  tier: 'small',
  system: 'Parse the request.',
  prompt: 'rooftop bar westlands',
  json: true,
  recordKey: 'finder.classify:rooftop bar westlands',
};

describe('fixture provider', () => {
  it('plays back a recording and prices the call', async () => {
    const p = new FixtureProvider({ [req.recordKey]: { reply: { ok: true }, inputTokens: 1000, outputTokens: 100 } });
    const res = await p.complete(req);
    expect(JSON.parse(res.text)).toEqual({ ok: true });
    // tier S on the open-model basis: 1000 * 0.08/M + 100 * 0.35/M
    expect(res.costUsd).toBeCloseTo(0.000115, 9);
    expect(p.calls).toHaveLength(1);
  });

  it('fails loudly on a missing recording', async () => {
    const p = new FixtureProvider();
    await expect(p.complete(req)).rejects.toThrow(ModelError);
  });

  it('recording provider stores answers by key', async () => {
    const inner = new FixtureProvider({ [req.recordKey]: { reply: 'hello' } });
    const rec = new RecordingProvider(inner);
    await rec.complete(req);
    expect(rec.recorded[req.recordKey]?.reply).toBe('hello');
  });
});

describe('http chat provider', () => {
  it('sends the chat-completions shape and reads usage', async () => {
    let sent: { url: string; body: Record<string, unknown>; auth: string } | undefined;
    const fakeFetch = (async (url: string, init: RequestInit) => {
      sent = {
        url,
        body: JSON.parse(String(init.body)),
        auth: (init.headers as Record<string, string>).authorization ?? '',
      };
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"a":1}' } }], usage: { prompt_tokens: 50, completion_tokens: 5 } }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const p = new HttpChatProvider({
      baseUrl: 'https://gateway.example/v1/',
      apiKey: 'test-key',
      models: { small: 's-model', medium: 'm-model', large: 'l-model' },
      fetchImpl: fakeFetch,
    });
    const res = await p.complete(req);
    expect(sent?.url).toBe('https://gateway.example/v1/chat/completions');
    expect(sent?.body.model).toBe('s-model');
    expect(sent?.body.response_format).toEqual({ type: 'json_object' });
    expect(sent?.auth).toBe('Bearer test-key');
    expect(res.usage).toEqual({ inputTokens: 50, outputTokens: 5 });
  });

  it('turns HTTP errors into ModelError', async () => {
    const fakeFetch = (async () => new Response('no', { status: 500 })) as unknown as typeof fetch;
    const p = new HttpChatProvider({
      baseUrl: 'https://gateway.example/v1',
      apiKey: 'k',
      models: { small: 's', medium: 'm', large: 'l' },
      fetchImpl: fakeFetch,
    });
    await expect(p.complete(req)).rejects.toThrow(/HTTP 500/);
  });
});

describe('provider config from env', () => {
  it('defaults to the fixture provider', () => {
    expect(providerFromEnv({}).name).toBe('fixture');
  });
  it('builds the http provider when configured', () => {
    const p = providerFromEnv({
      TILLY_MODEL_PROVIDER: 'http',
      TILLY_MODEL_BASE_URL: 'https://gateway.example/v1',
      TILLY_MODEL_API_KEY: 'k',
      TILLY_MODEL_SMALL: 's',
    });
    expect(p.name).toBe('http-chat');
  });
  it('wraps with recording when asked', () => {
    const p = providerFromEnv({
      TILLY_MODEL_PROVIDER: 'http',
      TILLY_MODEL_BASE_URL: 'https://gateway.example/v1',
      TILLY_MODEL_API_KEY: 'k',
      TILLY_MODEL_SMALL: 's',
      TILLY_RECORD: '1',
    });
    expect(p.name).toMatch(/^recording/);
  });
  it('refuses an http provider without a key', () => {
    expect(() => providerFromEnv({ TILLY_MODEL_PROVIDER: 'http', TILLY_MODEL_SMALL: 's' })).toThrow(ModelError);
  });
});

describe('json reply parsing', () => {
  it('accepts fenced JSON', () => {
    expect(parseJsonReply('```json\n{"x": 2}\n```')).toEqual({ x: 2 });
  });
  it('rejects text with no object', () => {
    expect(() => parseJsonReply('sorry')).toThrow(ModelError);
  });
});

describe('tier gate', () => {
  it('gives 30 large turns a day, then tier S, and resets the next day', async () => {
    const { TierGate } = await import('../src/model/tier-gate.js');
    const { ManualClock } = await import('../src/util/clock.js');
    const clock = new ManualClock('2026-12-03T11:00:00Z');
    const g = new TierGate(clock);
    for (let i = 0; i < 30; i++) expect(g.tierFor('u1', 'large')).toBe('large');
    expect(g.tierFor('u1', 'large')).toBe('small');
    expect(g.tierFor('u2', 'large')).toBe('large');
    expect(g.tierFor('u1', 'small')).toBe('small');
    clock.advanceMinutes(24 * 60);
    expect(g.tierFor('u1', 'large')).toBe('large');
  });
});
