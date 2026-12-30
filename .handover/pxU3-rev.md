# pxU3-rev: check of pxU3, round 1 of 2

Status: finished
Ran as: opus, effort high as the brief asks (the effort can not be read from inside the session)
Verdict: may it land: **no**. 0 blockers, 4 majors, 14 minors. The report is `.review/pxU3-r1.md`.

## What changed

- Two files: this one and the report. No product code.
- The checked branch was not touched.

## Tests run

```
apps/web          Test Files  257 passed (257)   Tests  3370 passed (3370)
packages/ui-web   Test Files  31 passed (31)     Tests  1408 passed (1408)
size check        First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 299.1 KB.
types and lint    web: clean   ui-web: clean
```

New tests with the older source put back, in a scratch copy:

```
apps/web          Test Files  12 failed | 2 passed (14)    Tests  39 failed | 136 passed (175)
packages/ui-web   Test Files  3 failed | 28 passed (31)    Tests  7 failed | 1401 passed (1408)
```

Browser specs, desktop size: `5 passed`; `7 passed, 2 failed`; `3 passed, 1 failed, 3 did not run`. The same three fail on main.

## Done when

1. The report is pushed: yes, with this commit.
2. No test runs any more: yes. The local servers, the database and the two scratch copies are stopped and gone.

## Known limits

- "Main" in the report is `ac1681562`. `main` moved to `73f414ba8` during the check and now clashes with the branch in 14 files. The joined code was not checked.
- The local database had stand-ins for a few sign-in and live-update parts.
- The first run with older source had mixed build files. It was thrown away and run again for the web app. The kit's run was not repeated: it tests its own source.
- No fix was tried. One desktop browser at phone sizes; no real phone or screen reader.

## What is left

- Mend majors 1 to 4, join with `main`, then round 2 on the joined pages.
- Put the ready rows into docs/OPEN-ITEMS.md when the piece lands.
