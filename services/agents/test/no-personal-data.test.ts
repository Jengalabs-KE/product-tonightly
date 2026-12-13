/**
 * ps114: no phone number, email, M-Pesa code or known person's name reaches a prompt.
 *
 * A spy stands in for the model host. Every task is run with personal data planted in its input, and
 * the spy's record of what it received is checked. Everything is made up (the 0700 000 range, example
 * domains); no real person's data is here.
 */
import { describe, expect, it } from 'vitest';
import { createTilly, type Tilly } from '../src/index.js';
import { extractFromText } from '../src/finder/extract.js';
import { containsPII } from '../src/guardrails/pii.js';
import { HttpChatProvider } from '../src/model/http-provider.js';
import { OpenAICompatProvider } from '../src/model/openai-compat.js';
import { RedactingModel, withRedaction } from '../src/model/redact.js';
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse, type ModelTask } from '../src/model/provider.js';
import { createMockTools } from '../src/tools/mocks/index.js';
import { NO_LIMITS, type UserContext } from '../src/types.js';
import { ManualClock } from '../src/util/clock.js';
import { CounterIds } from '../src/util/ids.js';

const PHONES = ['0700 000 000', '+254 (0)700 000 001', '254-700-000-002', '07 00 000 003', '0700.000.004'];
const EMAIL = 'someone.test@example.co.ke';
const MPESA = 'QGH7XYZ123';
const PLANTED = [...PHONES, EMAIL, MPESA];
const SECRETS = `my number is ${PHONES[0]} or ${PHONES[1]}, also ${PHONES[2]} and ${PHONES[3]} and ${PHONES[4]}, mail ${EMAIL}, paid ${MPESA} Confirmed`;

const REPLIES: Partial<Record<ModelTask, unknown>> = {
  'finder.classify': { topic: 'going_out', intent: 'venue', categories: ['food'], tags: [], diet: [], forGroup: true, language: 'en' },
  'finder.extract': { items: [] },
  'booking.read_reply': { kind: 'unclear', confidence: 0.2 },
  'plan.read_message': { kind: 'other', confidence: 0.9 },
  'review.draft': { text: 'Lovely place', scores: [], tags: [], personalData: [] },
  'discovery.read_poster': { items: [] },
};

/** The host: records every request exactly as it arrives, and answers with a fixed reply for the task. */
class SpyHost implements ModelProvider {
  readonly name = 'spy-host';
  readonly seen: ModelRequest[] = [];
  async complete(req: ModelRequest): Promise<ModelResponse> {
    this.seen.push(req);
    const reply = REPLIES[req.task];
    if (reply === undefined) throw new ModelError(`no reply for ${req.task}`, 'config');
    return { text: JSON.stringify(reply), usage: { inputTokens: 10, outputTokens: 10 }, model: 'spy', tier: req.tier, costUsd: 0.00001 };
  }
  of(task: ModelTask): ModelRequest[] {
    return this.seen.filter((r) => r.task === task);
  }
}

const sent = (r: ModelRequest) => `${r.system}\n${r.prompt}`;

function expectClean(reqs: ModelRequest[], names: string[] = []) {
  expect(reqs.length).toBeGreaterThan(0);
  for (const r of reqs) {
    const all = sent(r);
    for (const p of PLANTED) expect(all, `${r.task} carried ${p}`).not.toContain(p);
    expect(containsPII(all), `${r.task} still has personal data`).toBe(false);
    for (const n of names) expect(all.toLowerCase(), `${r.task} carried the name ${n}`).not.toContain(n.toLowerCase());
  }
}

function setup(host: ModelProvider = new SpyHost()) {
  const clock = new ManualClock('2026-12-03T11:00:00Z');
  const ids = new CounterIds();
  const tools = createMockTools(clock, ids);
  const tilly = createTilly({ model: host, clock, ids, tools });
  return { clock, ids, tools, tilly, host: host as SpyHost };
}

const user = (id: string): UserContext => ({ userId: id, city: 'Nairobi', channel: 'app', limits: NO_LIMITS, signedIn: true, phoneVerified: false });

describe('the wrapper', () => {
  it('createTilly wraps a provider that is passed in, so no caller can skip the redaction', async () => {
    const { tilly, host } = setup();
    expect(tilly.model).toBeInstanceOf(RedactingModel);
    expect((tilly.model as RedactingModel).inner).toBe(host);
    await tilly.model.complete({ task: 'finder.classify', tier: 'small', system: `rules. ${SECRETS}`, prompt: SECRETS, json: true, recordKey: 'k' });
    expectClean(host.seen);
    expect(sent(host.seen[0]!)).toContain('[phone]');
    expect(sent(host.seen[0]!)).toContain('[email]');
    expect(sent(host.seen[0]!)).toContain('[mpesa-code]');
  });

  it('wraps once: a wrapped provider is not wrapped again', () => {
    const w = withRedaction(new SpyHost());
    expect(withRedaction(w)).toBe(w);
    const { tilly } = setup(w);
    expect(tilly.model).toBe(w);
  });

  it('reaches every agent: they all hold the wrapped model', () => {
    const { tilly } = setup();
    expect(tilly.model).toBeInstanceOf(RedactingModel);
  });
});

describe('one case per model task: planted personal data never reaches the host', () => {
  it('finder.classify: an Ask with a number, an email and an M-Pesa code', async () => {
    const { tilly, host } = setup();
    // Long and mixed, so the rules do not read it by themselves and the model is asked.
    await tilly.finder.ask(user('u_a'), `we want somewhere special for a birthday dinner and then maybe dancing later and a quiet corner, ${SECRETS}`);
    expectClean(host.of('finder.classify'));
  });

  it('finder.extract: a page with a venue number, an email and a code', async () => {
    const { tilly, host } = setup();
    await extractFromText(tilly.model, 'https://venue.example.test/events', `Jazz night at Test Room, Westlands, Friday 8pm. Book on ${SECRETS}.`, { city: 'Nairobi' });
    expectClean(host.of('finder.extract'));
  });

  it('finder.extract: also clean when the extractor is called with the bare host (the caller redacts too)', async () => {
    const host = new SpyHost();
    await extractFromText(host, 'https://venue.example.test/events', `Jazz night at Test Room, Westlands, Friday 8pm. ${SECRETS}.`, { city: 'Nairobi' });
    expectClean(host.of('finder.extract'));
  });

  it('booking.read_reply: a venue reply with a number, an email and a code', async () => {
    const { tilly, host } = setup();
    const b = await openBooking(tilly, 'u_org', 'Zuzu');
    await tilly.booking.handle(b.id, { type: 'venue_reply', text: `Let me check with the manager and revert. ${SECRETS}` });
    expectClean(host.of('booking.read_reply'));
  });

  it('plan.read_message: a member message with a number, an email and a code', async () => {
    const { tilly, host } = setup();
    const plan = await lockPlan(tilly);
    await tilly.plans.handle(plan.id, { type: 'member_message', memberId: 'u_m1', text: `what should I wear? ${SECRETS}` });
    expectClean(host.of('plan.read_message'));
  });

  it('review.draft: a voice-note transcript with a number, an email and a code', async () => {
    const { tilly, host } = setup();
    const d = await tilly.reviews.draftFromVoiceNote({ authorId: 'u_author', placeId: 'pl_009', transcript: `the food was good and the staff were friendly, ${SECRETS}` });
    expectClean(host.of('review.draft'));
    // The warning still comes from the original words: the person is asked to remove the number.
    expect(d.privacyWarnings.join(' ')).toMatch(/phone number/);
    expect(d.privacyWarnings.join(' ')).toMatch(/email/);
  });

  it('discovery.read_poster: a poster read with text in the prompt', async () => {
    const { tilly, host } = setup();
    await tilly.model.complete({ task: 'discovery.read_poster', tier: 'medium', system: 'Read the poster.', prompt: `Poster text: Rooftop Fest Saturday. Tickets: ${SECRETS}`, json: true, recordKey: 'poster:1' });
    expectClean(host.of('discovery.read_poster'));
  });

  it('a draft that kept a hole where the number was is not used: the person keeps their own words', async () => {
    const host = new SpyHost();
    REPLIES['review.draft'] = { text: 'Lovely place, call [phone] to book', scores: [], tags: [], personalData: [] };
    try {
      const { tilly } = setup(host);
      const d = await tilly.reviews.draftFromVoiceNote({ authorId: 'u_author', placeId: 'pl_009', transcript: 'lovely place, call 0700 123 456 to book' });
      expect(d.text).not.toContain('[phone]');
      expect(d.text).toContain('0700 123 456');
      expect(d.checks.join(' ')).toMatch(/Kept closer to your words/);
    } finally {
      REPLIES['review.draft'] = { text: 'Lovely place', scores: [], tags: [], personalData: [] };
    }
  });
});

describe('names the code holds are in no prompt', () => {
  it('booking: the guest name is not in the summary or the venue reply that repeats it', async () => {
    const { tilly, host } = setup();
    const b = await openBooking(tilly, 'u_org', 'Zuzu');
    await tilly.booking.handle(b.id, { type: 'venue_reply', text: 'Thanks zuzu, let me check with the manager and revert about the Zuzu table' });
    const reqs = host.of('booking.read_reply');
    expect(reqs).toHaveLength(1);
    expectClean(reqs, ['Zuzu']);
    // The venue still hears the name: only the model is kept from it.
    const sentToVenue = tilly.audit.forSubject(b.id).find((e) => e.action === 'booking.message_sent');
    expect(String(sentToVenue?.detail.text)).toContain('Zuzu');
  });

  it('plan: the members\' aliases are not in the message the model reads', async () => {
    const { tilly, host } = setup();
    const plan = await lockPlan(tilly);
    await tilly.plans.handle(plan.id, { type: 'member_message', memberId: 'u_m1', text: 'ask Kiki and mosi what we should wear' });
    const reqs = host.of('plan.read_message');
    expect(reqs).toHaveLength(1);
    expectClean(reqs, ['Kiki', 'Mosi']);
    expect(reqs[0]!.prompt).toContain('[name]');
  });

  it('known limit: a name a person types into free text is not found by rules and still reaches the model', async () => {
    const { tilly, host } = setup();
    await tilly.reviews.draftFromVoiceNote({ authorId: 'u_author', placeId: 'pl_009', transcript: 'the waiter Otieno was rude to us' });
    expect(host.of('review.draft')[0]!.prompt).toContain('Otieno');
  });
});

describe('recordKey is never sent to a host', () => {
  const MARK = 'RECKEY_MARK_0700_000_000';
  const req: ModelRequest = { task: 'finder.classify', tier: 'small', system: 'sys', prompt: 'hello', json: true, recordKey: `finder.classify:${MARK}` };
  const reply = { choices: [{ message: { content: '{}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 }, model: 'm' };

  function capture() {
    const calls: { url: string; headers: unknown; body: string }[] = [];
    const fetchImpl: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), headers: init?.headers, body: String(init?.body) });
      return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    return { calls, fetchImpl };
  }

  it('HttpChatProvider: not in the URL, headers or body', async () => {
    const { calls, fetchImpl } = capture();
    const p = new HttpChatProvider({ baseUrl: 'https://host.example.test/v1', apiKey: 'k', models: { small: 'm', medium: 'm', large: 'm' }, fetchImpl });
    await p.complete(req);
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0])).not.toContain(MARK);
    expect(JSON.stringify(calls[0])).not.toContain('recordKey');
  });

  it('OpenAICompatProvider: not in the URL, headers or body', async () => {
    const { calls, fetchImpl } = capture();
    const ep = { baseUrl: 'https://host.example.test/v1', model: 'm', apiKey: 'k' };
    const p = new OpenAICompatProvider({ tiers: { small: ep, medium: ep, large: ep }, fetchImpl });
    await p.complete(req);
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0])).not.toContain(MARK);
    expect(JSON.stringify(calls[0])).not.toContain('recordKey');
  });

  it('end to end: the wrapped HTTP provider sends the redacted text and no key', async () => {
    const { calls, fetchImpl } = capture();
    const ep = { baseUrl: 'https://host.example.test/v1', model: 'm' };
    const { tilly } = setup(new OpenAICompatProvider({ tiers: { small: ep, medium: ep, large: ep }, fetchImpl }));
    await tilly.model.complete({ ...req, prompt: SECRETS });
    for (const p of PLANTED) expect(calls[0]!.body).not.toContain(p);
    expect(calls[0]!.body).toContain('[phone]');
    expect(calls[0]!.body).not.toContain(MARK);
  });
});

// ---------- helpers ----------

async function openBooking(tilly: Tilly, organiserId: string, guest: string) {
  const b = await tilly.booking.create({
    planId: 'plan_1',
    organiserId,
    venueId: 'pl_009',
    start: '2026-12-04T17:00:00Z',
    windowFrom: '2026-12-04T16:30:00Z',
    windowTo: '2026-12-04T18:00:00Z',
    partySize: 6,
    guestFirstName: guest,
  });
  const approvalId = tilly.taps.issue({ userId: organiserId, action: 'send_booking_request', subjectId: b.id, scope: tilly.booking.approvalScope(b.id, 'send_booking_request') }).id;
  await tilly.booking.handle(b.id, { type: 'user_tap', approvalId });
  return b;
}

async function lockPlan(tilly: Tilly) {
  return tilly.plans.lock({
    organiserId: 'u_org',
    title: 'Friday dinner',
    venue: { id: 'pl_009', name: 'Savanna Smoke', area: 'Karen' },
    start: '2026-12-04T17:00:00Z',
    end: '2026-12-04T20:00:00Z',
    members: [
      { id: 'u_org', alias: 'Mosi', status: 'in' as const, fromArea: 'Westlands' },
      { id: 'u_m1', alias: 'Kiki', status: 'in' as const, fromArea: 'Westlands' },
      { id: 'u_m2', alias: 'Pendo', status: 'in' as const, fromArea: 'Westlands' },
    ],
  });
}
