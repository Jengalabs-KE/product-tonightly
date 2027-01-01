// The app privacy notice (/privacy/app/) must really render. This test builds the whole site with Astro into a
// temporary folder and reads the built HTML. If the build fails, the test fails (it never skips).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { partiesOn } from '../src/lib/parties.ts';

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
  // The contact email is left empty on purpose: the site must then fall back to the company inbox.
  const build = spawnSync(process.execPath, [join(site, 'node_modules/astro/astro.js'), 'build', '--outDir', out], {
    cwd: site,
    encoding: 'utf8',
    env: { ...process.env, PUBLIC_CONTACT_EMAIL: '', PUBLIC_STORE: 'none', PARTIES: '' },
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
    'How to delete your account', 'Age: 13 and over', 'Security', 'Changes',
  ]) assert.ok(headings.includes(h), `missing heading: ${h} (found: ${headings.join(' | ')})`);
});

test('with parties off (the default) no page says you can host or join one', () => {
  assert.equal(partiesOn({}), false);
  assert.equal(partiesOn({ PARTIES: 'true' }), false);
  assert.equal(partiesOn({ PARTIES: 'on' }), true);
  const app = text(read('privacy/app/index.html'));
  assert.match(app, /Event posters, links or messages you send us To list events\. /);
  assert.match(app, /Guests you add to a plan\. The names you type, used only for that plan\./);
  assert.match(text(read('organisers/index.html')), /Public events only\. We never list private ones\./);
  // What may stay: public events of that kind, "party" in the legal sense, and how long answers already given are kept.
  const fine = [/third[- ]part(y|ies)/gi, /not party to payments/g, /Party guest answers 90 days after the party/g, /Clubs, parties, live music/g, /Afrobeats party this Saturday/g, /DJs?,? part(y|ies)/g];
  const pages = readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((p) => p.endsWith('.html'));
  assert.ok(pages.length > 8);
  // The community rules are the legal document's own words (tests/legal-docs.test.ts holds them to it). They give rules
  // of conduct, not an offer to host or join, and are let through on that page only.
  const rules = [/Parties and plans/g, /Private party addresses are for invited guests only/g, /profile, plan, party or event/g];
  for (const p of pages) {
    const ok = /^community-rules[\\/]/.test(p) ? [...fine, ...rules] : fine;
    const left = ok.reduce((t, re) => t.replace(re, ''), text(read(p)));
    assert.ok(!/\bpart(y|ies)\b/i.test(left), `${p}: ${left.match(/.{0,60}\bpart(y|ies)\b.{0,60}/i)?.[0]}`);
  }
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
  assert.match(t, /In the app: open your profile \(Me\), then Settings, then "Delete my account"/);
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
  assert.match(t, /Plansy is for people aged 13 and over\. If you're under 18, use it with a parent's or guardian's permission\./);
  assert.match(t, /Office of the Data Protection Commissioner \(ODPC\)/);
  assert.match(read('privacy/app/index.html'), /<a href="https:\/\/www\.odpc\.go\.ke"/);
  assert.match(t, /tell the ODPC within 72 hours/);
});

test('the founder\'s company details are filled in; what is still open is marked and the draft line shows', () => {
  const html = read('privacy/app/index.html');
  const t = text(html);
  assert.match(html, /data-draft-notice/);
  assert.match(t, /Draft, waiting for a lawyer to read it/);
  assert.ok((t.match(/\[to be confirmed/g) ?? []).length >= 5, 'placeholders are missing');
  // Founder's facts, 8 Dec 2026 (docs/legal/README.md "Filled on 8 Dec 2026").
  assert.match(t, /Nucleus Cloud Limited, a private limited company registered in Kenya \(company number PVT-AJUX26XK\), trading as Jenga Labs/);
  assert.match(t, /Registered office: \[to be confirmed: address\]/);
  // PUBLIC_CONTACT_EMAIL is empty in this build, so the company inbox is used.
  assert.match(html, /<a href="mailto:support@nucleus\.business"[^>]*>support@nucleus\.business<\/a>/);
  // AI providers are named (Apple 5.1.2(i)), a question goes to one only after a yes, and the page does not promise "no training".
  assert.match(t, /Groq, Inc\., Cerebras Systems Inc\. and Google LLC \(the Gemini API\)/);
  assert.match(t, /your question can go to an outside AI model, but only after you say yes to Tilly\./);
  assert.match(t, /never get your phone number, your contacts or your precise location/);
  assert.ok(!/forbid training/.test(t), 'the page promises the AI providers will not train on the data');
  // No phone numbers.
  assert.ok(!/\+?254[\s\d-]{8,}/.test(t) && !/\b0[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/.test(t), 'a phone number is written on the page');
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

test('keep times and who sees what say what the database and the plan link do', () => {
  const app = text(read('privacy/app/index.html'));
  assert.match(text(read('privacy/index.html')), /contact details go 12 months after we close them\. We keep the request and what we did for 7 years/);
  assert.match(app, /how many people are in, and the organiser's first name/);
  assert.match(app, /yes to "Did you go\?", or a booking check-in\): the place or event and the date 24 months/);
  assert.ok(!/history of where you have been/.test(app) && !/Words and times only/.test(app), 'the page denies the visits it keeps');
});

test('delete-account words: what is called off, what stays, and the album goes with its owner', () => {
  const app = text(read('privacy/app/index.html'));
  const page = text(read('delete-account/index.html')).replace(/ ([.,:])/g, '$1');
  assert.match(app, /If nobody else in it can run it, it is called off when your account is deleted\./);
  assert.match(app, /We also keep some records, such as proof of your consents/);
  assert.match(app, /records of what you approved and of what Plansy did for you \(7 years\)/);
  // pxL2: what is left of an approval, once in the table of keep times, once where deletion is told, and on the delete-account page.
  const approvals = 'After your account is deleted, a record of what you approved keeps only that you approved it, for what and when: our nightly clean-up removes the name and notes you typed, once the approval is used or has run out.';
  assert.equal(app.split(approvals).length, 3);
  assert.equal(page.split(approvals).length, 2);
  // pxL2-fix1: beside it, that the random ID stays.
  assert.equal(app.split(`${approvals} Your account's random ID stays in the record.`).length, 3);
  assert.ok(!/even after the booking itself no longer has them/.test(app + page), 'a page still says the name and notes stay');
  assert.match(app, /Records of what you approved, as we showed it to you, such as a table booking with its name and notes 7 years/);
  assert.match(read('privacy/app/index.html'), /<a href="\/delete-account\/#what-we-keep"/);
  assert.match(app, /Things you typed for others, such as a plan's title, a crew's name, a note on a suggestion or a friend's name, can stay in their plans and crews\./);
  // One keep time for a venue claim, on the page for accounts and the notice for the website's form.
  assert.match(page, /A claim you made on a venue in your account, with your role, any link you gave and your account's random ID: 7 years after it ends\./);
  assert.match(text(read('privacy/index.html')), /Venue claims: until the claim ends, and 7 years after that\./);
  assert.match(app, /If we ever restore one, we delete your account again before it is used\./);
  assert.match(app, /Shared album photos Until they are removed, the plan is deleted, or the account of the person who added them is deleted/);
  assert.match(page, /If nobody else in it can run it, it is called off when your account is deleted\./);
  assert.ok(!/We keep only these|We never restore them into use/.test(page), 'the page promises more than deletion does');
  // With parties on, both pages say the party you host stays, called off (with them off, no page says "party": above).
  for (const file of ['privacy/app.astro', 'delete-account/index.astro']) {
    assert.match(readFileSync(join(site, 'src/pages', file), 'utf8'), /A party you host that others have joined or answered stays for them\./, file);
  }
});

test('the notices say what is so today about contacts, voice, Tilly, votes and who can reach the data', () => {
  const app = text(read('privacy/app/index.html'));
  assert.match(app, /today the app does not read your contacts/);
  assert.ok(!/The app reads the numbers on your phone/.test(app), 'the page says contacts are read');
  assert.match(app, /Voice notes, for Tilly and for reviews, are not switched on yet/);
  assert.ok(!/answers we prepared in advance/.test(app), 'the page says the answers are prepared');
  assert.match(app, /Tilly works by fixed rules on our own servers/);
  assert.match(app, /Of the votes, only the totals\./);
  assert.match(app, /Today our servers do not take them in or keep them\./);
  assert.match(app, /App use events Not kept today\. Once our servers take them in: 30 days/);
  assert.ok(!/only you can read/.test(app), 'the page says nobody at the company can reach the data');
  assert.match(app, /The people who run our servers can reach the database\./);
});

test('the app notice covers Plansy in a browser', () => {
  const html = read('privacy/app/index.html');
  const app = text(html);
  assert.match(html, /<h2 id="browser"[^>]*>Plansy in a browser<\/h2>/);
  assert.match(app, /for Plansy in a browser, and for plan links/);
  assert.match(app, /a cookie says so for up to 60 days/);
  assert.match(app, /When a map loads, it gets your internet address and the part of the map you look at\./);
  assert.match(app, /It never asks your browser for your position/);
  // What a sign-out leaves (apps/web/src/consumer/me/tillyAnswer.ts, `noteFor`).
  assert.match(app, /Signing out clears your account's details from the browser\. If we are not sure yet that your yes or no to Tilly was saved, a note of it stays in this browser after you sign out, without your name or your account number, until we can check it\./);
  assert.match(app, /The website asks you before your first question to Tilly/);
  // The one place where nobody is asked first; the web app's own page says it in the same words.
  assert.match(app, /On a plan link it is different: a guest who is not signed in can ask Tilly there without being asked first\. So can you while you are signed in, if this browser is a guest on that plan, also after a no to Tilly\. Our own fixed rules answer there, and no AI provider gets the question\./);
});

test('the keep times the nightly clean-up holds are all in the table', () => {
  const app = text(read('privacy/app/index.html'));
  for (const row of [
    /what it did 12 months\./, /We clear a review you delete after 14 days\./, /Posters you send us 30 days after we decide/,
    /Testers' feedback 3 years/, /Testers' invite codes 30 days/, /Sign-in codes 1 day/, /Sign-ins that have ended 30 days/,
    /to limit too many tries 2 days/, /to spot fake reviews 90 days/,
  ]) assert.match(app, row);
});

test('the words on AI providers hold with live answers on and off, and everyone who has not said yes is left out', () => {
  const app = text(read('privacy/app/index.html'));
  // Whether live answers are on is a setting, so the page may not say that they are off.
  assert.ok(!/Today no AI provider|None of them receives anything|When we switch live answers on/.test(app), 'the page rests on a setting');
  assert.match(app, /If you said no, have not answered or are signed out, your question does not go to one\./);
  assert.match(app, /help with writing a review: the words you give for it can go to the same providers, only after you say yes to Tilly\./);
  assert.match(app, /a venue's answer to your table request, the same providers can get that answer and the date, the time and how many people\./);
  assert.match(app, /The website asks you before your first question to Tilly, and the question waits for your answer\. Until you say yes, no AI provider gets your question\./);
  assert.match(app, /If you are not signed in, Tilly answers there by fixed rules only, and no AI provider gets your question\./);
  assert.match(app, /only if we switch on live search, and only after you say yes to Tilly\./);
  assert.match(app, /Only if we switch on live answers, and only after you say yes to Tilly\./);
  assert.match(app, /if we switch on live web search, and only after you say yes to Tilly/);
});

test('what a browser keeps, and that picks made for you need a yes, are said in full', () => {
  const app = text(read('privacy/app/index.html'));
  assert.match(app, /the plan's title, its day and when you opened it\./);
  assert.match(app, /places and events you save .*? the plan links you opened, and small settings and marks that make the site work, and, until you close the tab, what you typed before you sign in and your questions to Tilly\./);
  assert.match(app, /Only with your yes\. We also use the tastes you pick and the places you have been\./);
});

test('the website notice says that our email company may get a form, and that a person deletes entries once a month', () => {
  const page = text(read('privacy/index.html'));
  assert.match(page, /A notice of each form may also go to our own mail box, with what you sent in it\. So the company that carries our email may receive it too\./);
  assert.match(page, /It may also get what you send by a form, because a notice of each form may go to our own mail box\./);
  assert.ok(!/the company that runs our email if you write to us/.test(page), 'the page says our email company gets emails only');
  assert.match(page, /we'll delete your details\. A person does that by hand, once a month\./);
  assert.match(page, /No entry goes by itself\. A person deletes the entries at Netlify by hand, once a month\./);
  assert.match(page, /that copy can stay longer, until a person deletes it\./);
});

test('the times on the removal page are those of the website notice', () => {
  const privacy = text(read('privacy/index.html'));
  const html = read('takedown/index.html');
  const page = text(html);
  const when = privacy.match(/we'll delete your details\. A person does that by hand, ([^.]+)\./)?.[1];
  assert.equal(when, 'once a month');
  const longest = privacy.match(/for up to about (a month) after the times above, or after you ask\./)?.[1];
  assert.ok(longest);
  // After sending, and beside the form: details typed into a form go by hand, at the time the notice gives.
  const sent = text(html.match(/<div class="success"[\s\S]*$/)![0]);
  assert.ok(sent.includes(`We delete waitlist details, and other details you sent with our forms, by hand, ${when}.`));
  assert.ok(page.includes(`A person deletes waitlist details by hand, ${when}. So yours can stay for up to about ${longest} after you ask.`));
  assert.ok(page.includes(`delete details you sent with another of our forms, a person does that by hand, ${when}.`));
  // No sentence gives such details a time in hours; a listing keeps its 24.
  for (const s of page.split(/(?<=[.?!])\s/)) if (/waitlist|details you sent/.test(s)) assert.doesNotMatch(s, /hour/, s);
  assert.doesNotMatch(page, /act on this within/);
  assert.match(sent, /We act on a listing, event, photo or text, or a page we read, within 24 hours\./);
  assert.match(page, /Within 24 hours we remove or correct a listing, event, photo or text, or tell you why we can't\./);
  assert.match(page, /stop reading your page or account, we stop within 24 hours, and for good\./);
  assert.match(page, /Something else\? If it is about a listing, we act within 24 hours\./);
  // The page on deleting an account names 14 days for the app, and the same time as the notice for the forms.
  assert.ok(text(read('delete-account/index.html')).includes(`We do it within 14 days. What you sent with a form on our website can take longer: a person deletes that by hand, ${when}. ${MAIL_BOX}`));
});

const MAIL_BOX = 'If a notice of your form went to our mail box, that copy can stay longer';
// A notice of a form can be in our mail box, so the month is not the whole of it. Every place that names the month says so.
const MONTH_PAGES: Array<[string, number]> = [['takedown/index.html', 3], ['delete-account/index.html', 1]];

test('wherever the month is named for details from a form, the page also says that a mailed copy can stay longer', () => {
  const pages = readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((p) => p.endsWith('.html'));
  const naming = pages.filter((p) => /once a month/.test(text(read(p)))).map((p) => p.replace(/\\/g, '/')).sort();
  assert.deepEqual(naming, [...MONTH_PAGES.map(([p]) => p), 'privacy/index.html'].sort());
  for (const p of naming) assert.ok(text(read(p)).includes(MAIL_BOX), p);
  // On the pages with a short text, each sentence with the month is followed by it.
  for (const [p, n] of MONTH_PAGES) {
    const t = text(read(p));
    assert.equal(t.split('once a month').length - 1, n, `${p}: places that name the month`);
    assert.equal(t.split(`${MAIL_BOX}.`).length - 1, n, `${p}: places that name the mail box`);
  }
});

const REQUEST_KEPT = 'We keep a removal request itself, and what we did, for 7 years.';
/** Both pages say how long a removal request is kept, once each, with the time that the website notice gives. */
function requestKept(page: (p: string) => string) {
  const notice = text(page('privacy/index.html'));
  const years = notice.match(/We keep the request and what we did for (\d+ years), to show we acted\./)?.[1];
  assert.ok(years && REQUEST_KEPT.endsWith(`for ${years}.`), 'the website notice gives another time');
  const sent = text(page('takedown/index.html').match(/<div class="success"[\s\S]*$/)![0]);
  return { sent: sent.split(REQUEST_KEPT).length - 1, deleteAccount: text(page('delete-account/index.html')).split(REQUEST_KEPT).length - 1 };
}

test('after sending a removal request, the page says how long the request is kept', () => {
  assert.equal(requestKept(read).sent, 1);
});

test('delete-account says how long a removal request is kept', () => {
  assert.equal(requestKept(read).deleteAccount, 1);
});

test('in the build with our own database, neither the month nor the mail box is named, and a removal request is kept as long', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plansy-site-db-'));
  try {
    const build = spawnSync(process.execPath, [join(site, 'node_modules/astro/astro.js'), 'build', '--outDir', dir], {
      cwd: site,
      encoding: 'utf8',
      env: { ...process.env, PUBLIC_CONTACT_EMAIL: '', PUBLIC_STORE: 'supabase', PUBLIC_SUPABASE_URL: 'https://db.example.test', PUBLIC_SUPABASE_ANON_KEY: 'made-up', PARTIES: '' },
      timeout: 240_000,
    });
    assert.equal(build.status, 0, `astro build failed:\n${build.stdout}\n${build.stderr}`);
    for (const p of readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html'))) {
      assert.doesNotMatch(text(readFileSync(join(dir, p), 'utf8')), /once a month|went to our mail box/, p);
    }
    const gone = text(readFileSync(join(dir, 'delete-account/index.html'), 'utf8')).replace(/ ([.,:])/g, '$1');
    assert.match(gone, /What you sent with a form on our website can take longer\./);
    assert.deepEqual(requestKept((p) => readFileSync(join(dir, p), 'utf8')), { sent: 1, deleteAccount: 1 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('no page says for a short time, or promises an automatic answer, and the community rules carry no note of ours', () => {
  assert.doesNotMatch(text(read('privacy/app/index.html')), /for a short time/);
  assert.doesNotMatch(text(read('takedown-policy/index.html')), /reference number|\(automatic\)/);
  const rules = text(read('community-rules/index.html'));
  assert.doesNotMatch(rules, /not live yet|you tell us who is in it|hide the photo at once/);
  assert.match(rules, /use Report\s?\. A person checks your report\./);
});

test('the app notice names our email company, and rules only with live answers off', () => {
  const app = text(read('privacy/app/index.html'));
  assert.match(app, /With live answers off, Tilly works by fixed rules on our own servers, and picks from the places and events we list\. For that, no AI provider gets your question\./);
  assert.match(app, /The company that carries our email What you write if you email us To read it and answer you\./);
});

test('the website notice says what comes with a form, and that booking requests have not started', () => {
  const page = text(read('privacy/index.html'));
  assert.match(page, /with the time you opened the form/);
  assert.match(page, /your tick that you organise it or may list it/);
  assert.match(page, /when booking requests start, to send them to you on WhatsApp, .*? We do not send them yet\./);
});

// The store pages (8 Dec 2026): Apple needs a support URL; Google needs a deletion page and child safety standards.
const STORE_PAGES: Array<[string, RegExp, RegExp[]]> = [
  ['delete-account', /<title>Delete your Plansy account<\/title>/, [/Plansy, by Nucleus Cloud Limited/, /tap Me\. Tap Settings\. Under Privacy, tap Delete my account/, /Without the app/, /support@nucleus\.business/, /within 14 days/, /7 days to change your mind/, /What we keep, and for how long/, /Proof of your consents \(what you agreed to, and when\): 7 years/, /Delete some data, keep your account/, /Former user/]],
  ['child-safety', /<title>Child safety standards: Plansy<\/title>/, [/13 and over/, /Zero tolerance/, /How to report/, /Directorate of Criminal Investigations/, /Child Helpline on 116/, /NCMEC/, /Children Act 2022/, /Computer Misuse and Cybercrimes Act 2018/, /Child safety contact Nucleus Cloud Limited/, /support@nucleus\.business/]],
  ['terms', /<title>Plansy terms of use<\/title>/, [/Nucleus Cloud Limited/, /13 or over\. If you are under 18, you need a parent's or guardian's permission\./, /Version: \[TOU-1\]/, /14\. Contact/]],
  ['support', /<title>Plansy support<\/title>/, [/support@nucleus\.business/, /Who makes Plansy/, /Nucleus Cloud Limited/]],
];

test('the store pages render, are in the footer and the sitemap, and link to each other', () => {
  const home = footer(read('index.html'));
  for (const [slug, title, needs] of STORE_PAGES) {
    const html = read(`${slug}/index.html`);
    assert.match(html, title, `${slug}: title`);
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${slug}: one h1`);
    const t = text(html).replace(/ ([.,])/g, '$1');
    for (const n of needs) assert.match(t, n, `${slug}: missing ${n}`);
    assert.match(home, new RegExp(`<a href="/${slug}/"`), `${slug}: no footer link`);
    assert.match(read('sitemap.xml'), new RegExp(`<loc>https?://[^<]+/${slug}/</loc>`), `${slug}: not in the sitemap`);
    for (const word of ['Claude', 'Anthropic']) assert.ok(!t.includes(word), `${slug} mentions ${word}`);
  }
  const support = read('support/index.html');
  for (const href of ['/privacy/app/', '/terms/', '/delete-account/', '/child-safety/', '/takedown/']) {
    assert.match(support, new RegExp(`<a href="${href}"`), `support page does not link ${href}`);
  }
});

// The phone's "terms of use" link can land here, and the page carries the version mark people accept, so it must
// say what docs/legal/02 says: every line, in order, bold included.
const termsDoc = readFileSync(join(site, '../../docs/legal/02-terms-of-use.md'), 'utf8');
// From the terms' own heading to the rule that starts the notes for the advocate.
const terms = termsDoc.slice(termsDoc.indexOf('## Plansy terms of use')).split(/^---$/m)[0]!;
const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim();

test('the terms page says the words of docs/legal/02, line by line', () => {
  const docLines = terms.split('\n').map((l) => squeeze(l.replace(/^(#+|-) /, '').replace(/`/g, ''))).filter(Boolean);
  assert.ok(docLines.length > 50);
  const html = read('terms/index.html');
  // The source wraps long lines, so compare block by block.
  const blocks = html.slice(html.indexOf('<h1'), html.indexOf('</main>'))
    .replace(/<div[^>]*data-draft-notice[\s\S]*?<\/div>/, '')
    .split(/<\/(?:h1|h2|p|li)>/)
    .map((b) => squeeze(b.replace(/<\/?(b|strong)(\s[^>]*)?>/g, '**').replace(/<[^>]+>/g, '')
      .replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')))
    .filter(Boolean);
  assert.deepEqual(blocks, docLines);
});

test('the terms page says Draft while the document has open marks, and does not list our open questions', () => {
  const html = read('terms/index.html');
  // The version mark sits in brackets too, but it is not a gap.
  const gaps = /^> \*\*Draft/m.test(termsDoc) || /\[[^\]]+\]/.test(terms.replace(/\*\*Version:\*\* \[[^\]]+\]/, ''));
  const notice = html.match(/<div[^>]*data-draft-notice[\s\S]*?<\/div>/)?.[0] ?? '';
  assert.equal(/\bDraft\b/.test(notice), gaps);
  assert.ok(!/They are:/.test(text(html)), 'the page lists what we have not decided');
});

test('every page the terms link to is on the site, and the contact email is the document\'s own', () => {
  const html = read('terms/index.html');
  const main = html.slice(html.indexOf('<h1'), html.indexOf('</main>'));
  const hrefs = [...main.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
  for (const want of ['/privacy/app/', '/child-safety/', '/delete-account/', '/takedown/']) assert.ok(hrefs.includes(want), `no link to ${want}`);
  for (const h of hrefs.filter((h) => !h.startsWith('mailto:'))) assert.ok(existsSync(join(out, h, 'index.html')), `${h} is not on the site`);
  // A build setting must not be able to change the words people accept.
  assert.ok(!/CONTACT_EMAIL/.test(readFileSync(join(site, 'src/pages/terms/index.astro'), 'utf8')));
});

test('the venue and organiser pages say when Plansy opens, at the top and in the sent message', () => {
  for (const page of ['venues', 'organisers']) {
    const html = read(`${page}/index.html`);
    const t = text(html);
    assert.equal(t.split('We open in Nairobi first, in 2027').length - 1, 2, `${page}: the opening date is not said twice`);
    assert.ok(html.indexOf('data-opens') < html.indexOf('<form'), `${page}: the date must come before the form`);
    const sent = html.slice(html.indexOf('data-success'));
    assert.match(text(sent), /Plansy is not open yet/, `${page}: the sent message does not say it`);
  }
  assert.match(text(read('organisers/index.html')), /dated before we open, it will not be shown/);
  assert.match(text(read('index.html')), /We open in Nairobi first, in 2027/);
});

// Under 720 px each row shows as a block, and a cell is named by its data-label instead of the header row.
test('on both notices every table cell has its column\'s name as its label, and the table keeps its roles', () => {
  for (const [page, tables] of [['privacy/index.html', 1], ['privacy/app/index.html', 5]] as const) {
    const found = [...read(page).matchAll(/<table([^>]*)>([\s\S]*?)<\/table>/g)];
    assert.equal(found.length, tables, `${page}: number of tables`);
    for (const [, attrs, inner] of found) {
      assert.match(attrs!, /role="table"/);
      const cols = [...inner!.matchAll(/<th\s([^>]*)>([\s\S]*?)<\/th>/g)].map((m) => {
        assert.match(m[1]!, /role="columnheader"/);
        return text(m[2]!).trim();
      });
      assert.ok(cols.length > 1);
      const rows = [...inner!.matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/g)];
      for (const [, rowAttrs] of rows) assert.match(rowAttrs!, /role="row"/);
      for (const [, , row] of rows.slice(1)) {
        const cells = [...row!.matchAll(/<td([^>]*)>/g)].map((m) => m[1]!);
        assert.equal(cells.length, cols.length, `${page}: ${text(row!)}`);
        cells.forEach((c, i) => {
          assert.match(c, /role="cell"/);
          assert.equal(text(c.match(/data-label="([^"]*)"/)?.[1] ?? ''), cols[i], `${page}: ${text(row!)}`);
        });
      }
    }
  }
});
