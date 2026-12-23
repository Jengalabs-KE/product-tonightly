Round: 2 (check of the first fix)
Blockers: 0
Majors: 2 (both new; the major from round 1 is closed)
Minors: 6 (4 open from round 1, 2 new)
Tests: pass
Verdict: the fix does its job, but two other lock lines are still untrue. Both were on `main` before this branch.

# pf35f: check of the first fix

Reviewed: `claude/pf35f-fix1-organizer-confirm-6id5p7` at `d4a5de3b7`, merged locally with `origin/main` at `8ff0ca1cf` (clean, not pushed). `main` then moved to `0b845c70b`. That merge is clean too, and the changed tests and type checks were run again on it.
Reviewer: a fresh session that built none of this.
"Shown" means I made it happen on the local merge with made-up data. "Read" means code only.

## The two questions

**Is the major from round 1 closed? Yes.** Shown.
- The only voter drops out, then the timer locks: the decided card on web says "Nobody voted, so this is Plansy's best fit for the group." Nothing about Wanjiru. The plan's chat message, shown through the API, is the same. The phone's result screen, given the same line, shows it as it is.
- Only the time was answered, then the timer locks: same line, with "The 19:30 slot won." beside it (API).
- A lock by hand still says who confirmed it: Wanjiru, or the co-organiser by name.
- The new tests catch the fault: with the old code put back, 2 of the 15 fail, the right two.

**Is any lock line now untrue? Yes, two (findings 1 and 2).** The fix did not cause either one, and landing it makes nothing worse. I count them as majors by round 1's own measure: the line tells the group something that did not happen, and making that line true is what this task is for.

## Majors

1. `apps/web/app/(guest)/_components/guest/GuestApp.tsx:344`. **The link page says "Wanjiru locked the plan." when the timer locked it.** Shown in a real browser, in the same plan as round 1's major: Wanjiru's own page is now right, and the page her friends open from the link still says she did it. The line is fixed text, so every plan the timer locks says it. It also names Wanjiru when a co-organiser locked (read). The build's hand-over says this page "gets no line at all"; it has this one.
   - Smallest fix: "Wanjiru's plan is decided." It is true however the plan locked. I tried it: all 328 guest page tests pass. No test covers this line, so add one.

2. `apps/api/src/modules/plans/loop.ts` (`lockedWhy`), with `packages/huddle-engine/src/v2/decide.ts:268` and `:415`. **The app says "Nobody voted" when everybody did.** It happens when every vote is on a place that is then ruled out by someone's limit. Shown two ways:
   - Three of three vote In on a bar. A fourth friend joins from the link and has not said they are 18. The plan locks on the other place: "Nobody voted, so this is Plansy's best fit for the group." The same plan's data also says "Your say counted: 1 place."
   - Two of two vote for a place, then one sets a private budget below its price. In the browser the page says "2 people have voted. Lock it now", and after the tap: "Nobody voted ... Wanjiru confirmed it." The place they chose is still listed below with "2 in".

   It happens by hand and by the timer. "Simply decide" does the same: "Nobody picked, so the first option, B, stands." The place chosen is right; only the words are wrong.
   - Smallest fix: in `lockedWhy`, when someone who is in did vote, say "No votes for a place that still fits everyone, so this is Plansy's best fit for the group." and "No picks for a place that still fits everyone, so B stands." I tried it: the lines come out right in all four cases, by hand and by the timer, and the API type check is clean. It names nobody and no kind of limit, and the app already says "doesn't fit everyone's needs" elsewhere.

## Minors

3. [open, round 1 finding 2] `tests/journey/faults.journey.ts:119`. On a full tie the organiser is still not asked which place, and the case is named "fixed". This is Nilay's choice (A or B in `.handover/pf35f.md`).
4. [open, round 1 finding 3] "The first option, B" can be the second one on the screen. Shown again. The fix for finding 2 can close it; two tests hold the old words and need the new ones.
5. [open, round 1 finding 4] `loop.ts:339`. After the lock, the API still sends the old line in a second field: "Wanjiru is asked to confirm." Shown again. No screen shows it today.
6. [open, round 1 finding 5] A lock by hand after the voting time, before the timer has run, can leave out that Wanjiru confirmed. Shown again. Nothing false is said in that case. Fine as a known limit.
7. [new] `apps/mobile/src/features/plan/screens/Result.tsx:61`. When a co-organiser locks, the phone says "Locked by the organiser" above the new line "Baraka locked it on A." Shown on the phone's result screen in a test. Smallest fix: "Locked by hand".
8. [new] `packages/huddle-engine/src/v2/decide.ts:295`. In "Simply decide", when picks and fit are both equal, list order decides, but the line says "A fits the group a little better." Shown in the decision rules alone. The build's hand-over names it as a known limit; it is still an untrue lock line. Smallest fix: when the fit is equal, say "A tie, 1 each, so Plansy took A."

## Also seen, not counted

- Plans the timer locked before this fix keep the old sentence. The hand-over says so.
- **The journey's sign-up helper is still broken on `main`** (`tests/journey/support/steps.ts:11`). Both earlier hand-overs reported it. As committed, F7 and F9 stop at "Create account". The edit: `page.getByRole("link", { name: "Create account" }).first().click()`.
- **The type check of `tests` fails on the newest `main`, without this branch.** It has 5 errors since `55b1cafbd` (pxagent), in `services/agents/src/live/config.ts` and `model/config.ts`. It is clean on the merge with `8ff0ca1cf`.
- `scripts/db-start.sh` stops on a machine that has never had the network: it takes the missing network for a wrong one and tries to remove it. I made the network by hand.
- The branch name and its merge commit `a2b98b664` name the AI vendor (decision 146). Cherry-pick or reword when landing.

## Tests run

Local PostgreSQL (Supabase in Docker), all migrations. Only the changed files and those beside them, as the repository asks. The full suite was not run.

On the merge with `8ff0ca1cf`:

```
API: plans-lock-line, plans-lifecycle
 Test Files  2 passed (2)
      Tests  37 passed (37)
API: plans-timers, plans-seats-hidden-votes, plans-slots, plans-repick-asks, plans-i-decide, plans-card
 Test Files  6 passed (6)
      Tests  116 passed (116)
API: all of test/scenarios
 Test Files  7 passed (7)
      Tests  34 passed | 10 expected fail (44)
Web: src/consumer/plan and app/(guest)
 Test Files  50 passed (50)
      Tests  854 passed (854)
Phone: src/features/plan
 Test Files  12 passed (12)
      Tests  158 passed | 2 skipped (160)
Journey, fault cases, as committed (helper broken on main)
  9 failed
  1 passed (2.1m)
Journey, all 16 cases, with the helper edit (not committed)
  16 passed (1.3m)
```

The 16 include 7 known-fault cases that are expected to fail. That run also held my two temporary cases, which failed on a mistake in my own script; put right and run alone: `2 passed (10.9s)`.

Type checks: api, web, mobile and tests clean. Lint on the changed files: clean.

Again on the merge with `0b845c70b`:

```
API: plans-lock-line
      Tests  15 passed (15)
Web: both why-once files
      Tests  4 passed (4)
Phone: screens
      Tests  28 passed (28)
```

Type checks: api, web and mobile clean. `tests` fails, as it does on `main` alone (see above).

"Tests: pass" at the top means every test this branch changed passes; the two journey cases need the helper edit.

Not checked: a real phone. Phone results are from its screen tests.
