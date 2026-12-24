# pxcalledoff-chk2: check of the called-off fix on the joined result

Status: finished

Model and effort: the model named in the brief, effort as set for the session. The name is left out because the repository rules keep it out of files.

## Result

No blockers, no majors, two minors. Ready to land. The full report is `.review/pxcalledoff-chk2.md`.

## What changed

- Merge `c29436fe3`: `oracle/pxcalledoff-fix1-a1` (`64aa567e0`) into `d81b4a092`, which became `main` during the check. The branch sits directly on today's `main`.
- Six files had marked clashes, not three: `guests/routes.ts`, `plans/routes.ts`, `_og/card.tsx`, and also `GuestApp.tsx`, `Message.tsx` and `p/[code]/page.tsx`. Both sides are kept in each.
- One clash had no mark. `apps/api/src/modules/plans/called-off.ts` now leaves out the name of an organiser who has asked to delete their account, as the stack does elsewhere. It has a new test in `called-off.test.ts`.
- No new database migration from this work.

## Tests run

- API, all 166 files: `Tests 52 passed (52)`, `95 passed (95)`, `77 passed (77)`, `529 passed | 4 expected fail (533)`, `672 passed | 4 expected fail (676)`, `398 passed | 1 expected fail (399)`, `476 passed (476)`
- API modules: ask `129 passed (129)`, takes `150 passed (150)`, seen `20 passed (20)`, whatsapp `95 passed (95)`, whatsapp offline `29 passed | 9 skipped (38)`, advisory `39 passed (39)`, consents `31 passed (31)`, editorial `6 passed (6)`, freshness `20 passed (20)`
- Web: `Test Files 194 passed (194)`, `Tests 2709 passed (2709)`
- Web first-screen check: `66 measured, 0 over 300.0 KB; biggest /plans/<id> at 298.2 KB`
- Phone, in two halves: `Tests 1108 passed (1108)` and `Tests 1265 passed | 2 skipped (1267)`
- Contracts: `Tests 376 passed (376)`
- Type checks of API, web, phone and contracts: clean. Lint of the changed files: clean.

## Done when

- Merge made, each clash settled and named, pushed to this session's branch: **done**.
- All seven findings checked: **done**. Six are closed. Number 4 is closed on the web and still there in the phone app.
- The clashes read right: **done**, by tests and in a browser.
- "Ask (answer)" run: **done**. Not red. It was an out-of-date snapshot, never a fault a friend would see.
- Tests, type checks and first-screen check: **done**.
- Report in `.review/pxcalledoff-chk2.md`: **done**.

## Known limits

- The browser look used a stand-in server with made-up answers. No real phone and no live server.
- The 9 skipped whatsapp tests need a scratch Postgres address.
- `scripts/db-start.sh` stops on a machine that has never run it: it tries to remove a network that is not there. I made the network by hand and did not change the script.
- The test runner `turbo` would not start in this container, so the same package scripts were run directly.
- The assigned branch's name does not follow the naming rule in `CLAUDE.md`. The brief allows no other branch.

## What is left

- Land the merge.
- Minor 1: the phone app's "You called this plan off." for a new organiser (`PlanHome.tsx:129`, `Result.tsx:182`).
- Minor 2: the album comment in `packages/contracts/src/album.ts:8`.
