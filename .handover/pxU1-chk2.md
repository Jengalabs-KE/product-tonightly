# pxU1-chk2: check, round 2, of pxU1-fix1

Status: finished
Run as: model opus, effort high by the brief (the session's own effort setting was low for the last part).
Branch: the one this session was assigned. Report only: no code changed. Nothing on main, no pull request, no workflow started.

## What changed

- New: `.review/pxU1-r2.md`, the report, and this file.
- Reviewed: 2e85bf6ea against main 73f414ba8. Its change is the same as that of 8b8b4ff61, line for line, with nothing of the parties.

## The answer

- May it land: **no**. Blockers 0, majors 4, minors 9.
- Two majors are new here: one on safety (night page on a phone), one on words after a daytime plan. Two are on main too.
- All that round 1 calls closed is closed. The one point left open there has a true row.
- A small repair for all four majors was tried in a running build and works. It is told in the report; the safety part is in the closing message for the owner.

## Tests run

The whole web app on exactly 2e85bf6ea, once, alone, with the size check. Exit 0.

```
 Test Files  258 passed (258)
      Tests  3574 passed (3574)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans at 298.9 KB.
```

The new and changed tests on the sources before the repair (7dc144644): red, as they should be.

```
 Test Files  8 failed | 5 passed (13)
      Tests  60 failed | 545 passed (605)
```

`night-view.spec.ts` in a real browser, on a production build of 2e85bf6ea, then of 7dc144644:

```
  39 passed (26.1s)
```
```
  26 failed
  13 passed (35.6s)
```

The night, plan and guest tests with the tried repair, on a scratch copy that is gone now. The seven ask for the old order.

```
 Test Files  1 failed | 99 passed (100)
      Tests  7 failed | 1723 passed (1730)
```

Besides these: walks in a browser through both builds with the clock moved, at 320, 393 and 1440, with made-up answers. The scripts are not in the repository.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. No server and no browser either.

## Known limits

- Made-up answers, no real server or database. The journey `f04-group-plan` was not run.
- No real phone and no real screen reader.
- The bill and the album on the guest's page were not looked at.

## What is left

- Repair the four majors, then look again at those and run the web app once.
- Ready rows for `docs/OPEN-ITEMS.md` stand at the end of the report.
- The owner decides: is a daytime plan over at its planned end, or on until 6am?

## Founder said

Nothing typed in this session beyond the brief.
