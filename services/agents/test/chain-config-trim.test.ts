/** Blank and padded settings for the free-host chain count as unset or are trimmed. No real key is used. */
import { describe, expect, it } from 'vitest';
import { describeLive, liveFromEnv } from '../src/live/config.js';
import { chainFromEnv, providerFromEnv, providerName } from '../src/model/config.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';

const FULL: NodeJS.ProcessEnv = {
  TILLY_MODEL_PROVIDER: 'openai-compat',
  TILLY_MODEL_CHAIN: 'groq',
  GROQ_API_KEY: 'fake-groq-key',
  TILLY_GROQ_MODEL: 'groq-test-model',
};

describe('provider name', () => {
  it('trims, lowercases and treats blank as fixture', () => {
    expect(providerName('  OpenAI-Compat ')).toBe('openai-compat');
    expect(providerName('   ')).toBe('fixture');
    expect(providerName(undefined)).toBe('fixture');
  });
  it('a padded provider still turns the chain on (mode, isCompat, providerFromEnv)', () => {
    const env = { ...FULL, TILLY_MODEL_PROVIDER: '  OpenAI-Compat ' };
    expect(liveFromEnv(env).modes.model).toBe('live');
    expect(providerFromEnv(env)).not.toBeInstanceOf(FixtureProvider);
    expect(describeLive(env).chain).toBe('groq ready');
  });
  it('a padded provider with no usable host turns the model off, as unpadded does', () => {
    const env = { ...FULL, GROQ_API_KEY: '', TILLY_MODEL_PROVIDER: ' openai-compat ' };
    expect(liveFromEnv(env).modes.model).toBe('off');
  });
  it('describeLive does not print a blank provider as the model label', () => {
    expect(describeLive({ TILLY_MODEL_PROVIDER: '   ' }).model).toBe('fixture');
    expect(describeLive({ TILLY_MODEL_PROVIDER: ' Off ' }).model).toBe('off');
  });
});

describe('blank chain settings count as unset', () => {
  it('a blank key skips the host', () => {
    const c = chainFromEnv({ ...FULL, GROQ_API_KEY: '   ' });
    expect(c.provider).toBeUndefined();
    expect(c.skipped).toEqual([{ host: 'groq', why: 'GROQ_API_KEY is not set' }]);
  });
  it('a blank model skips the host', () => {
    const c = chainFromEnv({ ...FULL, TILLY_GROQ_MODEL: ' ' });
    expect(c.provider).toBeUndefined();
    expect(c.skipped).toEqual([{ host: 'groq', why: 'TILLY_GROQ_MODEL is not set' }]);
  });
  it('a blank base URL falls back to the host default; a padded key and model are trimmed', async () => {
    const seen: { url: string; auth: string | null; model: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen.push({ url, auth: new Headers(init.headers).get('authorization'), model: JSON.parse(String(init.body)).model });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });
    }) as unknown as typeof fetch;
    const c = chainFromEnv({ ...FULL, GROQ_API_KEY: ' fake-groq-key ', TILLY_GROQ_MODEL: ' groq-test-model ', TILLY_GROQ_BASE_URL: '  ' }, { fetchImpl });
    expect(c.used).toEqual(['groq']);
    await c.provider!.complete({ tier: 'small', system: 's', messages: [{ role: 'user', content: 'hi' }] } as never).catch(() => undefined);
    expect(seen[0]?.url).toMatch(/^https:\/\/api\.groq\.com\/openai\/v1\//);
    expect(seen[0]?.auth).toBe('Bearer fake-groq-key');
    expect(seen[0]?.model).toBe('groq-test-model');
  });
});
