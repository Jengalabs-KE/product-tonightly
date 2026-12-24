# pxeight-test: test run of `origin/mac/pxeight-fix1`

Code under test: `1a38d57fb`. Compared with `origin/main` at `5a4e8a718`, which is also the branch's base.
No code or test was changed.

## Result

**One test fails, and it passes on `origin/main`. So the branch causes it.** Everything else that ran passes.

| Set | Files | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- | --- |
| Takes module (all test files) | 11 | 154 | 154 | 0 | 0 |
| API upload tests, with `kept-photos` | 13 | 210 | 209 | 1 | 0 |
| Ask module, files that touch uploads | 3 | 53 | 53 | 0 | 0 |
| Seen module, file that touches uploads | 1 | 16 | 16 | 0 | 0 |
| API type check | | | clean | | |
| Web, all | 222 | 2906 | 2906 | 0 | 0 |
| Website, all | 4 | 38 | 38 | 0 | 0 |
| Phone, all | 163 | 2509 | 2507 | 0 | 2 |
| Phone against the real API (database) | 2 | 7 | 7 | 0 | 0 |
| **Total tests** | | **5893** | **5890** | **1** | **2** |

## The failing test

| Test | This branch | `origin/main` |
| --- | --- | --- |
| `apps/api/test/contract/fix1-read-links.test.ts`: "signed read links for Take photos a viewer who may see the Take gets a link for each photo and the author's photo; a stranger to a friends-only Take gets none" | fails | passes (1 of 1) |

Line 31 expects a viewer who is not the author to get the photo's stored path (`seen.photos[0].path`). It gets `undefined`.
The branch does this on purpose: its hand-over says only the author is told where a photo is stored.
The test was not updated for that rule. The signed-link checks on lines 29 and 30 pass.
Because the test stops at line 31, its later checks (friends-only Take) did not run on this branch.
The fix is a decision for the branch's owner; the likely one is to change line 31 to expect no path for a viewer.

## Skipped

Two tests in `apps/mobile/src/features/plan/__tests__/sheet.test.tsx`: "shots entry points and states", light and dark.

## Count lines

```
takes       Test Files  11 passed (11)            Tests  154 passed (154)
api upload  Test Files  1 failed | 12 passed (13) Tests  1 failed | 209 passed (210)
ask         Test Files  3 passed (3)              Tests  53 passed (53)
seen        Test Files  1 passed (1)              Tests  16 passed (16)
web         Test Files  222 passed (222)          Tests  2906 passed (2906)
website     tests 38, pass 38, fail 0, skipped 0
phone       Test Files  163 passed (163)          Tests  2507 passed | 2 skipped (2509)
phone db    Test Files  2 passed (2)              Tests  7 passed (7)
```

Per file:

```
takes consent-race 3/3, didyougo 7/7, dishes 6/6, moderation 56/56, photo-consent 8/8, photos 5/5, social 9/9, takes 38/38, text-hold 10/10, trust 6/6, vibes 6/6
api-upload fix1-wire 6/6, place-photo-list 9/9, route-table 11/11, venue-guard 74/74, album 15/15, consent-cleanup 6/6, fix1-read-links 0/1, kept-photos 5/5, place-photos 8/8, takedown-everywhere 2/2, wiring2 26/26, my-data 30/30, submissions 17/17
mod-ask ask 34/34, consent-race 3/3, pause 16/16
mod-seen seen 16/16
```

"Upload tests" means every API test file that mentions "upload", plus `kept-photos`.

## How it was run

- Local Supabase database, built from the branch's 163 migrations.
- Shared packages and services were built first. Without that, many files cannot load.
- A first run before the build, and a first phone database run that built the wrong database, were set-up mistakes. Their numbers are not used.

## Seen on the way, not caused by this branch

- `services/whatsapp` does not build (TS6059: `evals/people-run.ts` is outside `rootDir`). Same on `origin/main`.
- `pnpm db:start` fails on a machine with no Docker network yet. Creating the network by hand, with the localhost bind the script wants, got past it.
