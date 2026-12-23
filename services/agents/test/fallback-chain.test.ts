/**
 * The free-host chain (plan/19 row 1.11): Groq, then Cerebras, then Gemini, moving on at each
 * host's limit with no waiting. Every host is faked; no real key is used anywhere.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/log.js';
import { BookingAgent, type BookingRequest } from '../src/booking/agent.js';
import { readReply } from '../src/booking/reply.js';
import { TapRegistry } from '../src/guardrails/approval.js';
import { MVP_LIMITS, UserQuota } from '../src/finder/limits.js';
import { Finder } from '../src/finder/router.js';
import { describeLive, liveFromEnv } from '../src/live/config.js';
import { CHAIN_HOSTS, chainFromEnv, providerFromEnv } from '../src/model/config.js';
import { FallbackProvider } from '../src/model/fallback-provider.js';
import { RedactingModel } from '../src/model/redact.js';
import { FixtureProvider } from '../src/model/fixture-provider.js';
import { ModelError, type ModelRequest } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const KEYS = { groq: 'fake-groq-key-111', cerebras: 'fake-cerebras-key-222', gemini: 'fake-gemini-key-333' };

const FULL_ENV: NodeJS.ProcessEnv = {
  TILLY_MODEL_PROVIDER: 'openai-compat',
  TILLY_MODEL_CHAIN: 'groq,cerebras,gemini',
  GROQ_API_KEY: KEYS.groq,
  CEREBRAS_API_KEY: KEYS.cerebras,
  GEMINI_API_KEY: KEYS.gemini,
  TILLY_GROQ_MODEL: 'groq-test-model',
  TILLY_CEREBRAS_MODEL: 'cerebras-test-model',
  TILLY_GEMINI_MODEL: 'gemini-test-model',
};

/** liveFromEnv wraps the model in the redactor; the tests look at what is inside. */
const unwrap = (m: unknown) => (m instanceof RedactingModel ? m.inner : m);

type Reply = Response | 'network' | 'hang' | ((init: RequestInit) => Response);
const HOST_OF: Record<string, keyof typeof KEYS> = {
  'api.groq.com': 'groq',
  'api.cerebras.ai': 'cerebras',
  'generativelanguage.googleapis.com': 'gemini',
};

const ok = (content = '{"ok":true}') =>
  new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 50, completion_tokens: 10 } }), { status: 200 });
const status = (s: number, body = '{"error":{"message":"nope"}}', headers: Record<string, string> = {}) => () => new Response(body, { status: s, headers });

/** A fake set of hosts. Each host answers from its own script (the last entry repeats). */
function fakeHosts(script: Partial<Record<keyof typeof KEYS, Reply[]>>) {
  const calls: { host: keyof typeof KEYS; url: string; auth: string | null; model: string }[] = [];
  const fetchImpl = (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const host = HOST_OF[url.host];
    if (!host) throw new Error(`unexpected host ${url.host}`);
    calls.push({ host, url: url.toString(), auth: new Headers(init.headers).get('authorization'), model: JSON.parse(String(init.body)).model });
    const list = script[host] ?? [ok()];
    const r = list.length > 1 ? list.shift()! : list[0]!;
    if (r === 'network') throw new TypeError('fetch failed: connect ECONNREFUSED');
    if (r === 'hang') {
      return new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    }
    return typeof r === 'function' ? r(init) : r.clone();
  }) as typeof fetch;
  return { fetchImpl, calls };
}

const ask: ModelRequest = { task: 'finder.classify', tier: 'small', system: 'sys', prompt: 'rooftop bar', json: true, recordKey: 'k' };

function chain(script: Parameters<typeof fakeHosts>[0], env: NodeJS.ProcessEnv = FULL_ENV, now?: () => number) {
  const web = fakeHosts(script);
  const c = chainFromEnv(env, { fetchImpl: web.fetchImpl, now });
  return { ...web, provider: c.provider!, setup: c };
}

describe('free-host chain: order and moving on', () => {
  it('Groq 429 sends the same Ask to Cerebras, and Cerebras 429 to Gemini, with no sleep', async () => {
    const { provider, calls } = chain({ groq: [status(429)()], cerebras: [status(429)()], gemini: [ok('{"from":"gemini"}')] });
    const t0 = Date.now();
    const res = await provider.complete(ask);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(res.text).toBe('{"from":"gemini"}');
    expect(calls.map((c) => c.host)).toEqual(['groq', 'cerebras', 'gemini']);
    expect(calls.map((c) => c.model)).toEqual(['groq-test-model', 'cerebras-test-model', 'gemini-test-model']);
    // One call per host: no retry on the same host.
    expect(calls).toHaveLength(3);
  });

  it('uses the base URLs from the hosts docs by default, and an override when set', async () => {
    const { calls, provider } = chain({});
    await provider.complete(ask);
    expect(calls[0]!.url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(CHAIN_HOSTS.cerebras!.baseUrl).toBe('https://api.cerebras.ai/v1');
    expect(CHAIN_HOSTS.gemini!.baseUrl).toBe('https://generativelanguage.googleapis.com/v1beta/openai');
    const seen: string[] = [];
    const c = chainFromEnv({ ...FULL_ENV, TILLY_MODEL_CHAIN: 'gemini', TILLY_GEMINI_BASE_URL: 'https://proxy.example/v1' }, {
      fetchImpl: (async (u: string | URL) => {
        seen.push(String(u));
        return ok();
      }) as typeof fetch,
    });
    await c.provider!.complete(ask);
    expect(seen).toEqual(['https://proxy.example/v1/chat/completions']);
  });

  const failures: [string, Reply][] = [
    ['5xx', status(503)()],
    ['network error', 'network'],
    ['401', status(401)()],
    ['403', status(403)()],
    ['quota refusal sent as 400', status(400, '{"error":{"message":"You exceeded your current quota"}}')()],
  ];
  for (const [label, reply] of failures) {
    it(`moves on after a ${label}`, async () => {
      const { provider, calls } = chain({ groq: [reply], cerebras: [ok('{"from":"cerebras"}')] });
      expect((await provider.complete(ask)).text).toBe('{"from":"cerebras"}');
      expect(calls.map((c) => c.host)).toEqual(['groq', 'cerebras']);
    });
  }

  it('moves on after a time-out', async () => {
    const { provider, calls } = chain({ groq: ['hang'], cerebras: [ok('{"from":"cerebras"}')] }, { ...FULL_ENV, TILLY_MODEL_TIMEOUT_MS: '20' });
    expect((await provider.complete(ask)).text).toBe('{"from":"cerebras"}');
    expect(calls.map((c) => c.host)).toEqual(['groq', 'cerebras']);
  });

  it('throws ModelError when every host fails', async () => {
    const { provider } = chain({ groq: [status(429)()], cerebras: [status(500)()], gemini: ['network'] });
    await expect(provider.complete(ask)).rejects.toThrow(ModelError);
  });

  it('all hosts failing gives the person a rules answer, not an error', async () => {
    const { provider, calls } = chain({ groq: [status(429)()], cerebras: [status(502)()], gemini: [status(403)()] });
    const clock = new ManualClock('2026-12-03T11:00:00Z');
    const ids = new CounterIds();
    const finder = new Finder({ model: provider, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock) });
    const user: UserContext = { userId: 'u1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };
    const answer = await finder.ask(user, 'somewhere to go with friends, nothing too loud, not too pricey');
    expect(answer.kind).not.toBe('error');
    expect(['options', 'clarify', 'no_results']).toContain(answer.kind);
    expect(calls.length).toBeGreaterThan(0);
  });
});

describe('free-host chain: resting hosts', () => {
  it('skips a host that hit its limit until its Retry-After passes, then uses it again', async () => {
    let t = 1_000_000;
    const { provider, calls } = chain({ groq: [status(429, '{}', { 'retry-after': '120' })(), ok('{"from":"groq"}')], cerebras: [ok('{"from":"cerebras"}')] }, FULL_ENV, () => t);
    expect((await provider.complete(ask)).text).toBe('{"from":"cerebras"}');
    t += 60_000;
    expect((await provider.complete(ask)).text).toBe('{"from":"cerebras"}');
    expect(calls.map((c) => c.host)).toEqual(['groq', 'cerebras', 'cerebras']);
    expect(provider.status()[0]).toMatchObject({ host: 'groq', resting: true });
    t += 61_000;
    expect((await provider.complete(ask)).text).toBe('{"from":"groq"}');
    expect(calls.map((c) => c.host)).toEqual(['groq', 'cerebras', 'cerebras', 'groq']);
  });

  it('rests a limited host for a default time when it gives no Retry-After', async () => {
    let t = 0;
    const { provider, calls } = chain({ groq: [status(429)(), ok()], cerebras: [ok()] }, FULL_ENV, () => t);
    await provider.complete(ask);
    t = 59_000;
    await provider.complete(ask);
    t = 61_000;
    await provider.complete(ask);
    expect(calls.map((c) => c.host)).toEqual(['groq', 'cerebras', 'cerebras', 'groq']);
  });

  it('does not rest a host after a plain 400 (the next Ask may be fine)', async () => {
    const { provider, calls } = chain({ groq: [status(400)(), ok()], cerebras: [ok()] });
    await provider.complete(ask);
    await provider.complete(ask);
    expect(calls.map((c) => c.host)).toEqual(['groq', 'cerebras', 'groq']);
  });
});

describe('free-host chain: settings', () => {
  it('skips a host with no key or no model', () => {
    const env = { ...FULL_ENV, GROQ_API_KEY: '', TILLY_CEREBRAS_MODEL: undefined };
    const c = chainFromEnv(env);
    expect(c.used).toEqual(['gemini']);
    expect(c.skipped).toEqual([
      { host: 'groq', why: 'GROQ_API_KEY is not set' },
      { host: 'cerebras', why: 'TILLY_CEREBRAS_MODEL is not set' },
    ]);
  });

  it('with no usable host, the model is off and the rules answer', () => {
    const env = { TILLY_MODEL_PROVIDER: 'openai-compat', TILLY_MODEL_CHAIN: 'groq,cerebras,gemini' };
    expect(chainFromEnv(env).provider).toBeUndefined();
    const live = liveFromEnv(env);
    expect(live.modes.model).toBe('off');
    expect(unwrap(live.model)).toBeInstanceOf(FixtureProvider);
  });

  it('no settings at all behaves as today (fixtures)', () => {
    const live = liveFromEnv({});
    expect(live.modes.model).toBe('fixture');
    expect(providerFromEnv({})).toBeInstanceOf(FixtureProvider);
  });

  // Compose passes every new name as "" when .env.staging does not set it.
  const COMPOSE_EMPTY: NodeJS.ProcessEnv = {
    TILLY_MODEL_PROVIDER: '',
    TILLY_MODEL_CHAIN: '',
    GROQ_API_KEY: '',
    CEREBRAS_API_KEY: '',
    GEMINI_API_KEY: '',
    TILLY_GROQ_MODEL: '',
    TILLY_CEREBRAS_MODEL: '',
    TILLY_GEMINI_MODEL: '',
    TILLY_BOOKING_HOSTS: '',
  };

  it('every compose name set to "" behaves as unset (fixtures, no throw)', () => {
    const live = liveFromEnv(COMPOSE_EMPTY);
    expect(live.modes.model).toBe('fixture');
    expect(unwrap(live.model)).toBeInstanceOf(FixtureProvider);
    expect(providerFromEnv(COMPOSE_EMPTY)).toBeInstanceOf(FixtureProvider);
    expect(describeLive(COMPOSE_EMPTY).model).toBe('fixture');
  });

  it('an empty TILLY_MODEL_PROVIDER switches off even with the chain and keys filled in', () => {
    const env = { ...FULL_ENV, TILLY_MODEL_PROVIDER: '' };
    expect(liveFromEnv(env).modes.model).toBe('fixture');
    expect(providerFromEnv(env)).toBeInstanceOf(FixtureProvider);
  });

  it('openai-compat with the optional names empty skips that host and books nowhere', () => {
    const env = { ...FULL_ENV, TILLY_BOOKING_HOSTS: '', GEMINI_API_KEY: '', TILLY_CEREBRAS_MODEL: '' };
    const live = liveFromEnv(env);
    expect(live.modes.model).toBe('live');
    const c = chainFromEnv(env);
    expect(c.used).toEqual(['groq']);
    expect(c.skipped.map((s) => s.host)).toEqual(['cerebras', 'gemini']);
    expect(describeLive(env).bookingHosts).toBe('none (rules or a person)');
  });

  it('a wrong non-empty provider name still throws', () => {
    expect(() => liveFromEnv({ TILLY_MODEL_PROVIDER: 'bogus' })).toThrow(/must be one of/);
    expect(() => providerFromEnv({ TILLY_MODEL_PROVIDER: 'bogus' })).toThrow(/Unknown TILLY_MODEL_PROVIDER/);
  });

  it('a full chain starts and counts as live', () => {
    const live = liveFromEnv(FULL_ENV);
    expect(live.modes.model).toBe('live');
    expect(unwrap(live.model)).toBeInstanceOf(FallbackProvider);
    expect(live.model.name).toBe('chain(groq,cerebras,gemini)');
  });

  it('a typo in the chain fails loudly at start', () => {
    expect(() => chainFromEnv({ ...FULL_ENV, TILLY_MODEL_CHAIN: 'groq,grok' })).toThrow(/unknown host "grok"/);
  });
});

describe('free-host chain: keys', () => {
  it('each host receives only its own key', async () => {
    const { provider, calls } = chain({ groq: [status(429)()], cerebras: [status(429)()], gemini: [ok()] });
    await provider.complete(ask);
    for (const c of calls) expect(c.auth).toBe(`Bearer ${KEYS[c.host]}`);
  });

  it('no key shows in errors, events or describeLive, even when a host echoes it', async () => {
    const echo = (init: RequestInit) => new Response(`bad key ${new Headers(init.headers).get('authorization')} and ${KEYS.cerebras}`, { status: 400 });
    const events: string[] = [];
    const web = fakeHosts({ groq: [echo], cerebras: [echo], gemini: [status(500, `oops ${KEYS.gemini}`)()] });
    const c = chainFromEnv(FULL_ENV, { fetchImpl: web.fetchImpl, onEvent: (e) => events.push(e.reason) });
    const err = await c.provider!.complete(ask).catch((e: Error) => e);
    expect(err).toBeInstanceOf(ModelError);
    const all = [String((err as Error).message), JSON.stringify(err), ...events, JSON.stringify(describeLive(FULL_ENV))].join('\n');
    for (const k of Object.values(KEYS)) expect(all).not.toContain(k);
    expect(describeLive(FULL_ENV)).toMatchObject({ chain: 'groq ready, cerebras ready, gemini ready', bookingHosts: 'none (rules or a person)' });
  });
});

describe('free-host chain: booking replies', () => {
  const req: BookingRequest = {
    planId: 'plan_1',
    organiserId: 'u_org',
    venueId: 'pl_009',
    start: '2026-12-04T17:00:00Z',
    windowFrom: '2026-12-04T16:30:00Z',
    windowTo: '2026-12-04T18:00:00Z',
    partySize: 6,
    guestFirstName: 'Amani',
  };

  it('with TILLY_BOOKING_HOSTS empty, no booking reply reaches a free host and nothing is confirmed', async () => {
    const { provider, calls } = chain({ groq: [ok('{"kind":"yes","confidence":0.99}')], cerebras: [ok('{"kind":"yes","confidence":0.99}')], gemini: [ok('{"kind":"yes","confidence":0.99}')] });
    // The rules still read a clear reply.
    const clear = await readReply(provider, 'We are fully booked tonight', 'table for 6');
    expect(clear).toMatchObject({ by: 'rules', reply: { kind: 'full' } });
    expect(calls).toHaveLength(0);
    // A reply the rules cannot read is not sent to any free host: it is unclear.
    await expect(readReply(provider, 'Should be fine I think', 'table for 6')).resolves.toMatchObject({ by: 'rules', reply: { kind: 'unclear' } });
    expect(calls).toHaveLength(0);

    const clock = new ManualClock('2026-12-03T11:00:00Z');
    const ids = new CounterIds();
    const taps = new TapRegistry(clock, ids);
    const agent = new BookingAgent({ tools: createMockTools(clock, ids), taps: taps.verifier(), audit: new AuditLog(clock), clock, ids, model: provider });
    const b = await agent.create(req);
    await agent.handle(b.id, { type: 'user_tap', approvalId: taps.issue({ userId: 'u_org', action: 'send_booking_request', subjectId: b.id, scope: agent.approvalScope(b.id, 'send_booking_request') }).id });
    await agent.handle(b.id, { type: 'venue_reply', text: 'Should be fine I think' });
    expect(b.state).not.toBe('confirmed');
    expect(calls).toHaveLength(0);
  });

  it('a host named in TILLY_BOOKING_HOSTS may read booking replies; the others still may not', async () => {
    const { provider, calls } = chain({ groq: [ok('{"kind":"unclear","confidence":0.2}')], cerebras: [ok('{"kind":"unclear","confidence":0.2}')] }, { ...FULL_ENV, TILLY_BOOKING_HOSTS: 'cerebras:cerebras-test-model' });
    await readReply(provider, 'Should be fine I think', 'table for 6');
    expect(calls.map((c) => c.host)).toEqual(['cerebras']);
  });
});

describe('free-host chain: booking strikes expire', () => {
  const DAY = 86_400_000;

  it('two strikes within a day stop a host; a strike older than a day no longer counts', async () => {
    let t = 0;
    const env = { ...FULL_ENV, TILLY_BOOKING_HOSTS: 'groq:groq-test-model,cerebras:cerebras-test-model' };
    const { provider } = chain({ groq: [ok('{"kind":"yes","confidence":0.99}')], cerebras: [ok('{"kind":"full","confidence":0.95}')] }, env, () => t);
    const groq = () => (provider as FallbackProvider).status()[0]!.forBookings;
    const refusal = () => readReply(provider, 'Booked out on Friday, sorry about that.', 'table for 6');

    await refusal();
    t = DAY;
    await refusal();
    expect(groq()).toBe(true); // the first strike is a day old
    t = DAY + 3_600_000;
    await refusal();
    expect(groq()).toBe(false); // two within a day
    t = 2 * DAY;
    expect(groq()).toBe(true); // one of them has aged out
  });
});

describe('free-host chain: cost and limits', () => {
  it('free hosts cost 0', async () => {
    const { provider } = chain({});
    const res = await provider.complete(ask);
    expect(res.costUsd).toBe(0);
    expect(res.usage.inputTokens).toBe(50);
  });

  it('the per-person daily limit still holds with the chain', async () => {
    const { provider, calls } = chain({});
    const clock = new ManualClock('2026-12-03T11:00:00Z');
    const ids = new CounterIds();
    const finder = new Finder({ model: provider, tools: createMockTools(clock, ids), clock, ids, audit: new AuditLog(clock) });
    (finder.quota as UserQuota).setUsed('u1', 'requests', MVP_LIMITS.requestsPerDay);
    const user: UserContext = { userId: 'u1', city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false };
    expect((await finder.ask(user, 'rooftop bar in Westlands')).kind).toBe('rate_limited');
    expect(calls).toHaveLength(0);
  });
});

describe('staging wiring carries names only, empty by default', () => {
  const ROOT = join(__dirname, '..', '..', '..');
  const compose = readFileSync(join(ROOT, 'infra/staging/compose.yaml'), 'utf8');
  const example = readFileSync(join(ROOT, 'infra/staging/staging.env.example'), 'utf8');
  const NAMES = [
    'TILLY_MODEL_PROVIDER',
    'TILLY_MODEL_CHAIN',
    'GROQ_API_KEY',
    'CEREBRAS_API_KEY',
    'GEMINI_API_KEY',
    'TILLY_GROQ_MODEL',
    'TILLY_CEREBRAS_MODEL',
    'TILLY_GEMINI_MODEL',
    'TILLY_BOOKING_HOSTS',
  ];
  it('compose passes each name to api and worker with an empty default', () => {
    for (const n of NAMES) expect(compose).toContain(`  ${n}: \${${n}:-}`);
    // The worker takes the shared api settings.
    expect(compose).toMatch(/worker:[\s\S]*?<<: \*api-env/);
  });
  it('the example lists names with no values', () => {
    for (const n of NAMES) expect(example).toMatch(new RegExp(`^${n}=$`, 'm'));
  });
});
