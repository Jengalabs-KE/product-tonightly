# pxU4-chk2

Status: finished

Kind review, model opus, effort high as the brief asks (the session showed no setting of its own to compare). One session, no helpers. Round 2 of 2 for pxU4. Reviewed commit: 21a370d2c.

## What changed

Two files: `.review/pxU4-r2.md` (the report) and this one. No code was changed and nothing was repaired.

Result: no blocker, no major, four minors (two of them low). May it land: yes. Minor 1 (the two answers on Ask are not the same height with large letters) is one line and is best repaired as it lands.

## Tests run

Phone app, whole, once, in four parts: 209 files, 3475 passed, 2 skipped.

```
 Test Files  53 passed (53)      Tests  722 passed (722)
 Test Files  52 passed (52)      Tests  771 passed (771)
 Test Files  52 passed (52)      Tests  1115 passed (1115)
 Test Files  52 passed (52)      Tests  867 passed | 2 skipped (869)
```

Phone kit, whole:

```
 Test Files  35 passed (35)      Tests  1442 passed (1442)
```

Web, My account, its privacy page and the kit rule:

```
 Test Files  15 passed (15)      Tests  174 passed (174)
```

New tests on the code from before the repair, red as they should be:

```
phone:  Test Files  8 failed | 1 passed (9)    Tests  39 failed | 145 passed (184)
web:    Test Files  1 failed (1)               Tests  3 failed | 2 passed (5)
```

One of the 39 is an older case that ran out of time on a busy machine; alone it passes.

Two earlier runs of the phone app gave no count: one was stopped because the shared packages were not built yet, one by its own time limit.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The preview servers and browsers are stopped too.

## Known limits

- Web builds only: no real phone, no screen reader. Large letters were made in the browser.
- The party pages are switched off in the build that was looked at: by their shared part and its tests.
- Not run again: the whole web app, types, lint, the size of the first screens.
- The branch meets today's main in one file, `STATUS.md`; the joined tree was not built.

## What is left

- The four rows at the end of the report, for `docs/OPEN-ITEMS.md`. They were not added there: report only.
- One choice for the owner: minor 2, whether our own event with the mark "found" should name its source.
