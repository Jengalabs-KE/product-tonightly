// The app privacy notice (/privacy/app/) must really render. This test builds the whole site with Astro into a
// temporary folder and reads the built HTML. If the build fails, the test fails (it never skips).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const appJson = JSON.parse(readFileSync(join(site, '../mobile/app.json'), 'utf8')) as { expo: { plugins: Array<string | [string, Record<string, unknown>]> } };
let out = '';
const read = (p: string) => readFileSync(join(out, p), 'utf8');

/** Visible text of a built page: no scripts, styles or tags; simple entities decoded; spaces squeezed. */
function text(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');
}
const footer = (html: string) => html.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? '';

before(() => {
  out = mkdtempSync(join(tmpdir(), 'plansy-site-'));
  // Same first step as `pnpm build` (prebuild): the share card and icons the layout points at.
  const assets = spawnSync(process.execPath, ['scripts/make-assets.mjs'], { cwd: site, encoding: 'utf8' });
  assert.equal(assets.status, 0, `make-assets failed:\n${assets.stdout}\n${assets.stderr}`);
  // The contact email is left empty on purpose: this checks the page while a placeholder remains.
  const build = spawnSync(process.execPath, [join(site, 'node_modules/astro/astro.js'), 'build', '--outDir', out], {
    cwd: site,
    encoding: 'utf8',
    env: { ...process.env, PUBLIC_CONTACT_EMAIL: '', PUBLIC_STORE: 'none' },
    timeout: 240_000,
  });
  assert.equal(build.status, 0, `astro build failed:\n${build.stdout}\n${build.stderr}`);
  assert.ok(existsSync(join(out, 'privacy/app/index.html')), 'the build did not write privacy/app/index.html');
});

after(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

test('the page renders with its title, one h1 and the main headings', () => {
  const html = read('privacy/app/index.html');
  assert.match(html, /<title>Privacy in the Plansy app<\/title>/);
  assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
  assert.match(html, /<h1[^>]*>Your details in the app, in plain words\.<\/h1>/);
  const headings = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1]!).trim());
  for (const h of [
    'The short version', 'Who we are', 'What the app asks your phone for', 'What we collect and why', 'What the app does not do today',
    'Tilly and AI', 'Who else gets your data', 'Where your data is stored', 'How long we keep data', 'Your rights',
    'How to delete your account', 'Age: 18 and over', 'Security', 'Changes',
  ]) assert.ok(headings.includes(h), `missing heading: ${h} (found: ${headings.join(' | ')})`);
});

test('the footer links to it on this page and on the home page; the sitemap lists it', () => {
  for (const page of ['privacy/app/index.html', 'index.html']) {
    assert.match(footer(read(page)), /<a href="\/privacy\/app\/"[^>]*>App privacy<\/a>/, `no footer link on ${page}`);
  }
  assert.match(footer(read('privacy/app/index.html')), /<a href="\/privacy\/"[^>]*>Privacy<\/a>/, 'the website notice link must stay');
  assert.match(read('sitemap.xml'), /<loc>https?:\/\/[^<]+\/privacy\/app\/<\/loc>/);
});

test('the website notice links to it instead of only saying it will exist', () => {
  const html = read('privacy/index.html');
  assert.match(html, /<a href="\/privacy\/app\/"[^>]*>read the app privacy notice<\/a>/);
  assert.ok(!/will have its own notice/.test(text(html)));
  assert.match(text(html), /This covers this website and its forms/);
  assert.match(text(read('privacy/app/index.html')), /privacy on the website/);
  assert.match(read('privacy/app/index.html'), /<a href="\/privacy\/"[^>]*>privacy on the website<\/a>/);
});

test('every permission the app asks for in app.json is explained, and the camera is not used', () => {
  const t = text(read('privacy/app/index.html'));
  const plugins = new Map(appJson.expo.plugins.map((p) => (Array.isArray(p) ? [p[0], p[1]] : [p, {}]) as [string, Record<string, unknown>]));
  const needs: Array<[string, RegExp]> = [
    ['expo-contacts', /Contacts/], ['expo-location', /Location, while the app is open/], ['expo-audio', /Microphone/], ['expo-image-picker', /Photos/],
  ];
  for (const [plugin, label] of needs) {
    assert.ok(plugins.has(plugin), `app.json no longer has ${plugin}: update this test and the page`);
    assert.match(t, label, `the page does not explain ${plugin}`);
  }
  assert.match(t, /Notifications/);
  assert.match(t, /push address/);
  // app.json: location only while in use, no background; no camera. The page must say the same.
  const loc = plugins.get('expo-location')!;
  assert.equal(loc.locationAlwaysPermission, false);
  assert.equal(loc.isAndroidBackgroundLocationEnabled, false);
  assert.equal(plugins.get('expo-image-picker')!.cameraPermission, false);
  assert.match(t, /does not use your camera, does not follow your location in the background/);
  assert.match(t, /never the camera/);
});

test('deletion, rights, retention, 18+ and the ODPC complaint route are there', () => {
  const t = text(read('privacy/app/index.html'));
  assert.match(t, /How to delete your account/);
  assert.match(t, /In the app: open your profile, then Settings, then "Delete my account"/);
  assert.match(t, /Without the app: email us/);
  assert.match(t, /within 14 days/);
  for (const right of ['Know what we hold', 'Get a copy of your data', 'Move your data', 'Correct it', 'Delete your account', 'Restrict', 'Take back a consent', 'Object', 'automated decision', 'Complain']) {
    assert.ok(t.includes(right), `rights table is missing: ${right}`);
  }
  assert.match(t, /Within 7 days/);
  assert.match(t, /Within 30 days/);
  assert.match(t, /Kenya's Data Protection Act 2019/);
  assert.match(t, /Our reason under the Act/);
  assert.match(t, /Kept for/);
  assert.match(t, /Plansy is for people aged 18 and over/);
  assert.match(t, /Office of the Data Protection Commissioner \(ODPC\)/);
  assert.match(read('privacy/app/index.html'), /<a href="https:\/\/www\.odpc\.go\.ke"/);
  assert.match(t, /tell the ODPC within 72 hours/);
});

test('no invented company details; placeholders are marked and the draft line shows', () => {
  const html = read('privacy/app/index.html');
  const t = text(html);
  assert.match(html, /data-draft-notice/);
  assert.match(t, /Draft, waiting for a lawyer to read it/);
  assert.ok((t.match(/\[to be confirmed/g) ?? []).length >= 10, 'placeholders are missing');
  // The AI model provider is not named in the code: it must stay a placeholder (Apple 5.1.2(i) blocker).
  assert.match(t, /AI model provider: \[to be confirmed: provider name\]/);
  // Nothing that looks like an email address, a phone number, a Ltd name or a registration number.
  assert.ok(!/[\w.+-]+@[\w-]+\.[\w.-]+/.test(t), 'an email address is written on the page');
  assert.ok(!/\+?254[\s\d-]{8,}/.test(t) && !/\b0[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/.test(t), 'a phone number is written on the page');
  assert.ok(!/\b(Ltd|Limited|PLC|Inc)\b/.test(t), 'a company name is written on the page');
  // The mailto link appears only when PUBLIC_CONTACT_EMAIL is set (it is empty in this build).
  assert.ok(!/mailto:/.test(html));
  assert.match(t, /\[to be confirmed: privacy email\]/);
});

test('it claims nothing the app does not do, and the page keeps the site rules', () => {
  const html = read('privacy/app/index.html');
  const t = text(html);
  for (const word of ['WhatsApp', 'Meta', 'Claude', 'Anthropic', 'M-Pesa receipt', 'live location sharing']) assert.ok(!t.includes(word), `the page mentions ${word}`);
  assert.match(t, /does not take payments or card details/);
  assert.match(t, /does not share your live location/);
  assert.match(t, /does not ask for your date of birth/);
  // Static site: no scripts of its own beyond the layout's, no cookies, no requests to other sites.
  assert.ok(!/<script[^>]+src=/.test(html));
  const external = [...html.matchAll(/(?:href|src)="(https?:\/\/[^"]+)"/g)].map((m) => new URL(m[1]!).hostname);
  const allowedLinks = new Set(['www.odpc.go.ke']);
  for (const host of external) {
    // The canonical and share-card addresses point at the site's own address.
    assert.ok(allowedLinks.has(host) || host === new URL(html.match(/<link rel="canonical" href="([^"]+)"/)![1]!).hostname || host === 'plansy.netlify.app', `unexpected outside address: ${host}`);
  }
});
