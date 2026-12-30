# pxU2-chk3: hand-over

Status: finished
Model and effort: the ones the brief sets (effort high). No helpers.
Branch: the one this session was given, from `origin/main` at `d05640136`.

## Founder said

Nothing beyond the brief.

## What changed

Only two files: `.review/pxU2-r3.md`, the report, and this hand-over. No code.

The report's verdict: may it land, no. Blockers 0, majors 1, minors 8. The one major is a few lines in one file; a fix was tried in a scratch copy and works. The branch also conflicts with today's main in seven files; the report names them.

## Tests run

```
apps/mobile, src/features/night, at 87076bafd (three runs)
      Tests  151 passed (151)
      Tests  61 passed (61)
      Tests  173 passed | 47 skipped (220)
apps/mobile, src/features/plan, at 87076bafd (four parts)
      Tests  141 passed (141)
      Tests  388 passed (388)
      Tests  90 passed (90)
      Tests  123 passed | 2 skipped (125)
the new tests on the old code, bc79aedbf
      Tests  60 failed | 1 passed (61)
      Tests  4 failed | 25 passed (29)
the fix that was tried, in a scratch copy
      Tests  61 passed (61)
```

In the browser: 900 measurements for each of main and the branch, 348 loads with a slow or failing answer, and real presses. No GitHub workflow was run.

## Done when

- The report is pushed: yes.
- No test runs any more: yes.

## Known limits

They stand under "Not checked" in the report. The main ones: no real phone, a made-up server, and the joined tree was not measured.

## What is left

- The major of the report, with a test, and the join with main.
- The rows at the end of the report are not in `docs/OPEN-ITEMS.md` yet: this check is report only.
