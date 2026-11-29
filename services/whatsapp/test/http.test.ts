/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed mocks and fixtures */
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHttpServer } from '../src/server/http.js';
import { createDemo, PLAN } from '../src/sim/demo.js';
import { fixture } from './helpers.js';

const d = createDemo();
const server = createHttpServer(d.gw);
let base = '';

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
});

describe('HTTP edge', () => {
  it('answers Meta\'s subscription check', async () => {
    const ok = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=${d.cfg.verifyToken}&hub.challenge=42`);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe('42');
    expect((await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=x&hub.challenge=42`)).status).toBe(403);
  });
  it('accepts a signed webhook and rejects an unsigned one', async () => {
    const f = fixture('text-join');
    const ok = await fetch(`${base}/webhook`, { method: 'POST', body: f.raw, headers: { 'x-hub-signature-256': f.signature, 'content-type': 'application/json' } });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ handled: 1 });
    const bad = await fetch(`${base}/webhook`, { method: 'POST', body: f.raw });
    expect(bad.status).toBe(401);
  });
  it('guards the internal command route with the bearer token', async () => {
    const body = JSON.stringify({ command: 'costReport' });
    expect((await fetch(`${base}/internal/commands`, { method: 'POST', body })).status).toBe(401);
    const ok = await fetch(`${base}/internal/commands`, { method: 'POST', body, headers: { authorization: `Bearer ${d.cfg.internalApiToken}` } });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as any).result).toMatchObject({ budgetUsd: 5 });
  });
  it('runs a booking command with ISO dates', async () => {
    const res = await fetch(`${base}/internal/commands`, {
      method: 'POST',
      headers: { authorization: `Bearer ${d.cfg.internalApiToken}` },
      body: JSON.stringify({
        command: 'requestBooking',
        args: { bookingId: 'bk_http', planId: PLAN.planId, venueId: 'venue_x', placeName: 'X', venuePublicPhone: '15550100999', partySize: 2, slot: PLAN.slot.toISOString(), windowStart: PLAN.windowStart.toISOString(), windowEnd: PLAN.windowEnd.toISOString(), guestFirstName: 'Amani', organiserRef: 'wa:ph_x', approvedAt: '2026-12-04T09:00:00Z' },
      }),
    });
    expect(((await res.json()) as any).result).toMatchObject({ route: 'deeplink' });
  });
  it('returns 400 for bad JSON and 404 elsewhere', async () => {
    expect((await fetch(`${base}/internal/commands`, { method: 'POST', body: '{', headers: { authorization: `Bearer ${d.cfg.internalApiToken}` } })).status).toBe(400);
    expect((await fetch(`${base}/nope`)).status).toBe(404);
  });
});
