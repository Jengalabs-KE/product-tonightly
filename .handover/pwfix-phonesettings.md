# pwfix-phonesettings

Status: finished
Model and effort (as briefed): sonnet, medium
Branch: claude/pwfix-phonesettings-fn0f4z (the branch this session was given)

Base: origin/main, with claude/pwfix-chk-k-dj5050 and claude/pwfix-needs-fix3-7vi1mg merged first. No clashes.

## What changed (phone app, `apps/mobile/src/features`)

- A, Me counts: saves, Takes and Groups are read again each time Me is shown, and on the way back
  from Your Takes, Saved places and Lists. A read that fails shows "–", not the older number.
- B, Notifications: the page says Off, hides the type switches and shows "Turn on" unless the account
  has said yes to plan updates and this phone allows notifications. "Turn on" shows the existing
  C-NOT question, then asks the phone. Settings, Permissions can ask it too.
- C, contacts and voice notes: no screen asks a yes for them. Permissions, Privacy and consents, the
  plan's "Add from contacts" sheet and the Take page say "opens soon". A yes already on record can
  still be withdrawn. The list is `OPENS_SOON` in `settings/consents.ts`.

No consent wording was written or changed. New status lines (not consent words):
- "Off. You haven't said yes to plan updates, so this phone gets no plan updates, reminders or ideas."
- "Off. Your phone isn't letting Plansy send notifications."
- "Finding friends from contacts opens soon." and "Voice notes open soon."

## Tests run (the full suite was not run)

New tests failed first on the old code (`settings/__tests__/phoneSettings.test.tsx` and the contacts
test in `plan/__tests__/flow.test.tsx`):

    Tests  12 failed | 1 passed | 16 skipped (29)

The one that passed is the control: yes on record and phone allowing shows On.

After the fixes, `vitest run src/features/settings src/features/me src/features/plan src/features/takes`:

    Test Files  29 passed (29)
    Tests  442 passed | 2 skipped (444)

Type check (`tsc --noEmit` and `tsc -p tsconfig.node.json` in apps/mobile): no errors.
Lint (`eslint` on the same four folders): no errors.

Older tests that expected the removed questions were updated. Three settings pages' snapshots were
updated for the new words and buttons.

## Done when

- A, true counts each time Me is shown, Takes and Groups too: done.
- B, Off when the person gets none, with a button that asks: done.
- C, no yes asked for contacts or voice notes; "opens soon" first; no new consent wording: done.
- A test that failed first for each: done.
- Tests of changed files and neighbours, type checks: done.

## Known limits

- Not walked in a browser or on a real phone.
- The web build of the phone app cannot get pushes, so Notifications always reads Off there.
- After changing the phone's own settings, Notifications reads them again when the screen is shown
  again, not the moment the app returns to the front.
- Settings, Permissions shows the account's answer: it says "Turn off" for plan notifications even if
  the phone is not allowing them.
- A person who already said yes to the microphone can still record, and is told "open soon" only
  after. No question is asked of them.
- Seen in the server code, not fixed: a C-NOT v1 yes covers plan updates but not ideas
  (`services/notify/src/config.ts`), so the "Ideas and alerts" switches can show On while none are
  sent. Needs a decision on wording.
- `matchContacts` in `plan/data/people.ts` is now unused, kept for when matching exists.
- The website was not changed.

## What is left

- The other majors of the walk (D, E, F) and its minors were not part of this task.
