// What the public pages say (docs/quality/SCREEN-CLAIMS-2026-12-22.md, U57 to U61, and the marketing message
// guide): only what the service does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '../src');
const read = (p: string) => readFileSync(join(src, p), 'utf8');
const home = ['pages/index.astro', 'components/sections/Hero.astro', 'components/sections/Messages.astro', 'components/sections/Faq.astro', 'components/sections/Waitlist.astro'].map(read).join('\n');
/** What a person reads or hears on the home page: the page's source without comments. */
const words = home.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, '');
/** The words outside the page's own files that travel with it: title, description, share card, app manifest. */
const around = read('layouts/Base.astro') + read('../scripts/make-assets.mjs') + read('../public/manifest.webmanifest');
const venues = read('pages/venues/index.astro');

test('the home page leaves out what the app does not do yet (message guide, section 8)', () => {
  const never: [string, RegExp][] = [
    ['Tilly', /\bTilly\b/i],
    ['booking by us', /\b(we|plansy|tilly) (will )?books?\b|\bbooks? it for you\b|\bbooked for you\b|\breserved\b|instant booking/i],
    ['events and listings', /\bevents?\b|\btickets?\b|\bgigs?\b|every place|open now|\bverified\b|checked (today|yesterday|\d)/i],
    ['trends', /\btrending\b|what's hot|\bbuzz\b/i],
    ['prices', /KSh|\bfree for\b|stays free|costs? nothing/i],
    ['launch dates', /20[2-9]\d|\bcoming soon\b|launch(es|ing)? (in|on)|download (now|plansy|the app)/i],
    ['payments', /M-Pesa|pay with Plansy|checkout/i],
    ['food needs', /allerg|halal|dietary/i],
    ['reviews and voice', /\breviews?\b|voice note|ratings?\b/i],
    ['secret votes', /anonymous|secret ballot|votes stay private/i],
    ['old names', /Tonightly|Respia/],
  ];
  for (const [what, re] of never) assert.equal(words.match(re)?.[0], undefined, `the home page speaks of ${what}`);
  assert.equal(around.replace(/^\s*\/\/.*$/gm, '').match(/\bTilly\b|books it|coming to/i)?.[0], undefined, 'the title, share card or manifest does');
});

test('it says Plansy is not open, and who books and who pays', () => {
  assert.match(home, /Plansy isn't open yet\./);
  assert.match(home, /You book: /);
  assert.match(home, /You send, you call and you pay each other\. Plansy holds no money\./);
  assert.match(home, /Once you've voted you see totals, not names\./);
});

test('the made-up example prints "Example" where people can see it, and its places say demo', () => {
  const hero = read('components/sections/Hero.astro');
  assert.match(hero, /<p class="tag">Example<\/p>/);
  const names = [...hero.matchAll(/name: '([^']+)'/g)].map((m) => m[1]!);
  assert.ok(names.length > 0 && names.every((n) => n.endsWith('(demo)')), names.join(', '));
});

test('venues are told only what they can change today (U61)', () => {
  assert.doesNotMatch(venues, /menu, photos(, prices)? and allergy info\. Changes go live/);
  assert.match(venues, /Menu, photos and the bookings list come later\./);
  assert.doesNotMatch(venues, /bookings that came from Plansy|prices and details/);
  assert.match(venues, /So do booking requests on WhatsApp\./);
  assert.doesNotMatch(venues, /get (group |their )?booking requests|Booking requests from groups/i);
});

test('the venue form promises only what follows from it', () => {
  assert.match(venues, /A person on our team checks your claim\./);
  assert.match(venues, /claim it in Plansy, once our venue terms are final/);
  assert.doesNotMatch(venues, /We'll contact you|yours to edit|WhatsApp code|Your page gets the Claimed badge/);
  assert.doesNotMatch(home, /can claim their listing and fix it themselves/);
});
