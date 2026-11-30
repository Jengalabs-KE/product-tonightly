import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CODE_PATTERN, MIN_FILL_MS, looksLikeBot, makeReferralCode, normaliseContact, validate } from '../src/lib/forms/schema.ts';
import { NETLIFY_FORM_NAMES, netlifyStore, noneStore, storeName, supabaseStore } from '../src/lib/forms/store.ts';
import { createDevStore } from '../src/lib/forms/dev-json-store.ts';

const NOW = new Date('2026-11-29T12:00:00Z');
const waitlist = { name: 'Test Person', contact: '0712 345 678', area: 'Westlands', persona: 'student', consent: 'on' };

test('contacts: Kenyan numbers become +254, emails are lower-cased, junk is refused', () => {
  assert.deepEqual(normaliseContact('0712 345 678'), { type: 'phone', value: '+254712345678' });
  assert.deepEqual(normaliseContact('0110-123-456'), { type: 'phone', value: '+254110123456' });
  assert.deepEqual(normaliseContact('254712345678'), { type: 'phone', value: '+254712345678' });
  assert.deepEqual(normaliseContact('+44 20 7946 0000'), { type: 'phone', value: '+442079460000' });
  assert.deepEqual(normaliseContact(' Someone@Example.COM '), { type: 'email', value: 'someone@example.com' });
  for (const bad of ['', '12345', 'not-an-email@', '0812345678', 'a@b']) assert.equal(normaliseContact(bad), null, bad);
});

test('referral codes are 6 readable characters', () => {
  for (let i = 0; i < 200; i++) assert.match(makeReferralCode(), CODE_PATTERN);
  assert.equal(makeReferralCode(() => new Uint8Array([0, 1, 2, 31, 32, 255])), 'ABC9A9');
});

test('waitlist: a good entry becomes a clean row', () => {
  const r = validate('waitlist', { ...waitlist, referred_by: ' k7q2-xa ' }, NOW);
  assert.ok(r.ok);
  assert.deepEqual(r.row, {
    name: 'Test Person', contact: '+254712345678', contact_type: 'phone', area: 'Westlands', persona: 'student',
    referred_by: 'K7Q2XA', consent_version: '2026-11-30',
  });
});

test('waitlist: missing consent, bad area and bad code give plain messages per field', () => {
  const r = validate('waitlist', { ...waitlist, consent: undefined, area: 'Atlantis', referred_by: 'O0O0' }, NOW);
  assert.equal(r.ok, false);
  if (!r.ok) assert.deepEqual(Object.keys(r.errors).sort(), ['area', 'consent', 'referred_by']);
});

test('event: dates must be today or later, links must be web links', () => {
  const base = {
    event_name: 'Rooftop jazz', organiser: 'Made-up Promotions', starts_on: '2026-12-05', starts_at: '19:30', venue_name: 'Saffron Yard',
    area: 'Westlands', category: 'nightlife', ticket_link: 'https://tickets.example/jazz', contact: 'org@example.com', has_rights: 'on', consent: 'on',
  };
  assert.ok(validate('event_submission', base, NOW).ok);
  const past = validate('event_submission', { ...base, starts_on: '2026-11-01' }, NOW);
  assert.ok(!past.ok && 'starts_on' in past.errors);
  const js = validate('event_submission', { ...base, ticket_link: 'javascript:alert(1)' }, NOW);
  assert.ok(!js.ok && 'ticket_link' in js.errors);
  const noRights = validate('event_submission', { ...base, has_rights: undefined }, NOW);
  assert.ok(!noRights.ok && 'has_rights' in noRights.errors);
});

test('venue claim: WhatsApp booking requests need a phone number', () => {
  const base = { venue_name: 'Saffron Yard', area: 'Westlands', claimant_name: 'Test Owner', role: 'owner', whatsapp_bookings: 'on', consent: 'on' };
  const email = validate('venue_claim', { ...base, contact: 'owner@example.com' }, NOW);
  assert.ok(!email.ok && 'whatsapp_bookings' in email.errors);
  const phone = validate('venue_claim', { ...base, contact: '0712 000 222' }, NOW);
  assert.ok(phone.ok && phone.row.whatsapp_bookings === true);
});

test('spam guard: honeypot or a too-fast send looks like a bot', () => {
  const t = 1_000_000;
  assert.equal(looksLikeBot({ leave_blank: 'http://spam' }, t), true);
  assert.equal(looksLikeBot({ started_at: String(t - 500) }, t), true);
  assert.equal(looksLikeBot({ started_at: String(t - MIN_FILL_MS - 1) }, t), false);
  assert.equal(looksLikeBot({}, t), false);
});

test('store choice: json in dev, supabase when keys are set, otherwise netlify', () => {
  assert.equal(storeName({ DEV: true }), 'json');
  assert.equal(storeName({ DEV: false }), 'netlify');
  assert.equal(storeName({ DEV: false, PUBLIC_STORE: 'netlify' }), 'netlify');
  assert.equal(storeName({ DEV: false, PUBLIC_SUPABASE_URL: 'https://x.supabase.co', PUBLIC_SUPABASE_ANON_KEY: 'k' }), 'supabase');
  assert.equal(storeName({ DEV: true, PUBLIC_STORE: 'none' }), 'none');
});

test('none store keeps nothing and says so', async () => {
  assert.deepEqual(await noneStore.submit('waitlist', waitlist), { ok: false, error: 'not_configured' });
});

const fakeFetch = (responses: Array<{ status: number; body?: unknown }>, calls: Array<{ url: string; init: RequestInit }>) =>
  (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses.shift()!;
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;

test('supabase store: inserts only, with the public key, and returns the referral code', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const store = supabaseStore('https://proj.supabase.co/', 'anon-key', fakeFetch([{ status: 201 }], calls));
  const res = await store.submit('waitlist', { ...waitlist, started_at: '1' });
  assert.ok(res.ok && res.referralCode && CODE_PATTERN.test(res.referralCode));
  assert.equal(calls[0].url, 'https://proj.supabase.co/rest/v1/waitlist');
  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(headers.Prefer, 'return=minimal');
  assert.equal(headers.apikey, 'anon-key');
  const sent = JSON.parse(String(calls[0].init.body));
  assert.equal(sent.contact, '+254712345678');
  assert.equal(sent.referral_code, res.ok ? res.referralCode : '');
  assert.ok(!('consent' in sent) && !('started_at' in sent) && !('leave_blank' in sent));
});

test('supabase store: retries a taken code, reports duplicates, rate limits and bots', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const taken = { status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint "waitlist_referral_code_key"' } };
  const store = supabaseStore('https://p.supabase.co', 'k', fakeFetch([taken, { status: 201 }], calls));
  const ok = await store.submit('waitlist', waitlist);
  assert.ok(ok.ok);
  assert.equal(calls.length, 2);

  const dup = { status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint "waitlist_contact_key"' } };
  assert.deepEqual(await supabaseStore('https://p', 'k', fakeFetch([dup], [])).submit('waitlist', waitlist), { ok: true, duplicate: true });

  const busy = { status: 400, body: { code: 'P0001', message: 'busy' } };
  assert.deepEqual(await supabaseStore('https://p', 'k', fakeFetch([busy], [])).submit('waitlist', waitlist), { ok: false, error: 'busy' });

  const limited = { status: 400, body: { code: 'P0001', message: 'rate_limited' } };
  assert.deepEqual(await supabaseStore('https://p', 'k', fakeFetch([limited], [])).submit('waitlist', waitlist), { ok: false, error: 'rate_limited' });

  const botCalls: Array<{ url: string; init: RequestInit }> = [];
  assert.deepEqual(await supabaseStore('https://p', 'k', fakeFetch([], botCalls)).submit('waitlist', { ...waitlist, leave_blank: 'x' }), { ok: true });
  assert.equal(botCalls.length, 0);
});

test('netlify store: posts the form URL-encoded to "/", with its name, consent version and a referral code', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const res = await netlifyStore(fakeFetch([{ status: 200 }], calls)).submit('waitlist', { ...waitlist, referred_by: 'k7q2xa', leave_blank: '', started_at: '1' });
  assert.ok(res.ok && res.referralCode && CODE_PATTERN.test(res.referralCode));
  assert.equal(calls[0].url, '/');
  assert.equal((calls[0].init.headers as Record<string, string>)['Content-Type'], 'application/x-www-form-urlencoded');
  const sent = new URLSearchParams(String(calls[0].init.body));
  assert.equal(sent.get('form-name'), 'waitlist');
  assert.equal(sent.get('contact'), '+254712345678');
  assert.equal(sent.get('referred_by'), 'K7Q2XA');
  assert.equal(sent.get('referral_code'), res.ok ? res.referralCode : '');
  assert.ok(sent.get('consent_version'));

  const ev: Array<{ url: string; init: RequestInit }> = [];
  const takedown = { subject: 'A listing', request_type: 'correct', relation: 'venue', contact: 'a@b.co', consent: 'on' };
  assert.deepEqual(await netlifyStore(fakeFetch([{ status: 200 }], ev)).submit('takedown', takedown), { ok: true, referralCode: undefined });
  const body = new URLSearchParams(String(ev[0].init.body));
  assert.equal(body.get('form-name'), NETLIFY_FORM_NAMES.takedown);
  assert.equal(body.has('referral_code'), false);
});

test('netlify store: bots are thanked quietly, bad entries are checked first, failures are reported', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  assert.deepEqual(await netlifyStore(fakeFetch([], calls)).submit('waitlist', { ...waitlist, leave_blank: 'x' }), { ok: true });
  const bad = await netlifyStore(fakeFetch([], calls)).submit('waitlist', { ...waitlist, consent: '' });
  assert.ok(!bad.ok && bad.error === 'invalid' && bad.fieldErrors?.consent);
  assert.equal(calls.length, 0);
  assert.deepEqual(await netlifyStore(fakeFetch([{ status: 404 }], [])).submit('waitlist', waitlist), { ok: false, error: 'server' });
  const offline = (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch;
  assert.deepEqual(await netlifyStore(offline).submit('waitlist', waitlist), { ok: false, error: 'network' });
});

test('netlify form names are unique', () => {
  const names = Object.values(NETLIFY_FORM_NAMES);
  assert.equal(new Set(names).size, names.length);
});

test('dev json store: saves rows, rate limits, ranks referrals up', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tn-site-'));
  try {
    let clock = NOW.getTime();
    const store = createDevStore(dir, () => clock);
    const first = store.submit('waitlist', waitlist, 'a');
    assert.ok(first.ok && first.position === 1 && first.referralCode);
    assert.deepEqual(store.submit('waitlist', waitlist, 'a'), { ok: true, duplicate: true });

    // 12 people join from different connections, then two friends use person 13's code.
    for (let i = 0; i < 12; i++) store.submit('waitlist', { ...waitlist, contact: `07120000${String(i).padStart(2, '0')}` }, `c${i}`);
    const late = store.submit('waitlist', { ...waitlist, contact: 'late@example.com' }, 'late');
    assert.ok(late.ok && late.position === 14);
    store.submit('waitlist', { ...waitlist, contact: 'f1@example.com', referred_by: late.ok ? late.referralCode : '' }, 'f1');
    const f2 = store.submit('waitlist', { ...waitlist, contact: 'f2@example.com', referred_by: late.ok ? late.referralCode : '' }, 'f2');
    assert.ok(f2.ok);
    const rows = JSON.parse(readFileSync(join(dir, 'waitlist.json'), 'utf8'));
    assert.equal(rows.length, 16);
    assert.ok(rows.every((r: Record<string, unknown>) => !('consent' in r) && r.consent_version));

    // Rate limit: 5 per connection per form in 10 minutes.
    for (let i = 0; i < 4; i++) store.submit('takedown', { subject: 'x', request_type: 'other', relation: 'other', contact: 'a@b.co', consent: 'on' }, 'r');
    const fifth = store.submit('takedown', { subject: 'x', request_type: 'other', relation: 'other', contact: 'a@b.co', consent: 'on' }, 'r');
    assert.ok(fifth.ok);
    assert.deepEqual(store.submit('takedown', {}, 'r'), { ok: false, error: 'rate_limited' });
    clock += 11 * 60_000;
    const again = store.submit('takedown', {}, 'r'); // allowed again; now it fails on the empty fields instead
    assert.ok(!again.ok && again.error === 'invalid');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
