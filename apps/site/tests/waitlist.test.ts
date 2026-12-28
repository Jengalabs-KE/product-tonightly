// The waiting list: one contact and one yes, kept by one function that today keeps nothing for real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAVES_FOR_REAL, joinWaitlist, testSave, type WaitlistEntry } from '../src/lib/waitlist.ts';

const NOW = 1_000_000;

test('nothing is saved anywhere real yet', () => {
  assert.equal(SAVES_FOR_REAL, false);
});

test('a good entry keeps the contact, its kind and the wording version, and nothing else', async () => {
  const kept: WaitlistEntry[] = [];
  const save = testSave(kept);
  // Made-up contacts. Extra fields, as a changed page or a script might send them, are dropped.
  assert.deepEqual(await joinWaitlist({ contact: ' 0712 000 111 ', consent: 'on', name: 'Test Person', area: 'Westlands' }, save, NOW), { ok: true });
  assert.deepEqual(await joinWaitlist({ contact: 'Someone@Example.com', consent: true }, save, NOW), { ok: true });
  assert.deepEqual(kept, [
    { contact: '+254712000111', contact_type: 'phone', consent_version: '2026-12-28' },
    { contact: 'someone@example.com', contact_type: 'email', consent_version: '2026-12-28' },
  ]);
});

test('without a contact or a yes, nothing is saved and each field says why', async () => {
  const kept: WaitlistEntry[] = [];
  const bad = await joinWaitlist({ contact: '12345' }, testSave(kept), NOW);
  assert.ok(!bad.ok && bad.errors);
  assert.deepEqual(Object.keys(bad.errors).sort(), ['consent', 'contact']);
  const noYes = await joinWaitlist({ contact: 'a@example.com' }, testSave(kept), NOW);
  assert.ok(!noYes.ok && noYes.errors?.consent && !noYes.errors.contact);
  assert.equal(kept.length, 0);
});

test('the hidden field marks a bot: it is answered like a person and nothing is saved', async () => {
  const kept: WaitlistEntry[] = [];
  assert.deepEqual(await joinWaitlist({ contact: 'a@example.com', consent: 'on', leave_blank: 'x' }, testSave(kept), NOW), { ok: true });
  assert.equal(kept.length, 0);
});

test('a too-fast send is never shown as done, and an empty one still says what is missing', async () => {
  const kept: WaitlistEntry[] = [];
  const save = testSave(kept);
  const started_at = String(NOW - 100);
  assert.deepEqual(await joinWaitlist({ contact: 'a@example.com', consent: 'on', started_at }, save, NOW), { ok: false });
  const empty = await joinWaitlist({ contact: '', started_at }, save, NOW);
  assert.ok(!empty.ok && empty.errors?.contact && empty.errors.consent);
  assert.equal(kept.length, 0);
});

test('a save that fails is never shown as done', async () => {
  const good = { contact: 'a@example.com', consent: 'on' };
  assert.deepEqual(await joinWaitlist(good, async () => false, NOW), { ok: false });
  assert.deepEqual(await joinWaitlist(good, async () => { throw new Error('down'); }, NOW), { ok: false });
});
