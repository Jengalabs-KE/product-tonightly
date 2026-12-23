Round: 1
Findings: 4
Blockers: 0
Majors: 0

Reviewed: `oracle/pfbud` at `18355b965`, against `origin/main` at `8ff0ca1cf` (23 Dec 2026).
Reviewer: a fresh session that did not write this. Model opus, effort high.

**Land it on `8ff0ca1cf` or later, not on an older main.** The plan page had no room until that commit.
`/plans/[id]`, limit 300,000 bytes, each a real build:

| main at | main alone | with this change |
|---|---|---|
| `d826d8c9c` | 299,882 | 299,973 |
| `028f64882` | 300,000 | 300,042, over: the check fails |
| `8ff0ca1cf` | not measured | 295,339 |

The warning at the top of `.handover/pfbud-p1.md` (trim the page first) is out of date: main has trimmed it.

## Findings

1. [minor] apps/web/src/consumer/lib/lazy-client.ts:19 No test notices if the client stops calling the new-version recovery. Input: delete the line `await r?.downloadFailed(e);`. All 4 tests in `lazy-client.test.ts` still pass, and the recovery tests pass too because they call `stale-page.ts` directly. The main fix of this job could be lost without a sign. Smallest fix: one test that mocks `../src/consumer/lib/stale-page`, makes the download fail, and expects `downloadFailed` to be called.
2. [low] apps/web/src/consumer/lib/stale-page.ts:32 If the browser asks "leave this page?" and the person stays, the failed call never ends. Input: `/explore` signed in, token near its end, files answering 404, a leave warning on the page, answer "stay". Seen: the lock `tn-session-refresh` stayed held after the files were back, so no tab can renew the sign-in until that page is closed. Only the venue pages have such a warning (`(venue)/_lib/leave.ts`), and a filled text field there already stops the reload, so it is very unlikely. Smallest fix: wait about 10 seconds after `location.reload()`, then throw the "gone" error.
3. [low] apps/web/scripts/test.mjs:10 A flag with no file name also skips the first-screen check. Input: `test --reporter=dot` gives only `vitest run --reporter=dot`. Nothing in the repo calls it that way today. Smallest fix: skip the check only when a word does not start with `-`.
4. [low] apps/web/scripts/test.mjs:16 If vitest cannot be started, the script exits 1 and says nothing. Input: `node scripts/test.mjs test/budget` without pnpm. Smallest fix: print `error.message` from `spawnSync`.

## Every point of the brief

- **Page left open across a new version (pf26-r1 2): done.** Merged production build, real browser, script files made to fail after the page loaded:
  - `/sign-in` and `/venues`, number typed, 404: "Plansy has been updated. Reload this page to carry on." The number stayed and there was no reload. With the files back, the next tap reached the API.
  - `/sign-in`, offline, and 502 as in a restart: "can't reach Plansy", then the next tap worked.
  - `/explore`, signed in, renewal by the timer, 404 for good: one reload, no loop, still signed in.
  - The real server answers 404 to the HEAD question for a missing file.
- **Broken page measured "ok" (pf26-r1 4): done.** Planted in a real build: a late not-found, a late throw and a late redirect were all "Not measured", exit 1. Two healthy pages were measured: a late browser-only part, and a page whose own text holds the markers.
- **Lazy download tests (pf26-r1 5): done.** Taking out the sharing fails one test; taking out the second try fails another.
- **One test file alone (pf26-r1 6): done.** Named files ran alone, with no build.
- **Build folders out of both images (pf26-r1 7, pf26-c1 1): done.** Main already had the web line; the API line is new. Read and tested; no image was built.
- **Booking page (pf26-c1 2): done, and the claim is true.** Main has already brought it to about 240 KB. The page is not in this diff.
- **All pages under 300 KB: done.** On the merge with `8ff0ca1cf`: 63 measured, 0 over, biggest `/me` at 297.7 KB.

**New tests on the old code:** 5 tests fail and one file cannot load, as they should. The download tests pass there, because that behaviour already worked; the hand-over says so.

## Tried and held

- Merge with main: clean, on all three mains above. Main's own change to `lazy-client.ts` is kept, and its tests pass with this one.
- Sign out on `/me` while files are missing: the call was sent and the person was signed out.
- A "gone" error keeps the sign-in under main's new renewal rule (read), and no other screen reads that code in a wrong way.
- Files outside the task's list: the venue and night error texts and the README. All are needed for the message and are inside the brief's wide list.

## Not from this change

- `src/consumer/test/pf27fix.test.tsx`, "a refused refresh clears kept plans", fails now and then. It failed on main alone (`028f64882`) too, and passed 2 of 3 repeats on the merge.

Not run: the full web suite, API, phone and database tests, the Playwright flows, an image build.

- Branch: `Test Files  16 passed (16)`, `Tests  204 passed (204)`; typecheck and lint of the changed folders clean.
- Merged with `8ff0ca1cf`: `Test Files  23 passed (23)`, `Tests  237 passed (237)`; typecheck clean.

Tests: pass
Verdict: minors only
