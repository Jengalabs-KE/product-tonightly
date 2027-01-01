# pxsteady1, short check of the repair, the last

Reviewed commit: `5e70109efc85dbaefa1d68366cd61cc80ca68544`, against `e56f8afda` and `origin/main` at `f0d22ad67` (which is in the branch); also joined on trial with the newer `origin/main` `16cf127c3` and `d05640136`
Blockers: 0
Majors: 0
Minors: 1 (for the landing, not for the code)

The two majors and the minor of round 2 are closed. The three places now give one turn, not up to 5 seconds. They are red where main is red, and green when nothing is late.

## Findings

| No. | Severity | Where | What | Smallest fix | Tried |
|---|---|---|---|---|---|
| 1 | minor | `docs/OPEN-ITEMS.md`, end of the table | Main moved during this check (`d05640136`, the phone's new look). Joining it gives one conflict, in this file only: both sides add rows at the same place. No code and no test clashes. | Keep both sides: main's 16 rows, then the 3 rows of this work. | the join: yes, with the code as it falls (below) |

## 1. The three places with their delays

Each change was made in memory for one run. A run counts only if it wrote down that its delay was applied; all did. "Main" is main's tree at `f0d22ad67`, "branch" is `5e70109ef`. The app's code is the same in both.

| Delay | Main | Branch | Where the branch fails |
|---|---|---|---|
| none | 81 passed | 81 passed | |
| search asks 300 ms late | 1 failed, "chips narrow results" | 1 failed, the same | `search/screen.test.tsx:70`, not asked |
| search answer drawn 300 ms late | 1 failed, "chips narrow results" | 1 failed, the same | `search/screen.test.tsx:72`, still "Searching…" |
| count of saves drawn 300 ms late | 1 failed, "Me without an account" (picture) | 2 failed: the same, and its tap targets | `onboarding/reskin.test.tsx:66`, still "…" |
| press heard 300 ms late, `plan/premiumFeel` | 5 failed | 5 failed, the same names | `listening.ts:11` |
| press heard 300 ms late, `night/album` | 1 failed | 1 failed, the same | `listening.ts:11` |
| the same delays, but 20 ms (search both, saves, album) | red, the same numbers | red, the same numbers | the same lines |
| every turn 100 ms late | 9 failed (search 1, onboarding 1, plan 5, album 2) | **81 passed** | |

- Each failure of the branch is at the line that names what is late. Main's failed later, on something else.
- The second failure with the late count is stricter than main, not weaker. The tap-target test goes through the same step.
- At 20 ms the branch is as strict as main. So nothing between one turn and 300 ms slips through.
- The numbers in `.handover/pxsteady1-fix2.md` are true. I got the same ones.

## 2. The join with main

- One clash, in `onboarding/__tests__/reskin.test.tsx`. Both sides were kept: main's stricter line for "Moved" (it waits for the words "Saves and plans now go with you") and the branch's block for "Me without an account".
- Lines that open a test or a group in the phone app: 3180 on main, 3180 on the branch, the same text. Skipped: 2 and 2.
- The 16 changed test files, run on main and on the join with `16cf127c3`: 343 tests each, the same names, all passed.
- No saved picture and no test setting differs from main.
- Against main, one check was replaced: `waitFor(one row)` in "chips narrow results" is now "asked", "answered", then the same "one row". It holds more. All other changes to tests add a wait or a check, or let the fetch count its reads.

## 3. Only tests changed

True. The repair commit `3225012c0` touches three files under `__tests__` and adds the round 2 report. The whole branch against main: files under `apps/mobile/src/**/__tests__`, the hand-overs, two reports and three rows in `docs/OPEN-ITEMS.md`. No app code, no package, no setting.

## 4. The newest main (`d05640136`)

It changes the search and Explore pages and two of the test files that this work changes (`explore/screens`, `me/tillyLate`). Both join by themselves, and main's new tests are all there: the lines that open a test are the same on main and on the join. On the joined copy:

- The 16 files: 345 passed (main has 2 tests more).
- The three places once more: red with each 300 ms delay, by the same names and numbers as above; 81 passed with every turn 100 ms late.

## Tests: pass

```
branch, the 4 files, no delay:        Test Files  4 passed (4)   Tests  81 passed (81)    exit 0
main, the 4 files, no delay:          Test Files  4 passed (4)   Tests  81 passed (81)    exit 0
branch, every turn 100 ms late:       search 16 passed (16)  onboarding 21 passed (21)  plan 30 passed (30)  album 14 passed (14)   exit 0
main, the 16 changed files:           Test Files  8 passed (8)   Tests  199 passed (199)  exit 0
                                      Test Files  8 passed (8)   Tests  144 passed (144)  exit 0
join with 16cf127c3, the 16 files:    Test Files  8 passed (8)   Tests  199 passed (199)  exit 0
                                      Test Files  8 passed (8)   Tests  144 passed (144)  exit 0
join with d05640136, the 16 files:    Test Files  8 passed (8)   Tests  201 passed (201)  exit 0
                                      Test Files  8 passed (8)   Tests  144 passed (144)  exit 0
join with d05640136, turns 100 ms late: search 16 passed (16)  onboarding 21 passed (21)  plan 30 passed (30)  album 14 passed (14)   exit 0
```

Types of the phone app: exit 0 on both joins. Lint on the 16 test files and the 3 helpers: exit 0 on both joins.

The first trial runs of this check were thrown away. The test tool keeps changed code on disk between runs, so some runs did not have their own delay. Every number here is from the second set, each run with a cache of its own.

Not checked:

- The whole phone app. The repair's own session ran it once at `5e70109ef` (3423 passed, 2 skipped). It has not run on a join with either newer main.
- The other waits of this work; round 2 did that. Main's own new tests in `explore/screens` with late turns.
- The 4 files many times in a row; the repair's session did it twenty times.
- A phone, a browser, database tests, other packages.

Verdict: may it land: **yes.** Keep both sides in `docs/OPEN-ITEMS.md`.
