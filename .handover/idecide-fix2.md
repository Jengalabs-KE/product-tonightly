# idecide-fix2: hand-over

Status: finished

Task: second fix round on "I decide", from the check `.review/idecide-c1.md` (copied into this branch). 22 Dec 2026.
Ran as: model opus, effort medium (as the brief set).
Branch: `claude/idecide-fix2-1mt5r0` (the one this session was given). It starts from `claude/guest-link-expiry-text-do5jcg` at `79973307` and has `origin/main` at `76cfb9e5` merged in. Its name does not follow the branch naming rule in CLAUDE.md, so rename it when landing.

## Founder said

Nothing typed in this session.

## The merge with main

Settled as "Landing with main" says. `STATUS.md`: main's three entries first, then the two "I decide" entries. `guest-v2.css`: everything from the "I decide" line on is kept, and the old Reduce Motion block is deleted. `votes/routes.ts` had no conflict.

## How each finding was closed

1. **[major] The bill started one screen down.** `GuestSquareUpSection` is now drawn inside the page's own `pg-section`, passed to `IDecideView` as children. The second `.pg` is gone, for a plan that is still on too. An over plan that was on says "This one is over. Answers are closed." to a guest who joined. Tests: a web test (one `.pg`, the new words) and a browser check at 390 and 1440 wide that the amount and the number to pay are on the first screen without scrolling.
2. **[minor] A member could answer after the end, and from an old page.** `castVote`, `putAvailability` and `takePlanSeat` now check the end time. The phone app does use `castVote` for these plans (Plan home, "Huddle", the vote screen), so it is not refused: it takes the same optional `rev` as `setMyState`, and an older one gets 409. Three API tests cover the end time, an old `rev`, and no `rev`.
3. **[minor] An Arabic organiser's name removed the place's name.** The picture is now tried without the organiser first. Test, and I looked at the pictures.
4. **[minor] Amharic drew as empty boxes.** A name with letters from a script the drawing library has no type for is left out before drawing. That covers Ethiopic, Georgian and the like; Latin, Arabic, Hebrew, Cyrillic, Chinese and the others it knows are still tried. Test.
5. **[minor] Words on when the link ends.** Now in `plan/25`, `guests/routes.ts` and `i-decide-state.ts`: the link ends two days after the start time; a called-off plan keeps its page until two days after its end; a plan that happened keeps its page. An API test covers the first two; the test for the third was there already.

## Tests run

Only the files changed and those beside them, as the brief says. All on the merged code, on fresh local databases.

- API, `plans-i-decide` and `plans-seats-hidden-votes`: `Test Files 2 passed (2)`, `Tests 42 passed (42)`
- API, `test/guests`: `Test Files 6 passed (6)`, `Tests 74 passed (74)`
- API, `votes-keys`, `vote-totals-own-vote`, `plans`, `plans-slots`, `plans-guests`, `plans-timers`: `Test Files 6 passed (6)`, `Tests 71 passed (71)`
- Contracts: `Test Files 22 passed (22)`, `Tests 317 passed (317)`
- Web: `Test Files 107 passed (107)`, `Tests 1899 passed (1899)`
- Browser, guest page, mock and stand-in API: phone `30 passed (25.8s)`, laptop `30 passed (26.2s)`
- Browser, "I decide" from start to end on the real API, phone and laptop, light and dark: `4 passed (50.9s)`
- After the runs above, one style line was added: a 12px gap between the "over" line and the bill. Then run again: the bill check in a browser, phone and laptop, `2 passed (4.4s)`; the "I decide" web tests, `Test Files 3 passed (3)`, `Tests 46 passed (46)`. The first-screen check was not run again for it.
- `node scripts/first-screen-check.mjs`: `First screens: 60 measured, 0 over 300.0 KB; biggest /venues/0eb3c8b6-1a39-5abb-9b4f-63f852d68398 at 291.3 KB.`
- Typecheck: contracts, API and web clean. Lint: clean for `apps/web/app/(guest)`, `apps/api/src/modules` and the changed API test.

Not run: the rest of the API suite, the phone app's tests and the `tests` package (none of their files changed).

## Done when, line by line

- Start from the fix branch, merge `origin/main`, settle the two conflicts as the check says: **done**.
- The check copied into the branch: **done**, `.review/idecide-c1.md`.
- Finding 1, with a browser check: **done**.
- Findings 2 to 5, each with a test: **done**.
- The tests, typecheck and first-screen check named in the brief: **done**.

## Known limits

- **The phone app sends no `rev` yet**, so a vote it kept while offline still counts after the time or place changed. The API is ready for it; the phone needs a small change and a new app build.
- `putAvailability` checks the end time but takes no `rev`, as the brief asked. A time answer from an old page still counts.
- The browser check for the bill uses a made-up plan and a made-up bill reply. The real API's bill after the end was proved in the round 2 check.
- "This one is over. Answers are closed." also shows to a joined guest of a plan that was on but has no bill. It is true there too.
- `scripts/db-start.sh` stopped on a fresh machine: it misreads a missing Docker network. I made the network by hand and did not change the script.

## What is left

- A check of this round, then landing.
- The phone app sending `rev` with a vote.
