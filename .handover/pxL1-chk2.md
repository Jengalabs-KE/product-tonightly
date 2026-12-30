# pxL1-chk2: the website asks before the first question goes to Tilly, check round 2 of 4

Status: finished
Ran as: the model and effort named in the brief (effort: high). No helpers.
Reviewed commit: `bcf64e87d`
Result: Blockers 0, Majors 2, Minors 8. May it land: **no**, not before the two majors are put right. Both are small.

## What changed

Two files, no code: `.review/pxL1-r2.md` (the report) and this hand-over.

## Tests run

Whole web app on the reviewed tip, in two halves (253 files, 3424 tests), and the size check:

```
 Test Files  127 passed (127)
      Tests  1578 passed (1578)
 Test Files  126 passed (126)
      Tests  1846 passed (1846)
First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 298.6 KB.
```

The same on the join with `main` at `c4c1100f9` (256 files, 3434 tests):

```
 Test Files  128 passed (128)
      Tests  1609 passed (1609)
 Test Files  128 passed (128)
      Tests  1825 passed (1825)
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.7 KB.
```

The API's Ask tests, and the site's `app-privacy.test.ts`:

```
 Test Files  20 passed (20)
      Tests  203 passed (203)

# tests 30
# pass 30
# fail 0
```

Pieces taken out: 23 of this repair, beside a control (97 passed). 21 turned tests red, 2 did not (minor 4).

In a browser, on the built web app with the real API and a stand-in for the outside AI service: 72 walks and the special cases in the report.

## Done when

- "The report is pushed": yes, `.review/pxL1-r2.md` on this branch.
- "No test runs any more": yes. The API, the web app and the database are stopped, and the scratch copies are removed.

The seven points of the task:

1. The findings of round 1: the major and minors 1, 2, 5, 7 and 9 are closed. Minor 8 is a row. Minors 3 and 6 are open in one form each. The repair of minor 4 brings the two new majors.
2. The sentences: true, but for one line on the Privacy page that can stay too long (major 2) and a small point (minor 7).
3. The gate: holds in 72 walks and most special cases. One case does not (major 1).
4. Keyboard, reading order and 320 x 568: fine.
5. The consent words: the same bytes in three places. The server's lock: not changed since round 1.
6. Size: no page over 300 KB, on the tip and on the join.
7. New tests: red without their change, but for two pieces. Older ones: none weaker.

## Known limits

- No real phone, no real screen reader, Chromium only.
- The browser walks ran on the reviewed tip, not on the join.
- Lint was not run. Types were checked by the build only.
- Open privacy points stand in the report by page and severity only. The detail is in the closing message.

## What is left

- Put majors 1 and 2 right, then round 3. Minors 1, 3 and 4 are a few lines each and fit in the same repair.
- Put the ready rows from the report into `docs/OPEN-ITEMS.md` when it lands.

## Founder said

Nothing in this session.
