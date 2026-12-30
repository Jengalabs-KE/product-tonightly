import { describe, expect, it } from 'vitest';
import { ConsentLog } from '../src/privacy/consent.js';
import { PhoneHasher } from '../src/privacy/hash.js';
import { normalisePhone, redact } from '../src/privacy/redact.js';
import { EncryptedContactVault } from '../src/privacy/vault.js';
import { createDemo, PEOPLE, PLAN } from '../src/sim/demo.js';
import { DAY } from '../src/util/clock.js';
import { GUEST } from './helpers.js';

describe('phone hashing', () => {
  const h = new PhoneHasher('pepper-0123456789abcdef');
  it('is stable across formats and never contains the number', () => {
    expect(h.hash('+1 555 010 0001')).toBe(h.hash('15550100001'));
    expect(h.hash(GUEST)).toMatch(/^ph_[0-9a-f]{32}$/);
    expect(h.hash(GUEST)).not.toContain(GUEST);
  });
  it('depends on the pepper', () => {
    expect(new PhoneHasher('another-pepper-000000').hash(GUEST)).not.toBe(h.hash(GUEST));
  });
  it('refuses a short pepper or a non-number', () => {
    expect(() => new PhoneHasher('short')).toThrow();
    expect(() => h.hash('abc')).toThrow();
  });
});

describe('contact vault', () => {
  it('stores numbers encrypted and returns them only by hash', () => {
    const v = new EncryptedContactVault('22'.repeat(32));
    const key = 'ph_abc' as const;
    v.put(key, GUEST, new Date());
    expect(v.rawBytes(key)!.toString('utf8')).not.toContain(GUEST);
    expect(v.get(key)).toBe(GUEST);
    expect(v.delete(key)).toBe(true);
    expect(v.get(key)).toBeUndefined();
  });
  it('refuses a wrong-size key', () => {
    expect(() => new EncryptedContactVault('00')).toThrow();
  });
});

describe('redaction', () => {
  it.each([
    ['Call 0700 000 000', 'Call [phone]'],
    ['WhatsApp +254 700-000-000 now', 'WhatsApp [phone] now'],
    ['Doors 9pm, KSh 1,500', 'Doors 9pm, KSh 1,500'],
    ['Sat 6 Dec 2026', 'Sat 6 Dec 2026'],
  ])('%s', (input, out) => expect(redact(input)).toBe(out));
  it('normalises numbers to digits', () => expect(normalisePhone('+1 (555) 010-0001')).toBe('15550100001'));
});

describe('consent log', () => {
  it('latest decision wins and STOP withdraws everything', () => {
    const c = new ConsentLog();
    const s = 'ph_x' as const;
    const at = new Date();
    c.record({ subject: s, kind: 'wa_plan_updates', granted: true, source: 'whatsapp_reply', noticeVersion: 'v1', at });
    c.record({ subject: s, kind: 'wa_marketing', granted: true, source: 'app_settings', noticeVersion: 'v1', at });
    expect(c.withdrawAll(s, 'whatsapp_reply', 'stop-v1', at)).toEqual(['wa_plan_updates', 'wa_marketing']);
    expect(c.has(s, 'wa_plan_updates')).toBe(false);
    expect(c.history(s)).toHaveLength(4);
  });
});

describe('what the gateway keeps', () => {
  it('logs and stores no raw phone numbers or message text', async () => {
    const d = createDemo();
    await d.say(PEOPLE.amani.phone, `JOIN ${PLAN.code}`, 'Amani Demo');
    await d.say(PEOPLE.amani.phone, 'my number is 0712 345 678, write my CV');
    const logs = JSON.stringify(d.logger.entries);
    expect(logs).not.toContain(PEOPLE.amani.phone);
    expect(logs).not.toContain('0712');
    expect(logs).not.toContain('write my CV');
    const consent = JSON.stringify(d.gw.ctx.consent.all());
    expect(consent).not.toContain(PEOPLE.amani.phone);
    expect(JSON.stringify(d.gw.ctx.statuses.all())).not.toContain(PEOPLE.amani.phone);
  });
  it('deleting a person removes their number and plan threads but keeps the opt-out hash', async () => {
    const d = createDemo();
    const A = PEOPLE.amani.phone;
    await d.say(A, `JOIN ${PLAN.code}`);
    await d.say(A, 'STOP');
    expect(await d.gw.forgetPerson(d.ref(A))).toBe(true);
    expect(d.gw.ctx.vault.get(d.hash(A))).toBeUndefined();
    expect(d.gw.ctx.threads.members(PLAN.planId)).not.toContain(d.hash(A));
    expect(d.gw.ctx.optOut.has(d.hash(A))).toBe(true);
  });
  it('drops the number 30 days after STOP and plan threads 90 days after the plan', async () => {
    const d = createDemo();
    const A = PEOPLE.amani.phone;
    const B = PEOPLE.brian.phone;
    await d.say(A, `JOIN ${PLAN.code}`);
    await d.say(B, `JOIN ${PLAN.code}`);
    await d.say(A, 'STOP');
    d.clock.advance(31 * DAY);
    await d.gw.tick();
    expect(d.gw.ctx.vault.get(d.hash(A))).toBeUndefined();
    expect(d.gw.ctx.vault.get(d.hash(B))).toBe(B);
    expect(d.gw.ctx.threads.members(PLAN.planId)).toEqual([d.hash(B)]);
    d.clock.advance(60 * DAY);
    await d.gw.tick();
    expect(d.gw.ctx.threads.members(PLAN.planId)).toEqual([]);
  });
  it('drops numbers of people silent for 12 months', async () => {
    const d = createDemo();
    await d.say(PEOPLE.amani.phone, 'hi');
    d.clock.advance(366 * DAY);
    await d.gw.tick();
    expect(d.gw.ctx.vault.get(d.hash(PEOPLE.amani.phone))).toBeUndefined();
  });
});

describe('review fixes: retention', () => {
  it('keeps consent proof 24 months after the number is deleted, then drops it', async () => {
    const d = createDemo();
    const A = PEOPLE.amani.phone;
    await d.say(A, `JOIN ${PLAN.code}`);
    d.clock.advance(800 * DAY); // consent row is now over 2 years old
    await d.gw.forgetPerson(d.ref(A));
    await d.gw.tick();
    expect(d.gw.ctx.consent.history(d.hash(A)).length).toBeGreaterThan(0);
    d.clock.advance(731 * DAY);
    await d.gw.tick();
    expect(d.gw.ctx.consent.history(d.hash(A))).toHaveLength(0);
  });
  it('deleting a person removes their poster images and counters', async () => {
    const d = createDemo();
    const A = PEOPLE.amani.phone;
    d.graph.addMedia('m1', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 1)]), 'image/jpeg');
    await d.deliver(d.inbound.image(A, 'm1', d.clock.now()));
    await d.tap(A, 'v1:poster:yes', 'Yes');
    expect(await d.gw.ctx.media.list()).toHaveLength(1);
    await d.gw.forgetPerson(d.ref(A));
    expect(await d.gw.ctx.media.list()).toHaveLength(0);
    expect([...d.gw.ctx.posterCounts.keys()].some((k) => k.startsWith(d.hash(A)))).toBe(false);
  });
  it('ignores a message with an unreadable timestamp', async () => {
    const d = createDemo();
    const b = d.inbound.text(PEOPLE.amani.phone, 'hi', new Date(NaN));
    const r = await d.gw.handleWebhook(b.raw, b.signature);
    expect(r.ignored).toBe(1);
    expect(d.gw.ctx.vault.get(d.hash(PEOPLE.amani.phone))).toBeUndefined();
  });
});

describe('second review round: returning people keep their consent proof', () => {
  it('a person who comes back after deletion keeps new and old consent rows', async () => {
    const d = createDemo();
    const A = PEOPLE.amani.phone;
    await d.say(A, `JOIN ${PLAN.code}`);
    await d.gw.forgetPerson(d.ref(A));
    d.clock.advance(100 * DAY);
    // Writing to us again brings no old yes back: the account was deleted. Only a new yes counts.
    await d.say(A, `JOIN ${PLAN.code}`);
    expect(d.gw.ctx.consent.has(d.hash(A), 'wa_plan_updates')).toBe(false);
    await d.say(A, 'START');
    d.clock.advance(800 * DAY);
    await d.gw.tick();
    expect(d.gw.ctx.consent.has(d.hash(A), 'wa_plan_updates')).toBe(true);
    // The first yes, its end with the account, and the new yes: all three are kept.
    expect(d.gw.ctx.consent.history(d.hash(A)).filter((c) => c.kind === 'wa_plan_updates').map((c) => c.granted)).toEqual([true, false, true]);
  });
});
