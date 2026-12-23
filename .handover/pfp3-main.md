# pfp3-main: bring pfp3 (phone Today and Explore feel) onto main

Status: finished

23 Dec 2026. Ran as: the model set in the brief, effort medium. (Model names are left out of committed files, as in `pfp3.md`; the session's reply gives it.) No helpers were started.

This branch starts from `origin/main` at `40d5c1d1a` and is ready to land. The part's own hand-over is `.handover/pfp3.md`; its clean review is `.review/pfp3-r1.md` on `claude/pfp3-rev-231t9t`.

## What changed

The part's 10 commits (`96d3ffa4e..2704b580f`) were copied over one by one. 41 files: 40 code and test files, and `.handover/pfp3.md`. pf20's work and the part's old merge of `main` were left behind, because `main` already has both.

## What I settled

- **Code: nothing by hand.** No code file conflicted. For all 40 code and test files, the lines added and removed are the same as on the part's branch.
- **Hand-over file:** git stopped on `.handover/pfp3.md`, because `main` does not have it. I kept the part's version.
- **Five files that both sides changed** joined by themselves. I read four of them; both behaviours are there:
  - `apps/api/src/modules/places/today.ts` and `test/today.test.ts`: main's Today route, with the part's rule that a partly failed read never calls an area quiet.
  - `apps/mobile/src/features/explore/hub/saves.ts`: main's `forget` and its saved things, with the part's "Not for me" reset per person.
  - `apps/mobile/src/features/tonight/today/model.ts`: main's match score fix (0.87 shows as 87%), with the part's row count for the loading shapes.
  - `apps/mobile/src/ui/__tests__/__snapshots__/screens.test.tsx.snap`: not read line by line; its test ran.
- **The two conflicts named in the review** (`ask/stream.ts`, `whatsapp/runtime.ts`) did not come up. They were pf20's, and `main` already settled them. This branch does not touch either file.

**Behaviour changed beyond keeping both: none.** What people see changes only as `pfp3.md` describes.

## Tests run

| What | Result |
| --- | --- |
| Contracts, all | `Test Files  26 passed (26)` / `Tests  359 passed (359)` |
| Phone, all | `Test Files  2 failed \| 137 passed (139)` / `Tests  2 failed \| 2131 passed \| 2 skipped (2135)` |
| API, all, half 1 | `Test Files  73 passed (73)` / `Tests  875 passed \| 6 expected fail (881)` |
| API, all, half 2 | `Test Files  2 failed \| 70 passed (72)` / `Tests  2 failed \| 1010 passed \| 4 expected fail (1016)` |
| API WhatsApp, with a database | `Test Files  10 passed (10)` / `Tests  82 passed (82)` |
| API WhatsApp, `test-offline`, SQL tests included | `Test Files  4 passed (4)` / `Tests  29 passed (29)` |
| Web, the 10 test files that mention trending, Today or u1 | `Test Files  10 passed (10)` / `Tests  107 passed (107)` |
| Type check | clean: contracts, API, web, phone |
| Lint, changed files | clean: contracts, API, phone |
| Web first-screen check | passed, nothing over 300 KB; plan page `/plans/[id]` 295.5 KB; the biggest is `/me` at 299.8 KB, so it has almost no room left |

The API tests ran on the project's local database, each half on its own copy.

### The four failures

Two fail on `main` too, the same way, run alone on both:

- API `test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off".
- Phone `src/ui/__tests__/screens.test.tsx`, "Ask (answer)": the saved picture lacks the "Book" button `main` now draws. I did not update it; it is not this part's.

Two failed once, in the full run with all suites going at the same time:

- Phone `src/shell/__tests__/afterSaveMount.test.tsx`: the toast was not found in time. Then passed 4 of 4 here and 4 of 4 on `main`.
- API `test/auth/security-t9.test.ts`, "a forged forwarded address...": answered 429 one step early. I ran the file 9 more times here: that test passed in 8, and in the other I saw only the count (3 failed), not the names. **I did not find the cause.** This part changes nothing in sign-in, limits or guest links.

2 of those 9 runs had 3 failures each. In the one whose names I saw, they were session and sign-in tests, not this one. The likely cause, not proven: I reused the same databases many times, and the made-up phone numbers can repeat there. On a fresh database, the whole `test/auth` folder passed here and on `main`: `Tests  122 passed (122)` each.

## Done when

- Branch made from `origin/main`: yes.
- Only this part's own work brought over: yes.
- Both behaviours kept where they clash: yes; no code clashed.
- All tests of each changed package run: yes (contracts, API, phone). Four failures, explained above.
- API WhatsApp tests, type checks, first-screen check: yes, all pass.
- What fails on `main` too is said: yes.

## Known limits

- The review's 4 minor findings are still open; I changed nothing beyond bringing the part over.
- Everything in `pfp3.md` under "Needs a real phone" is still owed. Nothing was tried on a phone or in a browser here.
- `main` gained two commits while I worked (`909259897`, `1a34c5bd4`). A trial merge is clean and they share no file with this branch. The tests above ran without them.
- The full web test suite and the browser journeys were not run; this part changes no web file.

## Left to do

- Land this branch.
- Refresh the "Ask (answer)" picture and look at `plans-late-close` on `main`.
- M6-05 waits for a peek mode in the kit sheet.

Suggested line for `STATUS.md` (not edited here): "pfp3 (phone Today and Explore feel) brought onto main: seven of eight items; M6-05 waits for a peek mode in the kit sheet; 4 minors open; not tried on a phone."
