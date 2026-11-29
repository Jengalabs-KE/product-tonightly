/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed mocks and fixtures */
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDemo, type Demo, lastText, PEOPLE } from '../src/sim/demo.js';
import { DAY, HOUR } from '../src/util/clock.js';

let d: Demo;
const A = PEOPLE.amani.phone;
// Smallest valid-looking JPEG header plus padding: enough for the signature check.
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 7)]);

beforeEach(() => {
  d = createDemo();
  d.graph.addMedia('m1', JPEG, 'image/jpeg');
});

const forward = (id = 'm1', caption = 'Afro night Sat! Call 0700 000 000 for tables') => d.deliver(d.inbound.image(A, id, d.clock.now(), { caption, forwarded: true }));

describe('forwarded posters', () => {
  it('asks once for permission before using posters', async () => {
    await forward();
    const m = d.graph.last(A)!.body as any;
    expect(m.interactive.body.text).toContain('Can we use posters you send us');
    expect(m.interactive.action.buttons.map((b: any) => b.reply.title)).toEqual(['Yes, use it', 'No']);
    expect(d.discovery.items).toHaveLength(0);
  });
  it('with a yes, the image goes to the discovery queue with a redacted caption', async () => {
    await forward();
    await d.tap(A, 'v1:poster:yes', 'Yes, use it');
    expect(d.discovery.items).toHaveLength(1);
    const c = d.discovery.items[0]!;
    expect(c).toMatchObject({ kind: 'poster', source: 'whatsapp_forward', forwarded: true, submitterRef: d.ref(A) });
    expect(c.caption).toBe('Afro night Sat! Call [phone] for tables');
    expect(c.media.sha256).toBe(createHash('sha256').update(JPEG).digest('hex'));
    expect(c.consent).toMatchObject({ kind: 'poster_use', noticeVersion: 'wa-poster-v1' });
    expect(JSON.stringify(c)).not.toContain(A);
    expect(lastText(d, A)).toContain('Unconfirmed');
  });
  it('later posters go straight through', async () => {
    await forward();
    await d.tap(A, 'v1:poster:yes', 'Yes, use it');
    d.graph.addMedia('m2', Buffer.concat([JPEG, Buffer.from('x')]), 'image/jpeg');
    await forward('m2');
    expect(d.discovery.items).toHaveLength(2);
  });
  it('with a no, nothing is kept', async () => {
    await forward();
    await d.tap(A, 'v1:poster:no', 'No');
    expect(d.discovery.items).toHaveLength(0);
    expect(d.gw.ctx.pendingPosters.has(d.hash(A))).toBe(false);
    expect(lastText(d, A)).toContain("we won't use it");
  });
  it('the same poster twice is queued once', async () => {
    await forward();
    await d.tap(A, 'v1:poster:yes', 'Yes');
    await forward();
    expect(d.discovery.items).toHaveLength(1);
  });
  it('refuses files that are not images, whatever the label says', async () => {
    d.graph.addMedia('m3', Buffer.from('%PDF-1.7 not an image at all....'), 'image/jpeg');
    d.gw.ctx.consent.record({ subject: d.hash(A), kind: 'poster_use', granted: true, source: 'whatsapp_reply', noticeVersion: 'wa-poster-v1', at: d.clock.now() });
    await forward('m3');
    expect(d.discovery.items).toHaveLength(0);
    expect(lastText(d, A)).toContain('as a photo');
  });
  it('limits posters per person per day', async () => {
    d.gw.ctx.consent.record({ subject: d.hash(A), kind: 'poster_use', granted: true, source: 'whatsapp_reply', noticeVersion: 'wa-poster-v1', at: d.clock.now() });
    for (let i = 0; i < 11; i++) await forward();
    expect(lastText(d, A)).toContain('Send more tomorrow');
  });
  it('a poster waiting for a yes is dropped after 24 hours', async () => {
    await forward();
    d.clock.advance(25 * HOUR);
    await d.gw.tick();
    expect(d.gw.ctx.pendingPosters.has(d.hash(A))).toBe(false);
  });
  it('stored poster images are deleted after 30 days', async () => {
    await forward();
    await d.tap(A, 'v1:poster:yes', 'Yes');
    expect(await d.gw.ctx.media.list()).toHaveLength(1);
    d.clock.advance(31 * DAY);
    await d.gw.tick();
    expect(await d.gw.ctx.media.list()).toHaveLength(0);
  });
});
