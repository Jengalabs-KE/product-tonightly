/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed mocks and fixtures */
import { describe, expect, it } from 'vitest';
import { createDemo } from '../src/sim/demo.js';
import { fixture, GUEST, GUEST2 } from './helpers.js';

describe('webhook receiver end to end, on recorded fixtures', () => {
  it('rejects a bad signature with 401 and does nothing', async () => {
    const d = createDemo();
    const f = fixture('text-join');
    const r = await d.gw.handleWebhook(f.raw, 'sha256=' + '0'.repeat(64));
    expect(r.status).toBe(401);
    expect(d.graph.sent).toHaveLength(0);
  });
  it('handles a recorded JOIN once, even when Meta delivers it three times', async () => {
    const d = createDemo();
    const f = fixture('text-join');
    const r1 = await d.gw.handleWebhook(f.raw, f.signature);
    const r2 = await d.gw.handleWebhook(f.raw, f.signature);
    const r3 = await d.gw.handleWebhook(Buffer.from(f.raw), f.signature);
    expect(r1).toMatchObject({ status: 200, handled: 1 });
    expect(r2).toMatchObject({ status: 200, duplicates: 1, handled: 0 });
    expect(r3).toMatchObject({ status: 200, duplicates: 1 });
    expect(d.graph.to(GUEST)).toHaveLength(1);
  });
  it('a recorded off-topic message gets only the pointer to the app', async () => {
    const d = createDemo();
    const f = fixture('text-offtopic');
    await d.gw.handleWebhook(f.raw, f.signature);
    expect((d.graph.last(GUEST)!.body as any).text.body).toContain('I can only help with your Tonightly plans');
  });
  it('a recorded batch is handled event by event', async () => {
    const d = createDemo();
    const f = fixture('batch-mixed');
    const r = await d.gw.handleWebhook(f.raw, f.signature);
    expect(r.handled).toBe(1); // the JOIN; the statuses are for a message this run never sent
    expect(r.ignored).toBe(2);
    expect(d.graph.to(GUEST2)).toHaveLength(1);
  });
  it('statuses settle the cost meter (delivered bills, failed refunds)', async () => {
    const d = createDemo();
    await d.say(GUEST, 'JOIN K7Q2XD');
    d.huddle.lock('plan_demo');
    d.clock.advance(25 * 3600_000); // window closed: the template is billed
    const [res] = await d.gw.notifyItsOn('plan_demo', new Date('2026-12-05T17:00:00Z'));
    if (!res?.result.ok) throw new Error('expected a send');
    const id = res.result.messageId;
    expect(d.gw.costReport().spentUsd).toBeCloseTo(0.004, 6);
    await d.deliver(d.inbound.status(id, GUEST, 'failed', d.clock.now(), { errors: [{ code: 131026 }] }));
    expect(d.gw.costReport().spentUsd).toBe(0);
    expect(d.gw.ctx.statuses.get(id)?.status).toBe('failed');
  });
  it('ignores messages addressed to another number on the same account', async () => {
    const d = createDemo({ phoneNumberId: '999999999999999' });
    const f = fixture('text-join');
    const r = await d.gw.handleWebhook(f.raw, f.signature);
    expect(r.ignored).toBe(1);
    expect(d.graph.sent).toHaveLength(0);
  });
  it('a payload for another webhook field is acknowledged, not retried forever', async () => {
    const d = createDemo();
    const raw = JSON.stringify({ object: 'page', entry: [] });
    const { signBody } = await import('../src/webhook/verify.js');
    const r = await d.gw.handleWebhook(raw, signBody(raw, d.cfg.appSecret));
    expect(r).toMatchObject({ status: 200, ignored: 1 });
  });
  it('a failing handler returns 500 and the event is handled on the retry', async () => {
    const d = createDemo();
    const f = fixture('text-join');
    const orig = d.huddle.findPlanByCode.bind(d.huddle);
    let fail = true;
    d.huddle.findPlanByCode = async (code: string) => {
      if (fail) {
        fail = false;
        throw new Error('huddle down');
      }
      return orig(code);
    };
    expect((await d.gw.handleWebhook(f.raw, f.signature)).status).toBe(500);
    expect((await d.gw.handleWebhook(f.raw, f.signature)).handled).toBe(1);
  });
});
