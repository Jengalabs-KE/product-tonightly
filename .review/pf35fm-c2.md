Round: 2
Blockers: 0
Majors: 0
Minors: 9 (6 open since round 1, 3 newly found; none makes `main` worse)
Tests: pass (two module tests fail, and both fail the same way on `main` alone)
Verdict: ready to land. The major is closed by every route in round 1, and by seven more I tried.

# pf35fm, round 2: check of the first fix

Checked: the fix branch (`pf35fm-fix1-sq2efc`) at `d0426b2f4`, merged locally with `origin/main` at `01bb0f4c5`. The merge is clean and was not pushed.
I first merged with `11a3e8cd5`. `main` then moved and changed when a plan locks, in the same file as this fix (`loop.ts`). So I merged again and ran everything again. All results below are from `01bb0f4c5` unless a line says otherwise.
Checker: a session that wrote none of this code. Report only, nothing fixed. Made-up data only, on a real database with all 139 migrations.
"Shown" means I made it happen through the API. "Read" means code only.

## Is the major closed?

Yes. The major was: the decided card and the plan's chat say "Nobody voted" or "Nobody picked" when people did. Each row was run twice, locked by hand and by the timer, on `main` and on the merge. The chat message and the card's line were the same every time.

| How the chosen place went | On `main` | With the fix |
|---|---|---|
| Turned down with "Not this one" (round 1) | "Nobody picked" | right |
| One place turned down, the picked one ruled out by a limit (round 1; the fix's own test) | "Nobody picked" | right |
| The friend who added it took it back (round 1) | "Nobody voted" | right |
| Same, and only a link guest had voted | "Nobody voted" | right |
| The place was taken off Plansy, full vote | "Nobody voted" | right |
| The place was taken off Plansy, "Simply decide" | "Nobody picked" | right |
| Swapped out of a full list (status set by hand in the database) | "Nobody voted" | right |
| The friend who added it left the plan | "Nobody voted" | right |
| Picks first, then the vote was opened, then a limit ruled the place out | "Nobody voted" | right |
| Locked, opened again, then a limit ruled the place out | "Nobody voted" | right |

"Right" means "No votes for a place still in the running, so this is Plansy's best fit for the group." or "No picks for a place still in the running, so B stands." A co-organiser who locks is named correctly.

## Did the fix break anything?

No.

- When nobody voted or picked, the line still says so. Same when a person took their own vote back.
- Votes on places that are gone still do not count. The winner and the counts come from the same votes as before.
- The new list of all votes stays on the server. No reply sends it (read).
- The line names nobody and no longer hints that a limit removed the place. That closes round 1's minor 4.
- The link page says "Wanjiru's plan is decided."
- The new tests do their job. Without the fix, 10 of the 26 lock-line tests fail and 1 of the 2 link-page tests fails (run on `11a3e8cd5`). With it, all pass.

## Minors

Newly found. The first two are the same on `main`.

1. `apps/api/src/modules/plans/loop.ts`, `resultOf`. **Before the lock, the suggestion card can still say "Nobody has picked yet" when people have.** Two friends pick A, the organiser turns it down, and the voting time ends. The organiser and the friends get: "A was turned down, so B, the next best, comes up. Nobody has picked yet, so the first option, B, stands." The API reply is shown; that web and phone draw it in "Simply decide" is read. The full vote sends "Nobody voted" too, but I found no screen that draws it.
   - Why minor: it is not the lock line, and it goes once people pick again or the plan locks. It is the same untrue claim, though, so it is the first one to fix.
   - Smallest fix: use the new wording in `resultOf` too. Not tried. It would also close minor 5.
2. `loop.ts`, `lockedWhy`. **"Nobody voted" still shows when the only people who voted are not "in" at the lock.** Shown two ways: they voted, then tapped "Maybe" under "Are you coming?" (a button on the web); or the plan was full and the voter was waiting for a seat.
   - Why minor: their votes do not count, and the earlier check accepted the same line for a voter who dropped out.
   - Smallest fix: leave out the "who is in" test when choosing the words. Not tried.
3. `loop.ts`, `lockedWhy`. **A place taken back and then added again loses its votes, and the new line is then not true.** Everyone votes for A, the friend takes A back and adds it again. The line says "No votes for a place still in the running", but A is in the running. `main` says "Nobody voted" here, which is no better. The lost votes are older than this fix.
   - Smallest fix: give the votes back when the same place returns, or say it once more in plain words. Not tried.

Open since round 1, not touched by this fix (its numbers in brackets):

4. [2] The phone says "Locked by the organiser" when a co-organiser locked. `apps/mobile/src/features/plan/screens/Result.tsx`. Read.
5. [5] After the lock the API still sends the line from before it in a second field. Shown again. No screen draws it when the result has its own line (read).
6. [3] "Fits the group a little better" when list order decided. Not run again.
7. [6] "The first option, B" can be the second one on the screen. Not run again.
8. [7] On a full tie the organiser is not asked which place. This waits for Nilay's choice, A or B in `.handover/pf35f.md`.
9. [8] A lock by hand after the voting time can leave out that Wanjiru confirmed. Not run again.

## Also seen, not counted

- If the only person who picked a place turns it down themselves, the line says "Nobody picked". Their pick is removed at that moment, so I read it as true.
- A place whose own name holds ", stands." comes out garbled in the new line. No real place is likely to have that.
- `docs/marketing/CONTENT-CALENDAR-2026-12-22.md:232` still quotes the old "locked the plan." words.
- **Landing:** the whole branch now merges cleanly with `main`. Some of its merge messages name an AI vendor (decision 146), so land it as one new commit.

## Tests run

API, whole package, in 3 parts, each on its own fresh database:

```
 Test Files  47 passed (47)
      Tests  575 passed | 1 expected fail (576)
 Test Files  47 passed (47)
      Tests  561 passed | 9 expected fail (570)
 Test Files  46 passed (46)
      Tests  635 passed (635)
```

API, the module runs with their own settings:

```
takes      143 passed (143)     freshness  20 passed (20)
editorial    6 passed (6)       seen       20 passed (20)
advisory    39 passed (39)      consents   31 passed (31)
offline     20 passed | 9 skipped (29)
ask          1 failed | 116 passed (117)
whatsapp     1 failed | 72 passed (73)
```

Web, whole package, and the first-screen check:

```
 Test Files  147 passed (147)
      Tests  2255 passed (2255)
First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.
ok   /plans/00000000-0000-4000-8000-000000000000: 295.3 KB of 300.0 KB
ok   /p/abcdefgh12: 275.1 KB of 300.0 KB
```

The plan page is 295.3 KB, so 4.7 KB is left.

Type checks: `api` and `web` clean. Lint on the four changed code and test files: clean.

My own tries (not committed): `40 passed (40)` on the merge and on `main`. They record the lines; I read them by eye.

**What failed, and why it is not this branch:**

- `ask/test/level1.test.ts`, "with every free host at its limit": fails the same way on `main` alone.
- `whatsapp/test/webhook.test.ts`, "stores each event once": fails the same way on `main` alone.
- `whatsapp/test/order-and-crash.test.ts`, one test: failed on the first merge and on `main` alone, passed on the second merge. Unsteady.
- `apps/web/src/consumer/test/pf27fix.test.tsx`, one test: failed in both whole runs on the first merge, passed on the second. Run alone, it failed in 1 of 6 runs on `main` and in 0 of 6 on the merge. Unsteady, and about signing out, not plans.

The `main` runs in this list were on `11a3e8cd5`.

Not checked: a real browser or phone, the journey tests, and the phone and shared `tests` packages, which this branch does not change.
