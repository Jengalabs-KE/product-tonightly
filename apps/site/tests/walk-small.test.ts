// Small things a visitor meets: a contact checked with JavaScript off, leaving the waitlist, another way to ask
// for a removal, the header's links on a phone, the thank-you page and the report button's real name.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTACT_PATTERN, FIELDS, normaliseContact, validate } from '../src/lib/forms/schema.ts';
import { netlifyStore } from '../src/lib/forms/store.ts';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
let out = '';
const read = (p: string) => readFileSync(join(out, p), 'utf8');
const squeeze = (s: string) => s.replace(/\s+/g, ' ');

before(() => {
  out = mkdtempSync(join(tmpdir(), 'plansy-small-'));
  const build = spawnSync(process.execPath, [join(site, 'node_modules/astro/astro.js'), 'build', '--outDir', out], {
    cwd: site, encoding: 'utf8', env: { ...process.env, PUBLIC_CONTACT_EMAIL: '', PUBLIC_STORE: 'netlify' }, timeout: 240_000,
  });
  assert.equal(build.status, 0, `astro build failed:\n${build.stdout}\n${build.stderr}`);
});
after(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

test('the HTML pattern takes the contacts the script takes, and no others', () => {
  // A browser reads `pattern` with the v flag and matches the whole value.
  const pattern = new RegExp(`^(?:${CONTACT_PATTERN})$`, 'v');
  const good = ['0712 345 678', '0110-123-456', '(0712) 345.678', ' 0712345678 ', '254712345678', '254 712 345 678',
    '+44 20 7946 0000', '+254712345678', 'someone@example.com', ' Someone@Example.COM '];
  const bad = ['not a phone', '12345', '0812345678', '071234567', '07123456789', '+1234567', 'a@b', 'not-an-email@',
    'two words@example.com', 'https://example.com', '   '];
  for (const s of good) assert.ok(pattern.test(s) && normaliseContact(s), `should take ${JSON.stringify(s)}`);
  for (const s of bad) assert.ok(!pattern.test(s) && !normaliseContact(s), `should refuse ${JSON.stringify(s)}`);
});

test('every contact field on the four forms carries the pattern and our message', () => {
  for (const page of ['index.html', 'venues/index.html', 'organisers/index.html', 'takedown/index.html']) {
    const input = read(page).match(/<input[^>]*name="contact"[^>]*>/)?.[0] ?? '';
    assert.match(input, / pattern="/, page);
    assert.ok(input.includes(`title="${FIELDS.waitlist.find((f) => f.name === 'contact')!.message}"`), page);
    assert.equal((read(page).match(/ pattern="/g) ?? []).length, 1, `${page}: no other field has one`);
  }
});

const leaving = { request_type: 'remove_my_data', contact: '0712 345 678', consent: 'on' };

test('leaving the waitlist needs no listing and no connection to one', async () => {
  const r = validate('takedown', leaving);
  assert.ok(r.ok);
  assert.equal(r.row.subject, 'Waitlist details');
  assert.equal(r.row.relation, 'person');
  let sent = '';
  const fake = (async (_url: string, init: RequestInit) => { sent = String(init.body); return new Response(null, { status: 200 }); }) as unknown as typeof fetch;
  assert.ok((await netlifyStore(fake).submit('takedown', leaving)).ok);
  assert.equal(new URLSearchParams(sent).get('subject'), 'Waitlist details');
  assert.equal(new URLSearchParams(sent).get('relation'), 'person');
  // Every other request still says what it is about and who asks.
  const other = validate('takedown', { ...leaving, request_type: 'correct' });
  assert.ok(!other.ok && 'subject' in other.errors && 'relation' in other.errors);
});

test('the removal form asks what to do first, and gives an email address for when it will not send', () => {
  const html = squeeze(read('takedown/index.html'));
  assert.ok(html.indexOf('name="request_type"') < html.indexOf('name="subject"'));
  assert.match(html, /<b[^>]*>Form not working\?<\/b> Email <a href="mailto:support@nucleus\.business\?subject=Takedown"[^>]*>support@nucleus\.business<\/a> with "Takedown" in the subject\./);
});

test('the header links are on narrow screens too', () => {
  for (const page of ['index.html', 'venues/index.html', 'support/index.html']) {
    const nav = read(page).match(/<nav aria-label="Pages"[\s\S]*?<\/nav>/)?.[0] ?? '';
    assert.deepEqual([...nav.matchAll(/href="([^"]*)"/g)].map((m) => m[1]), ['/#how', '/venues/', '/organisers/', '/#faq'], page);
  }
});

test('the thank-you page, opened directly, does not say something was sent', () => {
  const html = read('thanks/index.html');
  assert.doesNotMatch(html, />\s*Sent\s*<|Thanks, we(&#39;|')ve got it\./);
  assert.match(html, /If you did not send one, nothing was sent from this page\./);
});

test('the waitlist form says before sending that no code comes without JavaScript', () => {
  const html = read('index.html');
  assert.match(html, /<noscript[^>]*>\s*<p[^>]*>With JavaScript off, you join the list but get no referral code\.<\/p>\s*<\/noscript>/);
  assert.equal((html.match(/get no referral code/g) ?? []).length, 1);
  assert.doesNotMatch(read('venues/index.html'), /get no referral code/);
});

test('the home page names the report button the app has', () => {
  const html = read('index.html');
  assert.match(html, /Tap "Report a problem" on the listing in the app\./);
  assert.doesNotMatch(html, /This is wrong/);
  for (const screen of ['place/PlaceScreen.tsx', 'event/EventScreen.tsx']) {
    assert.match(readFileSync(join(site, '../mobile/src/features', screen), 'utf8'), />Report a problem</, screen);
  }
});
