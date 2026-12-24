// What the public pages say (docs/quality/SCREEN-CLAIMS-2026-12-22.md, U57 to U61): only what the service does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '../src');
const read = (p: string) => readFileSync(join(src, p), 'utf8');
const promises = read('components/sections/Promises.astro');
const faq = read('components/sections/Faq.astro');
const venues = read('pages/venues/index.astro') + read('components/sections/ForBusiness.astro');

test('no listing is said to be checked today, and no person is said to check all that is new (U57, U58)', () => {
  assert.match(promises, /What's on, with the date we checked it\./);
  assert.doesNotMatch(promises + faq, /checked today\.|checks anything new|or popular before it goes live/);
  for (const page of [promises, faq]) assert.match(page, /Software checks every listing/);
});

test('every made-up picture prints "Example" where people can see it (U59)', () => {
  assert.equal(promises.match(/<span class="example" aria-hidden="true">Example<\/span>/g)?.length, 2);
  assert.match(read('components/art/PhoneHuddle.astro'), /<span class="plan-over">Friday plan · Example<\/span>/);
});

test('sources are named, with no data bought (U60)', () => {
  assert.doesNotMatch(faq, /providers we pay/);
  assert.match(faq, /OpenStreetMap, Overture Maps and Foursquare open places/);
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
  assert.doesNotMatch(faq, /can claim their listing and fix it themselves/);
});
