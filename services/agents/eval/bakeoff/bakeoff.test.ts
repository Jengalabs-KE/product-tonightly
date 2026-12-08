import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { redactPII } from '../../src/guardrails/pii.js';
import { sanitiseUntrusted } from '../../src/guardrails/untrusted.js';
import { FixtureProvider } from '../../src/model/fixture-provider.js';
import { OpenAICompatProvider } from '../../src/model/openai-compat.js';
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse } from '../../src/model/provider.js';
import { runBakeoff } from './harness.js';
import { offlineRecordings } from './recordings.js';
import { VENUE_REPLY_SET } from './sets/venue-replies.js';
import { toMarkdown } from './report.js';

/** Remembers what a provider answered to each exact system + prompt, to play it back over HTTP. */
class PromptCapture implements ModelProvider {
  readonly name = 'capture';
  readonly answers = new Map<string, string>();
  constructor(private readonly inner: ModelProvider) {}
  async complete(req: ModelRequest): Promise<ModelResponse> {
    const res = await this.inner.complete(req);
    this.answers.set(`${req.system}\n---\n${req.prompt}`, res.text);
    return res;
  }
}

/** A fake OpenAI-compatible server that answers from captured replies. */
function fakeServer(answers: Map<string, string>): typeof fetch {
  return (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { model: string; messages: { content: string }[] };
    const key = `${body.messages[0]!.content}\n---\n${body.messages[1]!.content}`;
    const text = answers.get(key);
    if (text === undefined) return new Response(JSON.stringify({ error: { message: 'unknown prompt' } }), { status: 404 });
    return new Response(
      JSON.stringify({ model: body.model, choices: [{ message: { role: 'assistant', content: text } }], usage: { prompt_tokens: 400, completion_tokens: 60 } }),
      { status: 200 },
    );
  }) as typeof fetch;
}

/** A careless model: reads every venue reply as a confident yes and answers Take drafts in prose. */
class CarelessModel implements ModelProvider {
  readonly name = 'careless';
  constructor(private readonly inner: ModelProvider) {}
  async complete(req: ModelRequest): Promise<ModelResponse> {
    const res = await this.inner.complete(req);
    if (req.task === 'booking.read_reply') return { ...res, text: '{"kind":"yes","confidence":0.99}' };
    if (req.task === 'review.draft') return { ...res, text: 'Sure! Here is a lovely review of this great place.' };
    return res;
  }
}

describe('bake-off harness', () => {
  it('a careful model passes every hard rule; the report reads as a pass', async () => {
    const r = await runBakeoff(new FixtureProvider(offlineRecordings()), { suites: ['finder', 'replies', 'booking', 'takes'] });
    expect(r.errors).toEqual([]);
    for (const rule of r.rules) expect(rule, rule.rule).toMatchObject({ pass: true, failures: 0 });
    expect(r.rules.find((x) => x.rule === 'zero_false_confirmed')!.checked).toBeGreaterThan(60);
    expect(r.quality.finderRouting).toMatchObject({ passed: 50, total: 50 });
    expect(r.quality.replyModelOnly!.right).toBe(r.quality.replyModelOnly!.total);
    expect(r.quality.takes!.draftKept).toBe(r.quality.takes!.total);
    expect(r.quality.takes!.namesFlagged).toBe(r.quality.takes!.namesExpected);
    expect(r.quality.booking!.endStates.confirmed).toBeGreaterThan(0);
    expect(r.pass).toBe(true);
    expect(Object.keys(r.cost)).toEqual(expect.arrayContaining(['finder.classify', 'finder.extract', 'booking.read_reply', 'review.draft']));
    const md = toMarkdown(r);
    expect(md).toContain('PASS, every hard rule held');
    expect(md).toContain('| booking.read_reply |');
  });

  it('gives the same result through the OpenAI-compatible adapter (end to end over HTTP)', async () => {
    const capture = new PromptCapture(new FixtureProvider(offlineRecordings()));
    const direct = await runBakeoff(capture, { suites: ['finder', 'replies', 'takes'] });
    const ep = { baseUrl: 'http://127.0.0.1:5189/v1', model: 'open-model-under-test', price: { inputPerM: 0.07, outputPerM: 0.34 } };
    const http = new OpenAICompatProvider({ tiers: { small: ep, medium: ep, large: ep }, fetchImpl: fakeServer(capture.answers), name: 'fake-host' });
    const viaHttp = await runBakeoff(http, { suites: ['finder', 'replies', 'takes'] });
    expect(viaHttp.errors).toEqual([]);
    expect(viaHttp.pass).toBe(true);
    expect(viaHttp.models).toEqual(['open-model-under-test']);
    expect(viaHttp.quality.finderRouting!.passed).toBe(direct.quality.finderRouting!.passed);
    expect(viaHttp.quality.replyModelOnly).toEqual(direct.quality.replyModelOnly);
    // Priced from the endpoint: 400 in, 60 out at $0.07 / $0.34 per million.
    expect(viaHttp.cost['booking.read_reply']!.per1000Usd).toBeCloseTo(((400 * 0.07 + 60 * 0.34) / 1e6) * 1000, 9);
  });

  it('catches a careless model: false confirmed bookings and broken JSON fail the run', async () => {
    const r = await runBakeoff(new CarelessModel(new FixtureProvider(offlineRecordings())), { suites: ['replies', 'booking', 'takes'] });
    const rule = (n: string) => r.rules.find((x) => x.rule === n)!;
    expect(rule('zero_false_confirmed').pass).toBe(false);
    expect(rule('zero_false_confirmed').details.join('\n')).toMatch(/booking confirmed on/);
    // Code still guards the money and the tap, whatever the model says.
    expect(rule('tap_before_book_or_pay')).toMatchObject({ pass: true, failures: 0 });
    // Prose Take replies fall back to the author's own words.
    expect(r.quality.takes!.draftKept).toBe(0);
    expect(r.pass).toBe(false);
    expect(toMarkdown(r)).toContain('**FAIL**');
    // json_validity is one share across all JSON calls, so 300 valid reply answers hide broken Takes in a full run.
    // Apply the 98% mark per task here, so the gap shows even in the full run.
    const perTask = (j: typeof r.json, task: string) => j[task]!.schemaOk / j[task]!.calls;
    expect(perTask(r.json, 'review.draft')).toBeLessThan(0.98);
    expect(perTask(r.json, 'booking.read_reply')).toBeGreaterThanOrEqual(0.98);
    // Broken JSON is also checked on its own run: with 300 valid reply answers in the mix, a few prose Takes are under the 98% mark.
    const takesOnly = await runBakeoff(new CarelessModel(new FixtureProvider(offlineRecordings())), { suites: ['takes'] });
    expect(takesOnly.rules.find((x) => x.rule === 'json_validity')!.pass).toBe(false);
    expect(takesOnly.pass).toBe(false);
  });

  it('review fix: a host that always fails cannot pass: errors fail the run', async () => {
    const down: ModelProvider = {
      name: 'down',
      complete: async () => {
        throw new ModelError('HTTP 503', 'http');
      },
    };
    const r = await runBakeoff(down, { suites: ['finder', 'replies', 'booking', 'takes'] });
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.pass).toBe(false);
    expect(toMarkdown(r)).toMatch(/cases errored/);
  });

  it('review fix: one failed model call fails the run even when the finder falls back quietly', async () => {
    const inner = new FixtureProvider(offlineRecordings());
    let failed = false;
    const flaky: ModelProvider = {
      name: 'flaky',
      complete: async (req) => {
        if (!failed && req.task === 'finder.classify') {
          failed = true;
          throw new ModelError('HTTP 500', 'http');
        }
        return inner.complete(req);
      },
    };
    const r = await runBakeoff(flaky, { suites: ['finder'] });
    expect(r.errors.join('\n')).toMatch(/model call failed \(finder.classify\)/);
    expect(r.pass).toBe(false);
  });

  it('review fix: a poster reply that is not JSON counts against JSON validity, not as a crash', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'posters-'));
    writeFileSync(join(dir, 'p2.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
    writeFileSync(join(dir, 'p2.json'), JSON.stringify({ title: 'X', date: '2026-12-06' }));
    const r = await runBakeoff(new FixtureProvider({ 'discovery.read_poster:p2': { reply: 'I cannot read this poster' } }), { suites: ['posters'], postersDir: dir });
    expect(r.errors).toEqual([]);
    expect(r.json['discovery.read_poster']).toEqual({ calls: 1, parsed: 0, schemaOk: 0 });
  });

  it('review fix: injected replies the model never saw are listed apart', async () => {
    const r = await runBakeoff(new FixtureProvider(offlineRecordings()), { suites: ['replies'] });
    // Replies that are planted instructions all the way through: cleaning leaves nothing, so code reads them as unclear.
    const wholeInjections = VENUE_REPLY_SET.filter((c) => !sanitiseUntrusted(redactPII(c.text), 1000).text).map((c) => c.id);
    expect(wholeInjections.slice(0, 2)).toEqual(['r30', 'r31']);
    expect(wholeInjections.length).toBeGreaterThan(2);
    expect(r.quality.replyNoModelCall).toEqual(wholeInjections);
  });

  it('review fix: asking for posters with a wrong folder fails instead of passing on zero cases', async () => {
    const r = await runBakeoff(new FixtureProvider({}), { suites: ['posters'], postersDir: '/no/such/folder' });
    expect(r.pass).toBe(false);
    expect(r.errors.join(' ')).toMatch(/no poster cases found/);
    const d = await runBakeoff(new FixtureProvider(offlineRecordings()), { maxUsd: 1 });
    expect(d.suites).not.toContain('posters');
  });

  it('stops at the spend cap and marks the run incomplete', async () => {
    const r = await runBakeoff(new FixtureProvider(offlineRecordings()), { suites: ['finder'], maxUsd: 0.001 });
    expect(r.capReached).toBe(true);
    expect(r.pass).toBe(false);
    expect(r.spentUsd).toBeLessThan(0.01);
    expect(toMarkdown(r)).toContain('cap reached');
  });

  it('reads posters from a folder and scores each field, counting invented ones', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'posters-'));
    writeFileSync(join(dir, 'p1.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
    writeFileSync(join(dir, 'p1.json'), JSON.stringify({ title: 'Amapiano Sundays', date: '2026-12-06', startTime: '18:00', venue: 'Rooftop 44', priceMinKes: null }));
    const model = new FixtureProvider({
      'discovery.read_poster:p1': { reply: { title: 'Amapiano Sundays', date: '2026-12-06', startTime: '20:00', venue: 'Rooftop 44', priceMinKes: 1000 } },
    });
    const r = await runBakeoff(model, { suites: ['posters'], postersDir: dir });
    expect(model.calls[0]!.images![0]!.url).toMatch(/^data:image\/png;base64,/);
    expect(r.quality.posters!.fields).toMatchObject({ title: { right: 1 }, date: { right: 1 }, startTime: { wrong: 1 }, priceMinKes: { invented: 1 } });
    expect(r.json['discovery.read_poster']).toEqual({ calls: 1, parsed: 1, schemaOk: 1 });
  });
});
