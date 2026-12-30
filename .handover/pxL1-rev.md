# pxL1-rev: check of pxL1, round 1 of 4

Status: finished
Ran as: the model and effort named in the brief (effort: high). No helpers.
Reviewed commit: `71a9c0321`
Result: Blockers 0, Majors 1, Minors 9. May it land: **no**, not before the words of major 1 are put right.

## What changed

Two files, no code: `.review/pxL1-r1.md` (the report) and this hand-over.

## Tests run

Whole web app, once:

```
 Test Files  249 passed (249)
      Tests  3355 passed (3355)
First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 298.3 KB.
```

The tests and the size check were started apart, not by the one script. Same parts, same limits.

The API's Ask tests, on their own database:

```
 Test Files  20 passed (20)
      Tests  203 passed (203)
```

The site's `app-privacy.test.ts`: `# tests 30  # pass 30  # fail 0`.

Pieces taken out: 16, beside a control (61 passed). 15 turned tests red, 1 did not (minor 5).

Repair of minor 1, in a scratch copy that is gone: `Test Files 249 passed (249)`, `Tests 3356 passed (3356)`, with one new test that was red before.

In a browser, on the built web app with the real API and stand-ins for every outside service: 48 walks and the special cases in the report.

## Done when

- "The report is pushed": yes, `.review/pxL1-r1.md` on this branch.
- "No test runs any more": yes. The API, the web app and the database are stopped, and the scratch copies are removed.

The six points of the task:

1. Every way in, for every person: checked. No word went out before a yes or after a no.
2. Sent once, never twice: yes. Lost without a word in three cases (minors 1, 2, 3).
3. The words, a no as easy as a yes, closing is no yes, keyboard: checked. The screen reader through the browser's own reading of the page only.
4. One answer on phone and website: yes, with one gap (minor 4). The phone's side by its code and the API.
5. The server's lock without the page: stands.
6. New tests red without their change: yes, but for one. Older ones: none weaker. Whole web app with the size check: pass.

## Known limits

- `main` moved to `73f414ba8` during the check. The join was not tested. Only `STATUS.md` clashes.
- No real phone, no real screen reader, Chromium only.
- Open privacy points stand in the report by page and severity only. The detail is in the closing message.

## What is left

- Put major 1 right, then round 2.
- Put the ready rows from the report into `docs/OPEN-ITEMS.md` when it lands.

## Founder said

Nothing in this session.
