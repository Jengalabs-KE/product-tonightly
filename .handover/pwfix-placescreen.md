# pwfix-placescreen (phone app, place page: pwalk9 M6 and M7)

Status: finished
Model and effort: Sonnet 5.6, medium (as set by the brief).
Branch: `claude/pwfix-placescreen-hl8h6r`, started from `origin/oracle/stack-1224d`.

## What changed

- **M6.** A venue's Events tab now names the venue and the organiser.
  - `PlaceScreen.tsx` passes the place's name to each event card.
  - The events list (`GET /events`) did not send the organiser. It now sends `organiserName`: the same
    name the event page and search already show. Optional in the contract, so an older server still works.
    Files: `packages/contracts/src/places.ts`, `apps/api/src/modules/places/routes.ts`,
    `apps/mobile/src/features/explore/hub/cards.ts`.
  - An event with no organiser recorded still says "Organiser not named". That is true.
- **M7.** Words only; no alert was built.
  - Closed for now: "This place is closed for now." (the "Save it to hear when it opens again" line is gone).
  - Opening soon with no date: "Not open yet." (no alert is sent without a date, so no promise).
  - Opening soon with a date: unchanged; that alert exists.
- No database change.

## Tests run

Only the changed files and their neighbours. The full suite was not run.

Failed first:
- `walkFixes.test.tsx` (new, before the fix): 4 tests, 3 failed (M6, and both M7 promise cases). The fourth
  checks the promise that stays, and passed.
- `places-approvals-system.test.ts`, "events in a range" (with the API change set aside):
  `Tests  1 failed | 6 skipped (7)`, "expected undefined to be 'Made-up Events (fixture)'".

After the fix:
- Phone, `vitest run src/features/place src/features/explore src/features/search`:
  `Test Files  34 passed (34)`, `Tests  376 passed (376)`.
- API on a local database (`places-approvals-system`, `ps25-freshness-area`, `advisories`,
  `takedown-everywhere`, `parties/privacy`): `Test Files  5 passed (5)`, `Tests  25 passed (25)`.
- Contracts (`contracts`, `place-status`, `ps25-area`): `Test Files  3 passed (3)`, `Tests  19 passed (19)`.
- Type checks (mobile, api, contracts, web): `Tasks:    10 successful, 10 total`.
- Lint on the changed source folders and files: no messages.

## Done when

- M6, the venue's own Events tab names the venue and organiser: done, tested.
- M7, no promise of a reopening alert that nothing sends: done, tested. No alert built.
- A test that failed first for each: done.
- Tests of changed files and neighbours, and type checks: done, counts above.

## Known limits and what is left

- Not looked at in a real browser or on a real phone.
- "Save it to hear when it opens" still shows when the opening date is today or has passed and the place
  is not yet marked open. The alert goes out the day before, so a save that late gets none. Not part of M7
  as walked; a small follow-up if wanted.
- The branch name is the one the session was assigned. It does not follow the repo's `cloud/` naming rule;
  rename it when landing if that matters.
