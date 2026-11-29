import { describe, expect, it } from 'vitest';
import { testConfig } from '../src/config.js';
import { IdempotencyStore } from '../src/webhook/dedupe.js';
import { parseWebhook, PayloadError } from '../src/webhook/parse.js';
import { signBody, verifySignature, verifySubscription } from '../src/webhook/verify.js';
import { DAY } from '../src/util/clock.js';
import { fixture, GUEST, GUEST2, VENUE } from './helpers.js';

const cfg = testConfig();

describe('subscription check (GET /webhook)', () => {
  it('echoes the challenge when the token matches', () => {
    const q = new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': cfg.verifyToken, 'hub.challenge': '1158201444' });
    expect(verifySubscription(q, cfg.verifyToken)).toEqual({ ok: true, challenge: '1158201444' });
  });
  it('refuses a wrong token, a wrong mode or a missing challenge', () => {
    expect(verifySubscription(new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': 'nope', 'hub.challenge': '1' }), cfg.verifyToken).ok).toBe(false);
    expect(verifySubscription(new URLSearchParams({ 'hub.mode': 'unsubscribe', 'hub.verify_token': cfg.verifyToken, 'hub.challenge': '1' }), cfg.verifyToken).ok).toBe(false);
    expect(verifySubscription(new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': cfg.verifyToken }), cfg.verifyToken).ok).toBe(false);
  });
});

describe('signature check (X-Hub-Signature-256)', () => {
  const names = ['text-join', 'button-vote-in', 'venue-button-yes', 'image-poster-forwarded', 'status-delivered', 'batch-mixed'];
  it.each(names)('accepts the recorded signature for %s', (name) => {
    const f = fixture(name);
    expect(verifySignature(f.raw, f.signature, cfg.appSecret)).toBe(true);
  });
  it('rejects a body changed by one byte', () => {
    const f = fixture('text-join');
    expect(verifySignature(f.raw.replace('JOIN', 'JOIM'), f.signature, cfg.appSecret)).toBe(false);
  });
  it('rejects a missing, malformed or wrong-secret header', () => {
    const f = fixture('text-join');
    expect(verifySignature(f.raw, undefined, cfg.appSecret)).toBe(false);
    expect(verifySignature(f.raw, 'md5=abc', cfg.appSecret)).toBe(false);
    expect(verifySignature(f.raw, signBody(f.raw, 'other-secret'), cfg.appSecret)).toBe(false);
  });
  it('signs exact bytes: re-serialised JSON does not match', () => {
    const f = fixture('text-join');
    expect(verifySignature(JSON.stringify(f.json), f.signature, cfg.appSecret)).toBe(false);
  });
});

describe('parsing recorded payloads', () => {
  it('reads a text message with profile first name', () => {
    const [e] = parseWebhook(fixture('text-join').json);
    expect(e).toMatchObject({ kind: 'message', from: GUEST, messageId: 'wamid.IN001', profileName: 'Amani', content: { type: 'text', text: 'JOIN K7Q2XD' } });
    expect(e && e.kind === 'message' && e.at.toISOString()).toBe('2026-12-04T09:00:00.000Z');
  });
  it('reads an interactive button reply and its context', () => {
    const [e] = parseWebhook(fixture('button-vote-in').json);
    expect(e).toMatchObject({ kind: 'message', replyTo: 'wamid.OUT010', content: { type: 'button', id: 'v1:vote:plan_demo:pitch_a:in', title: 'In' } });
  });
  it('reads a list reply', () => {
    const [e] = parseWebhook(fixture('list-pick-pitch').json);
    expect(e).toMatchObject({ content: { type: 'list', id: 'v1:pick:plan_demo:pitch_a' } });
  });
  it('reads a template quick-reply button as a button', () => {
    const [e] = parseWebhook(fixture('template-button-cant-make-it').json);
    expect(e).toMatchObject({ from: GUEST2, content: { type: 'button', id: 'v1:out:plan_demo' } });
    const [v] = parseWebhook(fixture('venue-button-yes').json);
    expect(v).toMatchObject({ from: VENUE, content: { type: 'button', id: 'v1:bk:bk_demo:yes' } });
  });
  it('reads a forwarded image with caption', () => {
    const [e] = parseWebhook(fixture('image-poster-forwarded').json);
    expect(e).toMatchObject({ forwarded: true, content: { type: 'image', mediaId: '900000000000001', mimeType: 'image/jpeg' } });
  });
  it('maps unsupported types to "other"', () => {
    const [e] = parseWebhook(fixture('sticker-unsupported').json);
    expect(e).toMatchObject({ content: { type: 'other', waType: 'sticker' } });
  });
  it('reads statuses with pricing and errors', () => {
    const [d] = parseWebhook(fixture('status-delivered').json);
    expect(d).toMatchObject({ kind: 'status', status: 'delivered', recipient: GUEST, pricing: { category: 'utility', billable: true } });
    const [f] = parseWebhook(fixture('status-failed').json);
    expect(f).toMatchObject({ kind: 'status', status: 'failed', errorCodes: [131047] });
  });
  it('reads a batch with several changes and skips other fields', () => {
    const events = parseWebhook(fixture('batch-mixed').json);
    expect(events.map((e) => e.kind)).toEqual(['message', 'status', 'status']);
  });
  it('rejects payloads that are not WhatsApp Business webhooks', () => {
    expect(() => parseWebhook({ object: 'page', entry: [] })).toThrow(PayloadError);
    expect(() => parseWebhook(null)).toThrow(PayloadError);
    expect(() => parseWebhook({ object: 'whatsapp_business_account' })).toThrow(PayloadError);
  });
});

describe('idempotency', () => {
  it('handles a message id once, even when Meta retries', () => {
    const store = new IdempotencyStore();
    const now = new Date('2026-12-04T09:00:00Z');
    expect(store.claim('wamid.IN001', now)).toBe(true);
    expect(store.claim('wamid.IN001', now)).toBe(false);
    expect(store.claim('wamid.IN001', new Date(now.getTime() + 6 * DAY))).toBe(false);
  });
  it('forgets ids after the time limit and on release', () => {
    const store = new IdempotencyStore();
    const now = new Date('2026-12-04T09:00:00Z');
    store.claim('a', now);
    store.claim('b', now);
    store.release('b');
    expect(store.claim('b', now)).toBe(true);
    expect(store.sweep(new Date(now.getTime() + 8 * DAY))).toBe(2);
    expect(store.size).toBe(0);
  });
});
