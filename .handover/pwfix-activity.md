# pwfix-activity

Status: finished

Model and effort: the one the brief set, medium (as set in the brief).

Fixes majors B and C of `.review/pwalk6-r1.md`.

## What changed

- **B, Show more.** The contract refused the server's own page cursor, which is about 90 characters against a
  limit of 80. The limit is now 200 (`packages/contracts/src/notify.ts`). The phone uses the same contract.
- **C, notices that went nowhere.** Three links the server sends were unknown to both web and phone.

  | Link | Web opens | Phone opens |
  | --- | --- | --- |
  | `/walk-in` (walk-in places, table lost) | the plan | the plan |
  | `/help-book` | the plan | the plan |
  | `/here` ("We're here") | the night page | the directions screen (the night screen) |

  `apps/web/src/consumer/activity/model.ts`, `apps/mobile/src/shell/links.ts`. Party links are untouched.
- New tests: `services/notify/test/activity-page.test.ts` and `every-notice-opens.test.ts`. The second renders
  every notice type, so a new link with no screen fails it. Three lines added to `apps/web/src/consumer/test/pf27.test.tsx`.

## Tests run

Failed first, before the fix: `Tests  9 failed (9)` (the two new files: 3 for B, 6 for C).

After the fix:

- notify (activity-page, every-notice-opens, templates, phone-link, api-written-types): `Test Files  5 passed (5)`, `Tests  46 passed (46)`
- web (pf27, share-is-ready): `Test Files  2 passed (2)`, `Tests  31 passed (31)`
- mobile (phone-links, plansy-build, party routes, me rules): `Test Files  4 passed (4)`, `Tests  86 passed (86)`
- contracts (contracts.test): `Test Files  1 passed (1)`, `Tests  10 passed (10)`
- Type check and lint: contracts, notify, web, mobile, all exit 0.
- Web build, then first screen: `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.2 KB.`

The full suite was not run.

## Done when

- Show more works, contract and server agree: done, tested at the contract and server function. No database or browser run.
- Every notice the server sends leads somewhere on web and phone, walk-in places included: done for every notice type notify has words for.
- A test that failed first for each: done.
- Tests of changed files and neighbours: done.
- Type checks: done.
- Web first-screen check: done.

## Known limits

- The walk-in notices say "These places take walk-ins" and "Walk-in places are on the plan". They now open the plan,
  but I found no walk-in list on the plan on web or phone. The list, or new words, is still to be decided.
- `/help-book` opens the plan, not a help-to-book screen. I found no code that queues that notice yet.
- Phones get the three new links only with the next app build. Show more is fixed once the server is updated.

## What is left

Only the known limits above. The merge session tests the merged result.
