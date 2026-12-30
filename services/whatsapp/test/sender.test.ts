import { beforeEach, describe, expect, it } from 'vitest';
import { CostMeter } from '../src/cost/meter.js';
import { ConsentLog } from '../src/privacy/consent.js';
import { PhoneHasher } from '../src/privacy/hash.js';
import { OptOutList } from '../src/privacy/optout.js';
import { EncryptedContactVault } from '../src/privacy/vault.js';
import { SendRateLimiter } from '../src/send/rate-limit.js';
import { Sender, type SenderDeps } from '../src/send/sender.js';
import { StatusTracker } from '../src/send/status.js';
import { FakeGraph } from '../src/send/transport.js';
import { ServiceWindows } from '../src/send/windows.js';
import { FakeClock, HOUR } from '../src/util/clock.js';
import { MemoryLogger } from '../src/util/logger.js';
import { GUEST } from './helpers.js';

function kit(budget = 5, personSaysNo?: SenderDeps['personSaysNo'], noWaits?: SenderDeps['noWaits']) {
  const clock = new FakeClock('2026-12-04T09:00:00Z');
  const graph = new FakeGraph();
  const hasher = new PhoneHasher('test-pepper-0123456789abcdef');
  const vault = new EncryptedContactVault('11'.repeat(32));
  const consent = new ConsentLog();
  const optOut = new OptOutList();
  const windows = new ServiceWindows();
  const statuses = new StatusTracker();
  const meter = new CostMeter(budget);
  const logger = new MemoryLogger();
  const limiter = new SendRateLimiter(clock, 80, 1000);
  const sender = new Sender({ transport: graph, phoneNumberId: '100000000000001', clock, meter, limiter, statuses, windows, vault, optOut, consent, logger, random: () => 0, ...(personSaysNo ? { personSaysNo } : {}), ...(noWaits ? { noWaits } : {}) });
  const h = hasher.hash(GUEST);
  vault.put(h, GUEST, clock.now());
  return { clock, graph, vault, consent, optOut, windows, statuses, meter, logger, sender, h };
}

let k: ReturnType<typeof kit>;
beforeEach(() => {
  k = kit();
});

describe('a no that is given and not carried out yet', () => {
  const text = { type: 'text' as const, body: 'hi' };
  it('is asked before every try, on both lines, and holds everything but the one answer to STOP', async () => {
    const calls: [string, boolean][] = [];
    let no = true;
    const x = kit(5, undefined, async (_to, line, plain) => {
      calls.push([line, plain]);
      return no;
    });
    x.windows.opened(x.h, x.clock.now());
    x.windows.opened(x.h, x.clock.now(), 'venue');
    expect(await x.sender.send(x.h, text, { purpose: 't' })).toMatchObject({ ok: false, reason: 'opted_out', attempts: 0 });
    expect(await x.sender.send(x.h, text, { purpose: 't', line: 'venue' })).toMatchObject({ ok: false, reason: 'opted_out' });
    expect(calls).toEqual([['people', true], ['venue', true]]);
    expect(x.graph.sent).toHaveLength(0);
    expect(await x.sender.send(x.h, text, { purpose: 't', allowOptedOut: true })).toMatchObject({ ok: true });
    no = false;
    // It comes in while the message waits for its second try.
    x.graph.failNext(1, 500, 131000);
    const { graph } = x;
    const request = graph.request.bind(graph);
    graph.request = async (r) => {
      no = true;
      return request(r);
    };
    expect(await x.sender.send(x.h, text, { purpose: 't' })).toMatchObject({ ok: false, reason: 'opted_out', attempts: 1 });
  });

  it('of another venue on the number only holds a message back: it is told apart, and goes when asked again', async () => {
    let no: boolean | 'later' = 'later';
    const x = kit(5, undefined, async () => no);
    x.windows.opened(x.h, x.clock.now(), 'venue');
    expect(await x.sender.send(x.h, text, { purpose: 't', line: 'venue', idempotencyKey: 'k' })).toMatchObject({ ok: false, reason: 'later', attempts: 0 });
    expect(x.graph.sent).toHaveLength(0);
    no = false;
    expect(await x.sender.send(x.h, text, { purpose: 't', line: 'venue', idempotencyKey: 'k' })).toMatchObject({ ok: true });
  });

  it('can not be asked: nothing is sent', async () => {
    const x = kit(5, undefined, async () => {
      throw new Error('away');
    });
    x.windows.opened(x.h, x.clock.now());
    await expect(x.sender.send(x.h, text, { purpose: 't' })).rejects.toThrow('away');
    expect(x.graph.sent).toHaveLength(0);
  });
});

describe("the person's own setting, asked before each message", () => {
  const text = { type: 'text' as const, body: 'hi' };
  const itsOn = { type: 'template' as const, name: 'its_on' as const, vars: ['Saffron Yard', 'Fri 4 Dec', '8pm'], buttonPayloads: ['v1:out:p1'] };
  /** A person with an open window and every yes in the gateway, and what their own setting is asked. */
  function asked(answer: () => boolean | Promise<boolean>) {
    const calls: [string, boolean][] = [];
    const x = kit(5, async (_to, kind, plain) => {
      calls.push([kind, plain]);
      return answer();
    });
    x.windows.opened(x.h, x.clock.now());
    x.windows.opened(x.h, x.clock.now(), 'venue');
    for (const kind of ['wa_plan_updates', 'wa_marketing'] as const) x.consent.record({ subject: x.h, kind, granted: true, source: 'app_settings', noticeVersion: 'v', at: x.clock.now() });
    return { ...x, calls };
  }

  it('a no stops templates and plain messages, whatever the gateway still holds, and spends nothing', async () => {
    const x = asked(() => true);
    expect(await x.sender.send(x.h, itsOn, { purpose: 't' })).toMatchObject({ ok: false, reason: 'no_consent', attempts: 0 });
    expect(await x.sender.send(x.h, text, { purpose: 't' })).toMatchObject({ ok: false, reason: 'no_consent' });
    expect(x.calls).toEqual([['wa_plan_updates', false], ['wa_plan_updates', true]]);
    expect(x.graph.sent).toHaveLength(0);
    expect(x.meter.report(x.clock.now()).spentUsd).toBe(0);
  });
  it('it is asked again before a second try', async () => {
    let no = false;
    const x = asked(() => no);
    x.graph.failNext(1, 503, 131016);
    const request = x.graph.request.bind(x.graph);
    x.graph.request = async (r) => {
      const res = await request(r);
      no = true;
      return res;
    };
    expect(await x.sender.send(x.h, itsOn, { purpose: 't' })).toMatchObject({ ok: false, reason: 'no_consent', attempts: 1 });
    expect(x.graph.sent).toHaveLength(0);
  });
  it('a STOP that comes in while it is asked counts', async () => {
    const x = asked(() => {
      x.optOut.add(x.h, x.clock.now());
      return false;
    });
    expect(await x.sender.send(x.h, text, { purpose: 't' })).toMatchObject({ ok: false, reason: 'opted_out' });
  });
  it('it can not be asked: nothing is sent, and the same message can go later', async () => {
    let away = true;
    const x = asked(() => {
      if (away) throw new Error('away');
      return false;
    });
    await expect(x.sender.send(x.h, itsOn, { purpose: 't', idempotencyKey: 'k' })).rejects.toThrow('away');
    expect(x.graph.sent).toHaveLength(0);
    away = false;
    expect(await x.sender.send(x.h, itsOn, { purpose: 't', idempotencyKey: 'k' })).toMatchObject({ ok: true });
  });
  it('venue talk and the answer to STOP do not depend on it', async () => {
    const x = asked(() => true);
    expect(await x.sender.send(x.h, text, { purpose: 'venue', line: 'venue' })).toMatchObject({ ok: true });
    expect(await x.sender.send(x.h, text, { purpose: 'stop', allowOptedOut: true })).toMatchObject({ ok: true });
    expect(x.calls).toEqual([]);
  });
});

describe('sender checks', () => {
  it('sends free-form text only inside the 24-hour window', async () => {
    const r1 = await k.sender.send(k.h, { type: 'text', body: 'hi' }, { purpose: 't' });
    expect(r1).toMatchObject({ ok: false, reason: 'window_closed' });
    k.windows.opened(k.h, k.clock.now());
    const r2 = await k.sender.send(k.h, { type: 'text', body: 'hi' }, { purpose: 't' });
    expect(r2).toMatchObject({ ok: true, costUsd: 0 });
    k.clock.advance(25 * HOUR);
    expect(await k.sender.send(k.h, { type: 'text', body: 'hi' }, { purpose: 't' })).toMatchObject({ ok: false, reason: 'window_closed' });
  });
  it('sends a template only with the right consent', async () => {
    const msg = { type: 'template' as const, name: 'its_on' as const, vars: ['Saffron Yard', 'Fri 4 Dec', '8pm'], buttonPayloads: ['v1:out:p1'] };
    expect(await k.sender.send(k.h, msg, { purpose: 't' })).toMatchObject({ ok: false, reason: 'no_consent' });
    k.consent.record({ subject: k.h, kind: 'wa_plan_updates', granted: true, source: 'whatsapp_reply', noticeVersion: 'v', at: k.clock.now() });
    const r = await k.sender.send(k.h, msg, { purpose: 't' });
    expect(r).toMatchObject({ ok: true, costUsd: 0.004 });
    const body = k.graph.last()!.body as { type: string; template: { name: string } };
    expect(body.type).toBe('template');
    expect(body.template.name).toBe('its_on');
  });
  it('never messages an opted-out number, except the STOP confirmation', async () => {
    k.windows.opened(k.h, k.clock.now());
    k.optOut.add(k.h, k.clock.now());
    expect(await k.sender.send(k.h, { type: 'text', body: 'hi' }, { purpose: 't' })).toMatchObject({ ok: false, reason: 'opted_out' });
    expect(await k.sender.send(k.h, { type: 'text', body: 'bye' }, { purpose: 'stop', allowOptedOut: true })).toMatchObject({ ok: true });
  });
  it('refuses messages that break Cloud API limits', async () => {
    k.windows.opened(k.h, k.clock.now());
    const r = await k.sender.send(k.h, { type: 'buttons', body: 'x', buttons: [{ id: 'a', title: 'This title is far too long' }] }, { purpose: 't' });
    expect(r).toMatchObject({ ok: false, reason: 'invalid' });
    expect(k.graph.sent).toHaveLength(0);
  });
  it('refuses when there is no number on file', async () => {
    k.vault.delete(k.h);
    expect(await k.sender.send(k.h, { type: 'text', body: 'hi' }, { purpose: 't' })).toMatchObject({ ok: false, reason: 'no_contact' });
  });
  it('holds non-essential templates when the budget is used up', async () => {
    k = kit(0.004);
    k.consent.record({ subject: k.h, kind: 'wa_plan_updates', granted: true, source: 'whatsapp_reply', noticeVersion: 'v', at: k.clock.now() });
    const reminder = { type: 'template' as const, name: 'vote_reminder' as const, vars: ['1', '2', 'Dinner', '6pm'], buttonPayloads: ['v1:votemenu:p1', 'v1:out:p1'] };
    expect(await k.sender.send(k.h, reminder, { purpose: 't' })).toMatchObject({ ok: true });
    expect(await k.sender.send(k.h, reminder, { purpose: 't' })).toMatchObject({ ok: false, reason: 'budget' });
    const itsOn = { type: 'template' as const, name: 'its_on' as const, vars: ['Saffron Yard', 'Fri 4 Dec', '8pm'], buttonPayloads: ['v1:out:p1'] };
    expect(await k.sender.send(k.h, itsOn, { purpose: 't' })).toMatchObject({ ok: true });
  });
});

describe('sender retry and rate limits', () => {
  beforeEach(() => k.windows.opened(k.h, k.clock.now()));
  it('retries 429 and 5xx with backoff, then succeeds', async () => {
    k.graph.failNext(1, 429, 130429);
    k.graph.failNext(1, 503);
    const t0 = k.clock.now().getTime();
    const r = await k.sender.send(k.h, { type: 'text', body: 'hi' }, { purpose: 't' });
    expect(r).toMatchObject({ ok: true, attempts: 3 });
    expect(k.clock.now().getTime() - t0).toBe(500 + 1000);
  });
  it('gives up after 4 attempts', async () => {
    k.graph.failNext(5, 500);
    expect(await k.sender.send(k.h, { type: 'text', body: 'hi' }, { purpose: 't' })).toMatchObject({ ok: false, reason: 'api_error', attempts: 4 });
  });
  it('does not retry a bad request', async () => {
    k.graph.failNext(1, 400, 100, 'Invalid parameter');
    expect(await k.sender.send(k.h, { type: 'text', body: 'hi' }, { purpose: 't' })).toMatchObject({ ok: false, attempts: 1, errorCode: 100 });
  });
  it('records a marketing opt-out when Meta reports 131050', async () => {
    k.consent.record({ subject: k.h, kind: 'wa_marketing', granted: true, source: 'app_settings', noticeVersion: 'v', at: k.clock.now() });
    k.graph.failNext(1, 400, 131050);
    const r = await k.sender.send(k.h, { type: 'template', name: 'take_prompt', vars: ['Saffron Yard', 'https://t.example/x'] }, { purpose: 't' });
    expect(r).toMatchObject({ ok: false, reason: 'opted_out' });
    expect(k.consent.has(k.h, 'wa_marketing')).toBe(false);
  });
  it('keeps a gap between two messages to the same person', async () => {
    const t0 = k.clock.now().getTime();
    await k.sender.send(k.h, { type: 'text', body: '1' }, { purpose: 't' });
    await k.sender.send(k.h, { type: 'text', body: '2' }, { purpose: 't' });
    expect(k.clock.now().getTime() - t0).toBe(1000);
  });
  it('limits overall throughput', async () => {
    const clock = new FakeClock();
    const lim = new SendRateLimiter(clock, 2, 0);
    const t0 = clock.now().getTime();
    for (let i = 0; i < 6; i++) await lim.acquire(`r${i}`);
    expect(clock.now().getTime() - t0).toBeGreaterThanOrEqual(2000);
  });
});

describe('status tracking', () => {
  it('moves forward only and ignores repeats', () => {
    const s = new StatusTracker();
    const seen: string[] = [];
    s.onChange((_, st) => seen.push(st));
    const h = 'ph_x' as const;
    s.track({ messageId: 'm1', to: h, purpose: 't', createdAt: new Date() });
    s.update('m1', 'read', new Date());
    s.update('m1', 'delivered', new Date());
    s.update('m1', 'read', new Date());
    expect(s.get('m1')?.status).toBe('read');
    expect(seen).toEqual(['read']);
    expect(s.get('m1')?.history.map((x) => x.status)).toEqual(['accepted', 'read', 'delivered']);
    expect(s.update('unknown', 'sent', new Date())).toBe(false);
  });
  it('keeps failed as final and records error codes', () => {
    const s = new StatusTracker();
    s.track({ messageId: 'm1', to: 'ph_x', purpose: 't', createdAt: new Date() });
    s.update('m1', 'failed', new Date(), [131026]);
    s.update('m1', 'delivered', new Date());
    expect(s.get('m1')).toMatchObject({ status: 'failed', errorCodes: [131026] });
  });
});
