// End-to-end check of the forms against the dev server's JSON store.
// Run with the dev server up: npm run dev, then node tests/e2e/forms.e2e.mjs
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const base = process.env.BASE_URL || 'http://localhost:5184';
const browser = await chromium.launch();
const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push(`ok   ${name}`); } catch (e) { results.push(`FAIL ${name}: ${e.message}`); }
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().includes('429') && errors.push(m.text()));

await step('waitlist: empty send shows a message on each required field', async () => {
  await page.goto(base + '/?ref=abc234#join');
  await page.click('#join button[type=submit]');
  for (const f of ['contact', 'area', 'persona', 'consent']) {
    assert.ok(await page.isVisible(`#join [data-field="${f}"] .error`), `${f} error visible`);
  }
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'contact');
  assert.equal(await page.inputValue('#wl-referred_by'), 'abc234');
});

await step('waitlist: a good entry shows the success panel with a code', async () => {
  await wait(2600); // the spam guard wants a human-speed fill
  await page.fill('#wl-name', 'Test Person');
  await page.fill('#wl-contact', '0712 000 111');
  await page.selectOption('#wl-area', 'Kilimani');
  await page.click('#join .pill-choice:has-text("Student")');
  await page.fill('#wl-referred_by', '');
  await page.check('#wl-consent');
  await page.click('#join button[type=submit]');
  await page.waitForSelector('#join [data-success]:not([hidden])');
  const code = await page.textContent('#join .code');
  assert.match(code ?? '', /^[A-HJ-NP-Z2-9]{6}$/);
  assert.ok((await page.getAttribute('[data-share-whatsapp]', 'href'))?.includes(encodeURIComponent(code)));
  assert.equal(await page.textContent('[data-position]'), '1');
  assert.ok(await page.isHidden('#join form'));
});

await step('waitlist: the same contact again says "already on the list"', async () => {
  await page.goto(base + '/#join');
  await wait(2600);
  await page.fill('#wl-contact', '+254712000111');
  await page.selectOption('#wl-area', 'CBD');
  await page.click('#join .pill-choice:has-text("Visiting Nairobi")');
  await page.check('#wl-consent');
  await page.click('#join button[type=submit]');
  await page.waitForSelector('#join [data-success]:not([hidden])');
  assert.ok(await page.isVisible('h3:has-text("already on the list")'));
  assert.match(await page.evaluate(() => document.activeElement?.textContent ?? ''), /already on the list/);
  assert.ok(await page.isHidden('#join .code-box'));
});

await step('waitlist: a too-fast send is dropped quietly (bot guard)', async () => {
  await page.goto(base + '/?fresh=1#join');
  await page.fill('#wl-contact', 'speedy@example.com');
  await page.selectOption('#wl-area', 'CBD');
  await page.click('#join .pill-choice:has-text("Student")');
  await page.check('#wl-consent');
  await page.click('#join button[type=submit]');
  await page.waitForSelector('#join [data-success]:not([hidden])');
  const rows = JSON.parse(readFileSync('.data/waitlist.json', 'utf8'));
  assert.ok(!rows.some((r) => r.contact === 'speedy@example.com'), 'bot entry not stored');
});

await step('venue claim: stored with WhatsApp opt-in', async () => {
  await page.goto(base + '/venues/');
  await wait(2600);
  await page.fill('#vc-venue_name', 'Saffron Yard');
  await page.selectOption('#vc-area', 'Westlands');
  await page.fill('#vc-venue_link', 'https://example.com/saffron');
  await page.fill('#vc-claimant_name', 'Test Owner');
  await page.selectOption('#vc-role', 'manager');
  await page.fill('#vc-contact', 'owner@example.com');
  await page.check('#vc-whatsapp_bookings');
  await page.check('#vc-consent');
  await page.click('button[type=submit]');
  assert.ok(await page.isVisible('[data-field="whatsapp_bookings"] .error'), 'WhatsApp opt-in needs a phone');
  await page.fill('#vc-contact', '0712 000 222');
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-success]:not([hidden])');
  const rows = JSON.parse(readFileSync('.data/venue_claims.json', 'utf8'));
  assert.equal(rows.at(-1).whatsapp_bookings, true);
  assert.equal(rows.at(-1).role, 'manager');
});

await step('event: a past date is refused, then a good one is stored', async () => {
  await page.goto(base + '/organisers/');
  await wait(2600);
  await page.fill('#ev-event_name', 'Rooftop jazz');
  await page.fill('#ev-organiser', 'Made-up Promotions');
  await page.fill('#ev-starts_on', '2020-01-01');
  await page.fill('#ev-venue_name', 'Saffron Yard');
  await page.selectOption('#ev-area', 'Westlands');
  await page.selectOption('#ev-category', 'nightlife');
  await page.fill('#ev-contact', 'org@example.com');
  await page.check('#ev-has_rights');
  await page.check('#ev-consent');
  await page.click('button[type=submit]');
  assert.ok(await page.isVisible('[data-field="starts_on"] .error'));
  const d = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  await page.fill('#ev-starts_on', d);
  await page.fill('#ev-starts_at', '20:00');
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-success]:not([hidden])');
  const rows = JSON.parse(readFileSync('.data/event_submissions.json', 'utf8'));
  assert.equal(rows.at(-1).starts_on, d);
});

await step('takedown: stored, and a 6th send in 10 minutes is rate limited', async () => {
  for (let i = 0; i < 6; i++) {
    await page.goto(base + '/takedown/');
    await wait(2600);
    await page.fill('#td-subject', `Kiko's Kitchen listing ${i}`);
    await page.selectOption('#td-request_type', 'correct');
    await page.selectOption('#td-relation', 'venue');
    await page.fill('#td-contact', '0799 000 000');
    await page.check('#td-consent');
    await page.click('button[type=submit]');
    if (i < 5) await page.waitForSelector('[data-success]:not([hidden])');
    else {
      await page.waitForSelector('.form-status:not([hidden])');
      assert.match(await page.textContent('.form-status'), /Too many tries/);
    }
  }
  assert.equal(JSON.parse(readFileSync('.data/takedown_requests.json', 'utf8')).length, 5);
});

await step('no JavaScript: pages read fine, and the dev form still posts', async () => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  await p.goto(base + '/');
  assert.ok(await p.isVisible('h1:has-text("Tonight, sorted.")'));
  assert.ok(await p.isHidden('[data-success]'));
  await p.click('summary:has-text("How are listings checked?")');
  assert.ok(await p.isVisible('text=Every listing shows where its details came from'));
  await p.fill('#wl-contact', 'nojs@example.com');
  await p.selectOption('#wl-area', 'Karen');
  await p.check('#join input[name=persona][value=family]');
  await p.check('#wl-consent');
  await p.click('#join button[type=submit]');
  await p.waitForURL(/\/thanks\//);
  assert.ok(!p.url().includes('not-sent'));
  await ctx.close();
});

await step('no errors in the browser console', async () => {
  assert.deepEqual(errors, []);
});

await browser.close();
console.log(results.join('\n'));
if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
