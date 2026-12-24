# pxcalledoff: a called-off plan's link says who called it off

Status: finished

Model and effort: as set in the brief. The names are left out because the repository rules keep them out of files.

## What people see now

- **Guest or visitor with the link:** "This plan was called off. Kipenzi called it off. There's nothing left to answer." No expired-link message.
- **Guest with the page already open:** a tap gives the same message, not "This link has expired".
- **Friend with an account, not on the plan:** the link or the 6-letter code answers "Kipenzi called this plan off." on web and in the phone app. Nobody is added.
- **Friend already on the plan:** the link or code opens the plan. On web it now reads "The organiser called this plan off." (the organiser reads "You called this plan off."). The phone app already said this.
- **Chat preview of the link:** the text and picture say the plan was called off. No name is in them.
- **Plans opened in this browser:** the line reads "Called off".

## Rules

- The name is the organiser's first name, which the link already showed. It is left out when:
  - an "I decide" organiser did not agree to show it;
  - the plan went off because the organiser left;
  - the role passed to someone else after the call-off.
- No names of people coming are shown. Votes the organiser hid stay hidden.
- The link says this until two days after the plan's end, as "I decide" plans already did. Then it is expired.
- A switched-off link, a removed person and a blocked person get what they got before, with no name.
- Bringing the plan back makes the link work again.

## What changed

- `apps/api/src/modules/plans/called-off.ts` (new): who called it off, and how long the link says so.
- `apps/api/src/modules/guests/routes.ts`: the link opens a called-off plan for reading. A change is 409 `plan_closed` (it was 404 `link_gone`). This covers the guest album and square-up routes too.
- `apps/api/src/modules/plans/routes.ts`: `joinPlan` by link and by code.
- `packages/contracts/src/guests.ts`, `album.ts`: comments only. No migration and no change to response shapes.
- Web: the guest message, page, link text and picture, the opened-plans line, and the member plan page.
- Phone: no app code changed. It shows the server's words; a test covers it.
- Five existing API test files expected the old 404 and now expect the new answer.

## Tests run

Through the real server and a real database unless marked.

- New `test/guests/called-off.test.ts`: `Tests 10 passed (10)`
- API plans and guest tests: `Test Files 3 failed | 35 passed (38)`, `Tests 3 failed | 662 passed (665)`
  - Two failures were old tests of the old 404. Updated and run again: guest-rules `Tests 21 passed (21)`, plans-i-decide `Tests 28 passed (28)`
  - One failure is not from this work (see below).
- API tests beside them (album, screen claims, link limits, plan flow, messages, square-up, route table): `Tests 100 passed (100)`
- All API module tests, each with its own settings:
  - ask `Tests 124 passed (124)`
  - takes `Tests 143 passed (143)`
  - seen `Tests 20 passed (20)`
  - whatsapp `Tests 82 passed (82)`
  - whatsapp offline `Tests 20 passed | 9 skipped (29)` (the 9 need a scratch Postgres address)
  - advisory `Tests 39 passed (39)`, consents `Tests 31 passed (31)`, editorial `Tests 6 passed (6)`, freshness `Tests 20 passed (20)` (no database)
- Web tests (no server): `Tests 2496 passed (2496)`, after 3 snapshots were updated for the new words
- Phone tests (no server): `Tests 1 failed | 2111 passed | 2 skipped (2114)` (see below)
- Type checks and lint for API, web, phone and contracts: `Tasks: 14 successful, 14 total`
- Web first-screen check: `63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB`

## Two tests that also fail on main

Both were run on `origin/main` (f58ce8595) on 23 Dec 2026 and fail there the same way. Not touched.

- `apps/api/test/contract/plans-late-close.test.ts`: "a vote that lands before the worker's lock look does not put it off"
- `apps/mobile/src/ui/__tests__/screens.test.tsx`: the "Ask (answer)" snapshot (a Book button it does not expect)

## Done when

- The link says who called the plan off, for guests: **done**.
- The same for friends with an account: **done**, by link and by code.

## Known limits

- The page was not looked at in a browser. The words are checked by tests that draw the page, and the preview picture only by a check of its source.
- Plans from before the group loop still show the expired message to guests, as their links never opened the guest page.
- `GET /plans/link/:linkCode` (the older preview) still answers 404 for a called-off plan. The page uses it only when the guest routes are missing.
- `/me` is 0.2 KB under the first-screen limit. This work did not touch that page.

## What is left

Nothing for this task. The two tests failing on main need their own fix.
