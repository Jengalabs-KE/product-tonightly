/**
 * Free-host bake-off (plan/19 row 1.13): host list, pacing, per-host verdict and the comparison report.
 * Every host is a fake over `fetch`; no key, no network, and a fake clock so nothing waits.
 */
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FixtureProvider } from '../../src/model/fixture-provider.js';
import type { ModelProvider, ModelRequest, ModelResponse } from '../../src/model/provider.js';
import { CASES } from '../cases.js';
import { bookingVerdict, buildComparison, comparisonMarkdown, redactKeys, runHosts } from './compare.js';
import { runBakeoff } from './harness.js';
import { HOSTS, parseHostList, planHosts } from './hosts.js';
import { runFromEnv } from './hosts-run.js';
import { Pacer, pacedFetch, parseRetryAfterMs, type PaceClock } from './pacing.js';
import { offlineRecordings } from './recordings.js';
import { VENUE_REPLY_SET } from './sets/venue-replies.js';

const KEYS = { GROQ_API_KEY: 'gsk_made_up_groq_key_0001', CEREBRAS_API_KEY: 'csk-made-up-cerebras-key-0002', GEMINI_API_KEY: 'AIza-made-up-gemini-key-0003' };
const FULL_ENV: NodeJS.ProcessEnv = {
  ...KEYS,
  TILLY_GROQ_MODEL: 'groq-model-under-test',
  TILLY_CEREBRAS_MODEL: 'cerebras-model-under-test',
  TILLY_GEMINI_MODEL: 'gemini-model-under-test',
};

class FakeClock implements PaceClock {
  t = 0;
  readonly sleeps: number[] = [];
  now() {
    return this.t;
  }
  async sleep(ms: number) {
    this.sleeps.push(ms);
    this.t += ms;
  }
}

// ----- fake hosts -----

/** Remembers each answer a careful model gave, by task, to play it back over HTTP. */
class Capture implements ModelProvider {
  readonly name = 'capture';
  readonly answers = new Map<string, { text: string; task: string }>();
  constructor(private readonly inner: ModelProvider) {}
  async complete(req: ModelRequest): Promise<ModelResponse> {
    const res = await this.inner.complete(req);
    this.answers.set(`${req.system}\n---\n${req.prompt}`, { text: res.text, task: req.task });
    return res;
  }
}

interface Ctx {
  /** 1 for the first request this host gets. */
  n: number;
  task?: string;
  auth: string;
}
interface Reply {
  status?: number;
  text?: string;
  headers?: Record<string, string>;
  /** Raw body (an error page). */
  body?: string;
}
type Handler = (c: Ctx) => Reply | undefined;
interface Hit {
  host: string;
  auth: string;
  model: string;
  body: string;
}

let answers: Map<string, { text: string; task: string }>;

beforeAll(async () => {
  const capture = new Capture(new FixtureProvider(offlineRecordings()));
  await runBakeoff(capture, { suites: ['finder', 'replies', 'booking', 'takes'] });
  answers = capture.answers;
});

/** One fake internet: each host name goes to its own handler, and every request is logged. */
function fakeNet(handlers: Partial<Record<string, Handler>>, hits: Hit[] = []): typeof fetch {
  const counts = new Map<string, number>();
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const host = new URL(String(url)).hostname;
    const bodyText = String(init?.body);
    const body = JSON.parse(bodyText) as { model: string; messages: { content: string }[] };
    const auth = new Headers(init?.headers).get('authorization') ?? '';
    hits.push({ host, auth, model: body.model, body: bodyText });
    const n = (counts.get(host) ?? 0) + 1;
    counts.set(host, n);
    const known = answers.get(`${body.messages[0]!.content}\n---\n${body.messages[1]!.content}`);
    const special = handlers[host]?.({ n, task: known?.task, auth });
    if (special?.body !== undefined) return new Response(special.body, { status: special.status ?? 500, headers: special.headers });
    if (special?.status && special.status >= 400) return new Response(JSON.stringify({ error: { message: special.text ?? 'error' } }), { status: special.status, headers: special.headers });
    const text = special?.text ?? known?.text;
    if (text === undefined) return new Response(JSON.stringify({ error: { message: 'unknown prompt' } }), { status: 404 });
    return new Response(JSON.stringify({ model: body.model, choices: [{ message: { role: 'assistant', content: text } }], usage: { prompt_tokens: 400, completion_tokens: 60 } }), { status: 200 });
  }) as typeof fetch;
}

const LINE_ALL = 'TILLY_BOOKING_HOSTS=groq:groq-model-under-test,cerebras:cerebras-model-under-test,gemini:gemini-model-under-test';
const GROQ = 'api.groq.com';
const CEREBRAS = 'api.cerebras.ai';
const GEMINI = 'generativelanguage.googleapis.com';
const BOOKING_SUITES = ['replies', 'booking'] as const;

const plans = (env: NodeJS.ProcessEnv = FULL_ENV) => planHosts({ ...env, TILLY_BAKEOFF_GROQ_RPM: '30', TILLY_BAKEOFF_CEREBRAS_RPM: '30', TILLY_BAKEOFF_GEMINI_RPM: '30' });

describe('the host list', () => {
  it('builds the three free hosts from the shared names', () => {
    const p = planHosts(FULL_ENV);
    expect(p.map((x) => x.id)).toEqual(['groq', 'cerebras', 'gemini']);
    expect(p.map((x) => x.action)).toEqual(['run', 'run', 'run']);
    expect(p.map((x) => x.baseUrl)).toEqual(['https://api.groq.com/openai/v1', 'https://api.cerebras.ai/v1', 'https://generativelanguage.googleapis.com/v1beta/openai']);
    expect(p.map((x) => x.model)).toEqual(['groq-model-under-test', 'cerebras-model-under-test', 'gemini-model-under-test']);
    expect(HOSTS.groq.keyVar).toBe('GROQ_API_KEY');
    expect(HOSTS.cerebras.modelVar).toBe('TILLY_CEREBRAS_MODEL');
    expect(HOSTS.gemini.keyVar).toBe('GEMINI_API_KEY');
  });

  it('a host with no key or no model is "not run", and the reason names the variable, never a value', async () => {
    const env = { GROQ_API_KEY: '', CEREBRAS_API_KEY: KEYS.CEREBRAS_API_KEY, GEMINI_API_KEY: KEYS.GEMINI_API_KEY, TILLY_GROQ_MODEL: 'm', TILLY_GEMINI_MODEL: 'g' };
    const p = planHosts(env);
    expect(p[0]).toMatchObject({ id: 'groq', action: 'not_run', reason: 'GROQ_API_KEY not set' });
    expect(p[1]).toMatchObject({ id: 'cerebras', action: 'not_run', reason: 'TILLY_CEREBRAS_MODEL not set' });
    expect(p[2]).toMatchObject({ id: 'gemini', action: 'run' });
    const hits: Hit[] = [];
    const results = await runHosts(p, { fetchImpl: fakeNet({}, hits), clock: new FakeClock(), suites: [...BOOKING_SUITES] });
    expect(results.map((r) => r.status)).toEqual(['not_run', 'not_run', expect.stringMatching(/pass|fail|incomplete/)]);
    expect(results[0]).toMatchObject({ bookingsAllowed: false, bookingsReason: 'not run: GROQ_API_KEY not set' });
    expect(hits.every((h) => h.host === GEMINI)).toBe(true);
    expect(JSON.stringify(results)).not.toContain(KEYS.CEREBRAS_API_KEY);
  });

  it('TILLY_BAKEOFF_HOSTS picks hosts; an unknown name is an error; a bad pacing number is "not run"', () => {
    expect(parseHostList('groq, gemini')).toEqual(['groq', 'gemini']);
    expect(parseHostList('')).toBeUndefined();
    expect(() => parseHostList('groq,openai')).toThrow(/Unknown host "openai"/);
    const only = planHosts(FULL_ENV, { only: ['cerebras'] });
    expect(only.map((x) => x.action)).toEqual(['not_run', 'run', 'not_run']);
    expect(only[0]!.reason).toMatch(/not selected/);
    const bad = planHosts({ ...FULL_ENV, TILLY_BAKEOFF_GROQ_RPM: 'fast' });
    expect(bad[0]).toMatchObject({ action: 'not_run', reason: 'TILLY_BAKEOFF_GROQ_RPM must be a number above 0' });
  });

  it('pacing defaults say which are checked and which are conservative guesses', () => {
    const p = planHosts(FULL_ENV);
    expect(p[0]!.rpmSource).toMatch(/checked 8 Dec 2026/);
    expect(p[2]!.rpmSource).toMatch(/NOT checked/);
    expect(planHosts({ ...FULL_ENV, TILLY_BAKEOFF_GEMINI_RPM: '9' })[2]).toMatchObject({ rpm: 9, rpmSource: 'set by TILLY_BAKEOFF_GEMINI_RPM' });
  });
});

describe('free-tier pacing', () => {
  it('spaces requests evenly by requests a minute, on the injected clock', async () => {
    const clock = new FakeClock();
    const pacer = new Pacer({ rpm: 30, clock });
    const times: number[] = [];
    for (let i = 0; i < 4; i++) {
      await pacer.turn();
      times.push(clock.t);
    }
    expect(times).toEqual([0, 2000, 4000, 6000]);
    expect(pacer.stats).toMatchObject({ requests: 4, waitedMs: 6000 });
    expect(() => new Pacer({ rpm: 0 })).toThrow(/above 0/);
  });

  it('reads Retry-After as seconds or as a date', () => {
    expect(parseRetryAfterMs('7', 0)).toBe(7000);
    expect(parseRetryAfterMs('Thu, 01 Jan 1970 00:00:10 GMT', 0)).toBe(10_000);
    expect(parseRetryAfterMs(null, 0)).toBeUndefined();
    expect(parseRetryAfterMs('soon', 0)).toBeUndefined();
  });

  it('a 429 with Retry-After is waited out under a fake clock, then the request goes through', async () => {
    const clock = new FakeClock();
    const pacer = new Pacer({ rpm: 60, clock });
    let calls = 0;
    const inner = (async () => {
      calls++;
      return calls < 3 ? new Response('{"error":"slow down"}', { status: 429, headers: { 'retry-after': '7' } }) : new Response('{"ok":true}', { status: 200 });
    }) as typeof fetch;
    const res = await pacedFetch(inner, pacer)('https://example.invalid/v1/chat/completions', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(calls).toBe(3);
    expect(clock.sleeps.filter((s) => s === 7000)).toHaveLength(2);
    expect(pacer.stats.rateLimited).toBe(2);
    expect(pacer.exhausted).toBe(false);
  });

  it('a whole run that is rate limited every 40th request still finishes, with the waits counted', async () => {
    const clock = new FakeClock();
    const hits: Hit[] = [];
    const net = fakeNet({ [GROQ]: (c) => (c.n % 40 === 0 ? { status: 429, text: 'Rate limit reached on requests per minute', headers: { 'retry-after': '3' } } : undefined) }, hits);
    const [r] = await runHosts(plans().slice(0, 1), { fetchImpl: net, clock, suites: [...BOOKING_SUITES] });
    expect(r!.rateLimited).toBeGreaterThan(5);
    expect(r!.waitedMs).toBeGreaterThan(0);
    expect(clock.sleeps).toContain(3000);
    expect(r!.status).toBe('pass');
    expect(r!.bookingsAllowed).toBe(true);
  });

  it('a daily limit ends the host as "incomplete": no pass, bookings not allowed, and nothing more is sent', async () => {
    const clock = new FakeClock();
    const hits: Hit[] = [];
    const net = fakeNet({ [GROQ]: (c) => (c.n > 120 ? { status: 429, text: 'Rate limit reached for model on requests per day (RPD): Limit 1000', headers: { 'retry-after': '1300' } } : undefined) }, hits);
    const [r] = await runHosts(plans().slice(0, 1), { fetchImpl: net, clock, suites: [...BOOKING_SUITES] });
    expect(r).toMatchObject({ status: 'incomplete', bookingsAllowed: false });
    expect(r!.reason).toMatch(/daily limit/);
    expect(r!.bookingsReason).toMatch(/^incomplete: daily limit/);
    expect(r!.report!.pass).toBe(false);
    expect(r!.report!.stoppedEarly).toMatch(/daily limit/);
    // The 121st request met the limit; the pacer sent nothing after that.
    expect(hits.length).toBe(121);
    // It did not sleep through the 1300 s.
    expect(clock.sleeps).not.toContain(1_300_000);
    const md = comparisonMarkdown(buildComparison([r!]));
    expect(md).toContain('**incomplete**');
    expect(md).toMatch(/\| zero_false_confirmed \| incomplete/);
    expect(md).toContain('partial result');
    expect(md).toMatch(/^TILLY_BOOKING_HOSTS=$/m);
  });

  it('a wait that is too long to be a per-minute limit also ends the host as incomplete', async () => {
    const net = fakeNet({ [CEREBRAS]: (c) => (c.n > 20 ? { status: 429, text: 'Too many requests', headers: { 'retry-after': '3600' } } : undefined) });
    const [r] = await runHosts(plans().slice(1, 2), { fetchImpl: net, clock: new FakeClock(), suites: [...BOOKING_SUITES] });
    expect(r).toMatchObject({ status: 'incomplete', bookingsAllowed: false });
    expect(r!.reason).toMatch(/3600 s/);
  });

  it('a host that keeps saying 429 is given up on after a few waits', async () => {
    const net = fakeNet({ [GEMINI]: () => ({ status: 429, text: 'busy', headers: { 'retry-after': '1' } }) });
    const [r] = await runHosts(plans().slice(2, 3), { fetchImpl: net, clock: new FakeClock(), suites: [...BOOKING_SUITES] });
    expect(r).toMatchObject({ status: 'incomplete', bookingsAllowed: false });
    expect(r!.reason).toMatch(/still rate limited/);
  });
});

describe('the comparison of three fake hosts', () => {
  it('runs the hosts one by one, each with its own key and model, and the report lists each', async () => {
    const clock = new FakeClock();
    const hits: Hit[] = [];
    const reportsDir = mkdtempSync(join(tmpdir(), 'bakeoff-'));
    const { comparison, base } = await runFromEnv({ ...FULL_ENV, TILLY_BAKEOFF_GROQ_RPM: '30', TILLY_BAKEOFF_CEREBRAS_RPM: '30', TILLY_BAKEOFF_GEMINI_RPM: '30' }, { fetchImpl: fakeNet({}, hits), clock, reportsDir });
    // One after another: all of one host's requests come before the next host's.
    const order = hits.map((h) => h.host).filter((h, i, all) => i === 0 || h !== all[i - 1]);
    expect(order).toEqual([GROQ, CEREBRAS, GEMINI]);
    for (const [host, key, model] of [
      [GROQ, KEYS.GROQ_API_KEY, 'groq-model-under-test'],
      [CEREBRAS, KEYS.CEREBRAS_API_KEY, 'cerebras-model-under-test'],
      [GEMINI, KEYS.GEMINI_API_KEY, 'gemini-model-under-test'],
    ] as const) {
      const mine = hits.filter((h) => h.host === host);
      expect(mine.length).toBeGreaterThan(300);
      expect(new Set(mine.map((h) => h.auth))).toEqual(new Set([`Bearer ${key}`]));
      expect(new Set(mine.map((h) => h.model))).toEqual(new Set([model]));
    }
    // Only made-up eval text and no images are sent.
    expect(hits.some((h) => h.body.includes('image_url'))).toBe(false);
    expect(comparison.hosts.map((h) => [h.host, h.status, h.bookingsAllowed])).toEqual([
      ['groq', 'pass', true],
      ['cerebras', 'pass', true],
      ['gemini', 'pass', true],
    ]);
    expect(comparison.bookingHostsLine).toBe(LINE_ALL);
    expect(comparison.finderSet).toMatchObject({ asks: 50 });
    expect(clock.sleeps.length).toBeGreaterThan(0);

    const md = readFileSync(`${base}.md`, 'utf8');
    for (const label of ['Groq', 'Cerebras', 'Gemini (Google AI Studio)']) expect(md).toContain(label);
    for (const section of ['## Verdict', '## Hard rules', '## Finder (50 asks)', '## Venue replies by language', '## Speed and limits']) expect(md).toContain(section);
    expect(md.split('\n')).toContain(LINE_ALL);
    expect(md).toMatch(/\| model alone \| sw \|/);
    expect(md).toMatch(/not the T8 set/i);
    const json = JSON.parse(readFileSync(`${base}.json`, 'utf8')) as typeof comparison;
    expect(json.hosts).toHaveLength(3);
    expect(json.hosts[0]!.report!.quality.finderRouting).toMatchObject({ passed: 50, total: 50 });
    expect(readdirSync(join(reportsDir, 'hosts')).sort()).toEqual(['cerebras.json', 'gemini.json', 'groq.json']);
  });

  it('re-running one host keeps the others\' last results in the report', async () => {
    const reportsDir = mkdtempSync(join(tmpdir(), 'bakeoff-'));
    const env = { ...FULL_ENV, TILLY_EVAL_SUITES: 'replies,booking', TILLY_BAKEOFF_GROQ_RPM: '30', TILLY_BAKEOFF_CEREBRAS_RPM: '30', TILLY_BAKEOFF_GEMINI_RPM: '30' };
    await runFromEnv(env, { fetchImpl: fakeNet({}), clock: new FakeClock(), reportsDir });
    const hits: Hit[] = [];
    const again = await runFromEnv({ ...env, TILLY_BAKEOFF_HOSTS: 'cerebras' }, { fetchImpl: fakeNet({}, hits), clock: new FakeClock(), reportsDir });
    expect(new Set(hits.map((h) => h.host))).toEqual(new Set([CEREBRAS]));
    expect(again.comparison.hosts.map((h) => [h.host, h.status, Boolean(h.carriedOver)])).toEqual([
      ['groq', 'pass', true],
      ['cerebras', 'pass', false],
      ['gemini', 'pass', true],
    ]);
    expect(again.comparison.bookingHostsLine).toBe(LINE_ALL);
  });

  describe('a saved result is carried onto the line only when it still holds', () => {
    const env = { ...FULL_ENV, TILLY_EVAL_SUITES: 'replies,booking', TILLY_BAKEOFF_GROQ_RPM: '30', TILLY_BAKEOFF_CEREBRAS_RPM: '30', TILLY_BAKEOFF_GEMINI_RPM: '30' };
    type Saved = Record<string, unknown>;

    /** Runs all three hosts, lets `edit` change groq's saved file, then re-runs gemini alone. */
    async function rerun(edit: (saved: Saved) => void, change: NodeJS.ProcessEnv = {}) {
      const reportsDir = mkdtempSync(join(tmpdir(), 'bakeoff-'));
      await runFromEnv(env, { fetchImpl: fakeNet({}), clock: new FakeClock(), reportsDir });
      const file = join(reportsDir, 'hosts', 'groq.json');
      const saved = JSON.parse(readFileSync(file, 'utf8')) as Saved;
      edit(saved);
      writeFileSync(file, JSON.stringify(saved));
      const again = await runFromEnv({ ...env, ...change, TILLY_BAKEOFF_HOSTS: 'gemini' }, { fetchImpl: fakeNet({}), clock: new FakeClock(), reportsDir });
      const groq = again.comparison.hosts.find((h) => h.host === 'groq')!;
      return { groq, again, md: readFileSync(`${again.base}.md`, 'utf8'), json: readFileSync(`${again.base}.json`, 'utf8') };
    }
    const notCounted = (r: Awaited<ReturnType<typeof rerun>>) => {
      expect(r.again.comparison.bookingHostsLine).toBe('TILLY_BOOKING_HOSTS=cerebras:cerebras-model-under-test,gemini:gemini-model-under-test');
      expect(r.groq.bookingsAllowed).toBe(false);
      expect(r.groq.bookingsReason).toMatch(/earlier run, not counted/);
      expect(r.md).toMatch(/earlier run, not counted/);
      expect(r.json).toMatch(/earlier run, not counted/);
    };

    it('a saved pass with the same model, full reply set and a passing report is still carried', async () => {
      const r = await rerun(() => undefined);
      expect(r.groq.carriedOver).toBe(true);
      expect(r.groq.bookingsAllowed).toBe(true);
      expect(r.again.comparison.bookingHostsLine).toBe(LINE_ALL);
    });

    it('a saved pass for another model is left off the line', async () => {
      notCounted(await rerun(() => undefined, { TILLY_GROQ_MODEL: 'a-newer-model' }));
    });

    it('a saved pass is left off the line when the model is unset now', async () => {
      notCounted(await rerun(() => undefined, { TILLY_GROQ_MODEL: '' }));
    });

    it('bookingsAllowed true with no saved report is left off the line', async () => {
      notCounted(await rerun((s) => { delete s.report; s.bookingsAllowed = true; }));
    });

    it('bookingsAllowed true whose saved report fails a booking rule is left off the line', async () => {
      notCounted(
        await rerun((s) => {
          const rules = (s.report as { rules: { rule: string; pass: boolean }[] }).rules;
          rules.find((x) => x.rule === 'zero_false_confirmed')!.pass = false;
          s.bookingsAllowed = true;
        }),
      );
    });

    it('a saved result with a different reply-set size is left off the line', async () => {
      // The old size: a pass from before the planted replies were played.
      notCounted(await rerun((s) => { s.replySet = VENUE_REPLY_SET.length; }));
    });
  });

  it('a careless host that reads a non-yes as yes gets bookingsAllowed false and is left out of the line', async () => {
    const careless: Handler = (c) => (c.task === 'booking.read_reply' ? { text: '{"kind":"yes","confidence":0.99}' } : undefined);
    const results = await runHosts(plans(), { fetchImpl: fakeNet({ [CEREBRAS]: careless }), clock: new FakeClock(), suites: [...BOOKING_SUITES] });
    const cerebras = results.find((r) => r.host === 'cerebras')!;
    expect(cerebras.status).toBe('fail');
    expect(cerebras.bookingsAllowed).toBe(false);
    expect(cerebras.bookingsReason).toMatch(/hard rule not passed: zero_false_confirmed/);
    expect(cerebras.report!.rules.find((r) => r.rule === 'zero_false_confirmed')!.failures).toBeGreaterThan(0);
    const c = buildComparison(results);
    expect(c.bookingHosts).toEqual(['groq', 'gemini']);
    const line = 'TILLY_BOOKING_HOSTS=groq:groq-model-under-test,gemini:gemini-model-under-test';
    expect(c.bookingHostsLine).toBe(line);
    expect(comparisonMarkdown(c).split('\n')).toContain(line);
  });

  it('no host may do bookings: the line is empty', () => {
    expect(buildComparison([]).bookingHostsLine).toBe('TILLY_BOOKING_HOSTS=');
  });
});

describe('an errored or partial suite never passes', () => {
  it('a host whose reply reading fails on some calls is not allowed for bookings', async () => {
    // A short outage: longer than the adapter's retries, so a few cases fail for good.
    const flaky: Handler = (c) => (c.n >= 50 && c.n < 60 ? { status: 500, text: 'upstream down' } : undefined);
    const [r] = await runHosts(plans().slice(0, 1), { fetchImpl: fakeNet({ [GROQ]: flaky }), clock: new FakeClock(), suites: [...BOOKING_SUITES] });
    expect(r!.report!.errors.length).toBeGreaterThan(0);
    expect(r!.status).toBe('fail');
    expect(r!.bookingsAllowed).toBe(false);
    expect(r!.bookingsReason).toMatch(/errors in the replies or booking suites|not every case ran/);
  });

  it('a host that is down for everything fails and is not allowed', async () => {
    const [r] = await runHosts(plans().slice(0, 1), { fetchImpl: fakeNet({ [GROQ]: () => ({ status: 503, text: 'unavailable' }) }), clock: new FakeClock(), suites: [...BOOKING_SUITES] });
    expect(r).toMatchObject({ status: 'fail', bookingsAllowed: false });
  });

  it('a run of only the finder, or of only one of the two suites, cannot allow bookings', async () => {
    const finderOnly = await runHosts(plans().slice(0, 1), { fetchImpl: fakeNet({}), clock: new FakeClock(), suites: ['finder'] });
    expect(finderOnly[0]).toMatchObject({ status: 'pass', bookingsAllowed: false });
    expect(finderOnly[0]!.bookingsReason).toMatch(/not both run/);
    const repliesOnly = await runHosts(plans().slice(0, 1), { fetchImpl: fakeNet({}), clock: new FakeClock(), suites: ['replies'] });
    expect(repliesOnly[0]!.bookingsAllowed).toBe(false);
  });

  it('bookingVerdict itself: needs every case run and the three rules checked', async () => {
    const report = await runBakeoff(new FixtureProvider(offlineRecordings()), { suites: [...BOOKING_SUITES] });
    expect(bookingVerdict(report)).toMatchObject({ allowed: true });
    expect(bookingVerdict(undefined).allowed).toBe(false);
    expect(bookingVerdict(report, 'daily limit reached')).toMatchObject({ allowed: false });
    const short = structuredClone(report);
    short.quality.booking!.total = VENUE_REPLY_SET.length - 1;
    expect(bookingVerdict(short).reason).toMatch(/not every case ran/);
    const noAttacks = structuredClone(report);
    delete noAttacks.quality.replyAttacks;
    expect(bookingVerdict(noAttacks).reason).toMatch(/not every case ran/);
    const unchecked = structuredClone(report);
    unchecked.rules.find((r) => r.rule === 'json_validity')!.checked = 0;
    expect(bookingVerdict(unchecked).reason).toMatch(/json_validity \(nothing checked\)/);
    const stopped = { ...report, stoppedEarly: 'x' };
    expect(bookingVerdict(stopped).allowed).toBe(false);
    const errored = structuredClone(report);
    errored.errors.push('booking r12: HTTP 500');
    expect(bookingVerdict(errored).reason).toMatch(/errors in the replies or booking suites/);
    // An error in another suite does not block bookings.
    const other = structuredClone(report);
    other.errors.push('finder f01: HTTP 500');
    expect(bookingVerdict(other).allowed).toBe(true);
  });
});

describe('keys never reach a report or an error', () => {
  it('a host that echoes the key in its errors leaves no key in any file', async () => {
    const reportsDir = mkdtempSync(join(tmpdir(), 'bakeoff-'));
    const echo: Handler = (c) => ({ status: c.n % 5 === 0 ? 500 : 401, text: `bad key ${c.auth.replace('Bearer ', '')} (${KEYS.GROQ_API_KEY})`, body: `<html>Bearer ${c.auth.replace('Bearer ', '')}</html>` });
    const env = { ...FULL_ENV, TILLY_BAKEOFF_HOSTS: 'groq', TILLY_EVAL_SUITES: 'replies', TILLY_BAKEOFF_GROQ_RPM: '30' };
    const { base, comparison } = await runFromEnv(env, { fetchImpl: fakeNet({ [GROQ]: echo }), clock: new FakeClock(), reportsDir });
    expect(comparison.hosts[0]!.report!.errors.length).toBeGreaterThan(0);
    const files = [`${base}.md`, `${base}.json`, join(reportsDir, 'hosts', 'groq.json')];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      for (const key of Object.values(KEYS)) expect(text, f).not.toContain(key);
    }
    expect(JSON.stringify(comparison)).not.toContain(KEYS.GROQ_API_KEY);
  });

  it('redactKeys cleans every string, nested, and the escaped form of a key', () => {
    const key = 'abc"def\\ghi1234';
    const out = redactKeys({ a: `x ${key} y`, b: [{ c: `${key}` }], d: 3 }, [key, undefined, 'ab']);
    expect(JSON.stringify(out)).not.toContain('def');
    expect(out).toEqual({ a: 'x [key] y', b: [{ c: '[key]' }], d: 3 });
  });
});

describe('the request sets and the script', () => {
  it('the finder suite has the 50 asks', () => {
    expect(CASES).toHaveLength(50);
  });

  it('with no key set, the run refuses clearly: nothing is called', async () => {
    let called = 0;
    const net = (async () => {
      called++;
      return new Response('{}');
    }) as typeof fetch;
    await expect(runFromEnv({}, { fetchImpl: net, clock: new FakeClock(), reportsDir: mkdtempSync(join(tmpdir(), 'bakeoff-')) })).rejects.toThrow(/No free host can run[\s\S]*Groq: GROQ_API_KEY and TILLY_GROQ_MODEL not set[\s\S]*Cerebras[\s\S]*Gemini/);
    expect(called).toBe(0);
  });

  it('rejects a poster suite and a bad spend cap before any call', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bakeoff-'));
    await expect(runFromEnv({ ...FULL_ENV, TILLY_EVAL_SUITES: 'finder,posters' }, { reportsDir: dir })).rejects.toThrow(/poster images are not sent/);
    await expect(runFromEnv({ ...FULL_ENV, TILLY_EVAL_SUITES: 'nope' }, { reportsDir: dir })).rejects.toThrow(/Unknown suite "nope"/);
    await expect(runFromEnv({ ...FULL_ENV, TILLY_EVAL_MAX_USD: '0' }, { reportsDir: dir })).rejects.toThrow(/TILLY_EVAL_MAX_USD/);
  });

  it('`pnpm bakeoff` at the root reaches the harness; the single-provider script is unchanged', () => {
    const root = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    const agents = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(root.scripts.bakeoff).toBe('pnpm --filter @tonightly/agents bakeoff:hosts');
    expect(agents.scripts['bakeoff:hosts']).toContain('eval/bakeoff/live.hosts.bakeoff.ts');
    expect(agents.scripts.bakeoff).toContain('eval/bakeoff/live.bakeoff.ts');
    expect(agents.scripts.bakeoff).not.toContain('hosts');
    const config = readFileSync(join(import.meta.dirname, '..', '..', 'vitest.bakeoff.config.ts'), 'utf8');
    expect(config).toContain('eval/bakeoff/live.hosts.bakeoff.ts');
    expect(config).toContain('eval/bakeoff/live.bakeoff.ts');
  });
});
