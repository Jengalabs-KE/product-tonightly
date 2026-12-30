# pxwalk11-fix1: repair of check round 1

Status: finished
Ran as: model sonnet, effort medium (as the brief set them).
Start: the pxwalk11 branch at `510418bc6` with `origin/main` (`31dbdfcc9`) merged in. One clash, in `docs/OPEN-ITEMS.md`: both sides kept. The round 1 check is copied to `.review/pxwalk11-r1.md`.

## What changed

| Finding | What was done |
| --- | --- |
| 1, major | On Home safe each later choice names the time it sets, as the first choice does. |
| 2, major (main had it too) | "Not yet" before the first check asks again 30 minutes later and keeps the alerts of the first check and the one after it. The page asks again between that alert and the first check, and no longer says "You didn't answer" before the first check has come. "Not yet" at or after the first check works as before. |
| 3, minor | A tap on the chosen time does nothing. |
| 4, minor | "The first check is now" is said for two minutes; after that the time is named. |
| 5, minor | Its row: the file is not one of this work's. |
| 6, minor | Mended: when only our team's notice fails to load, it has its own "Try again". |
| 7, minor | Its row. |

Two more, needed so that the page and the phone's alerts say the same:

- "We'll ask again in 30 minutes." goes away when the check is switched off or another time is chosen.
- Alerts are set one change at a time, so a slow one can't set an alert after "I'm home".

"Not yet" also takes the time of the tap, not of the last redraw (up to 30 seconds old).

Files: `HomeSafe.tsx`, `logic/homeSafe.ts`, `activity/index.tsx`, the night `README.md`, `logic.test.ts`, `screens.test.tsx`, `pb7.test.tsx`, `docs/OPEN-ITEMS.md`. `Night.tsx`, `SquareUp.tsx` and its data files are not touched. No sum and no rule on who confirms has changed.

## Changed words

| Before | After |
| --- | --- |
| "1 h later" | "1 h later ({time})", for example "1 h later (11pm)" |
| "2 h later" | "2 h later ({time})", for example "2 h later (Thu 12am)" |
| "The first check is now. We ask once more at {time}." (for 30 minutes) | the same for two minutes, then "The first check was at {time}. We ask once more at {time}." |
| none under our notice's error | a button, "Try again" |

## Tests

Whole phone app, once, nothing beside it, on the final source:

```
 Test Files  194 passed (194)
      Tests  3102 passed | 2 skipped (3104)
```

Types (`pnpm run typecheck`): exit 0. Lint (`pnpm run lint`): exit 0. The shared packages were built first.

The night and activity folders on their own, before that: `Test Files  10 passed (10)`, `Tests  259 passed (259)`.

Each change taken out on its own (screens, logic and activity tests, 175):

```
choices without their time          Tests  3 failed | 172 passed (175)
early "Not yet" drops the alerts    Tests  3 failed | 172 passed (175)
early "Not yet" in the page's state Tests  1 failed | 174 passed (175)
chosen time starts again            Tests  1 failed | 174 passed (175)
"is now" for 30 minutes             Tests  1 failed | 174 passed (175)
note stays after switching off      Tests  1 failed | 174 passed (175)
note stays after another time       Tests  1 failed | 174 passed (175)
alerts not one at a time            Tests  1 failed | 174 passed (175)
"Not yet" with the redraw's time    Tests  3 failed | 172 passed (175)
no button under our notice          Tests  1 failed | 174 passed (175)
```

Only tests new in this repair went red. No older test was changed or removed. No test is running any more.

## Done when

- Findings 1 to 4 closed with tests: yes.
- Every changed word and the counts are here: yes.
- Pushed: yes.
- No test runs any more: yes.

## Known limits

- Not run: a browser walk or a width check of the longer choices (they wrap), a real phone and its alerts, a screen reader, the phone app's database tests, other packages' tests.
- Seen, not changed: with the check never switched on, "Not yet" after the night switches it on and the line then reads "The first check was at {time}", the time of the tap.

## What is left

- The two rows for findings 5 and 7, and the two Night card rows from before.
- The branch is the one the session was assigned. Its name does not follow the repository's branch naming rule, so land the commits under another name.
- `STATUS.md` was not changed: it is outside this work's files.
- `origin/main` moved to `d9959bbac` during this work. It changes nothing in the phone app or the shared packages, and a trial merge shows no clash.
