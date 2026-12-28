# pxvenue2-chk

Status: finished. Verdict: **the change may not land yet.** One small repair first, then yes.
Model and effort I ran as: the model and effort the brief names. No helpers.

## What changed

Only two files, both on this branch: the report `.review/pxvenue2-r1.md` and this hand-over. No code was changed.

- All seven old findings are closed, in a real browser and in tests.
- **What holds it:** one web test outside the venue folder, `src/consumer/test/browserKeys.test.tsx`, fails with this change and passes on main. It is a list of storage keys, and the key is now written another way. The repair is one or two lines and is in the report.
- The two old gaps are real, were there before, and are no worse. The first (a claim sent in several calls) cannot happen while the venue terms are not final. It should be closed before they are made final.

## Tests run

On a private join of `bab57d981` with main `38d5ae279`. No GitHub Actions.

- All web tests: `Test Files  1 failed | 227 passed (228)`, `Tests  1 failed | 2985 passed (2986)`
- The failing file on main: `Tests  7 passed (7)`. On the join: `Tests  1 failed | 6 passed (7)`
- Venue tests, one worker: `Test Files  23 passed (23)`, `Tests  178 passed (178)`
- Type check of `apps/web` and lint of the venue folder: clean.
- First-screen check: `First screens: 67 measured, 0 over 300.0 KB`
- The five breaks made again, one at a time: 2, 2, 1, 3 and 1 tests failed, as they should.
- Browser (Chromium, one page at a time, made-up answers), on the join and on main.

## Done when

- The report is pushed: **yes**, with this commit.
- No test runs any more: **yes**. Every server and browser I started is stopped.

## Known limits

- `_e2e/f10.mjs` was not run: it needs the real API and a database. My own script used a made-up API.
- To play sending a claim, a private copy had the venue terms set to final. That copy was not pushed.
- Not checked: a real phone, Safari, Firefox, a screen reader, claims by WhatsApp code after sending, claims by documents.

## What is left

1. Repair finding 1 on the pxvenue2 branch and run the web tests once. Green means it may land, with no new review round.
2. Put the five rows from the report into `docs/OPEN-ITEMS.md`.
