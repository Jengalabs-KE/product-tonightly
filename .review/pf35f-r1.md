Round: 1
Findings: 5
Blockers: 0
Majors: 1
Minors: 4
Tests: pass
Verdict: not ready. Fix finding 1 (one line and one test), then check again.

# pf35f: the line shown when a plan locks

Reviewed: the pf35f build branch at `895c87105`, merged locally with `origin/main` at `2331776c4` (clean, not pushed). `main` then moved to `3892a1512`. That merge is clean too, and the changed tests and type checks were run again on it.
Reviewer: a fresh session that did not build this.
"Shown" means I made it happen on the local merge with made-up data. "Read" means code only.

## The musts

| Must | Result |
|---|---|
| F7 closed: a full tie locked by hand no longer says "Wanjiru picks." | **Met for the words.** Shown in the API and in a real browser. The organiser is still not asked to choose (finding 2). |
| F9 closed: the decided card says why it won once | **Met.** Shown on web, guest page and phone, also for plans already stored. |
| A locked or tied plan says what really happened | **Not met in one case**, on web and phone (finding 1). All tied plans were right. |
| No one's private limits shown | **Met.** With one friend's budget cap ruling a place out, the result, the plan's message and the change line never gave a name, an amount or the kind of limit. The organiser, that friend and a third person all saw the same line. One phrase gives a weak hint (finding 3). |

## Findings

1. [major] `apps/api/src/modules/plans/loop.ts:566`, with `packages/huddle-engine/src/v2/plan.ts:398`. **The app says the organiser confirmed the place when nobody did.** The timer locks the plan and the line reads: "Nobody voted, so this is Plansy's best fit for the group. Wanjiru confirmed it." It is the reason on the decided card on web and phone, and the message in the plan's chat. Shown in two cases, both in a full vote:
   - The only friend who voted then drops out, and the voting time ends. Any ordinary plan can do this.
   - A plan that also asks "when?": a friend answers the time, nobody votes on a place, and the voting time ends.

   The cause: the engine adds "confirmed it" unless the lock reason is `default_pick`. In these two cases the reason is `deadline`. The fault was on `main` before this branch. I count it because it is what this task must close, and the branch fixed the same false sentence for Simple mode only. The hand-over says every way to lock has a test, but none covers a full vote where nobody voted.
   - Smallest fix: at line 566 pass the vote's own line, `lockedWhy(loop, { placeId: c.placeId, why: place.why }, null)`. I tried it: the timer's line loses the false sentence, a lock by hand still says "Wanjiru confirmed it.", and 51 tests in the three nearest files passed. Add tests for: nobody voted, by hand; nobody voted, by the timer; and the only voter dropped out, by the timer.

2. [minor] `tests/journey/faults.journey.ts:107` and `apps/web/src/consumer/plan/Decided.tsx:80`. **F7 had two halves, and one is still open.** The old case also said the organiser is never asked. `docs/product/04-group-decision.md:163` says that on a full tie the organiser picks. Today one tap locks "the leading place" without saying that places are tied, or which one it will be. The builder left this for Nilay, which is right, but the case is now named "fixed".
   - Smallest fix: keep the open half on the fault list until Nilay chooses.

3. [minor] `packages/huddle-engine/src/v2/decide.ts:268`, kept by the new words in `loop.ts`. **"The first option" can be the second one on the screen.** In Simple mode with no picks, a private limit had ruled out the place shown first. The line said "Nobody picked, so the first option, B, stands", with A shown above B. Shown, 6 times out of 6. It is untrue, and it hints that something ruled A out. It was on `main` before.
   - Smallest fix: in `lockedWhy`, store "Nobody picked, so B stands." instead.

4. [minor] `apps/api/src/modules/plans/loop.ts:339`. **After the lock, the API still sends the old line in a second field.** `plan.loop.result.reason` still says "Wanjiru picks.", and once the voting time has passed it says "Plansy flipped a coin", although Wanjiru locked it. Shown in the API. No screen shows it today: the phone and guest page use it only when the stored reasons are empty, and a lock always stores one.
   - Smallest fix: on a decided plan, send the stored line there, or nothing.

5. [minor] `apps/api/src/modules/plans/loop.ts:429` (`lockOnLeader`). **A lock by hand in the short gap before the timer runs is told as the timer's.** With a tie it says "no pick from Wanjiru, so Plansy flipped a coin". With no votes it leaves out that Wanjiru confirmed. Shown by moving the clock. The place is right, and the gap should be short.
   - Smallest fix: none needed now. Note it as a known limit.

## Also seen, not counted

- **The re-pick line.** Swapping the place after a lock says "Changed after a request." even when nobody asked. Shown through the API. I found no button in the web or phone app that does this on these plans (read). Fix it before such a button is added.
- **The journey's sign-up helper is broken on `main`.** The builder's note is right: unchanged, F7 and F9 both stop at "Create account" (`tests/journey/support/steps.ts:11`). With their one-line edit, not committed, the whole journey passes. `main` needs that edit, or no journey case that signs up can run.
- **Branch names.** This branch and the reviewed one name the AI vendor (decision 146). Rename or cherry-pick when landing.

## What was right

- The place that wins never changes; only the words do.
- A co-organiser who locks is named, not the organiser.
- The timer's coin flip still says so, and Simple mode's no-picks line no longer claims a confirmation when the timer locks.
- The time's own line ("The 20:30 slot won.") still shows beside the reason.
- Six tied places with very long names still lock (the line was 1,146 letters; the limit is 2,000).
- The new tests do their job: with `main`'s code put back, 4 of the 11 API tests and 2 of the 3 web tests fail.

## Tests run

Local PostgreSQL 17 (Supabase in Docker), all migrations. Only changed files and those beside them, as the repository asks. The full suite was not run.

On the merge with `2331776c4`:

```
API: plans-lock-line, plans-lifecycle, plans-timers, plans-seats-hidden-votes
 Test Files  4 passed (4)
      Tests  65 passed (65)
API: plans-slots, plans-repick-asks, plans-i-decide, plans-card, all of test/scenarios
 Test Files  11 passed (11)
      Tests  118 passed | 10 expected fail (128)
Web: src/consumer/plan and app/(guest)
 Test Files  47 passed (47)
      Tests  822 passed (822)
Phone: src/features/plan
 Test Files  12 passed (12)
      Tests  158 passed | 2 skipped (160)
Journey, F7 and F9, as committed (helper broken on main)
  2 failed
Journey, all cases, with the temporary helper edit
  16 passed (1.3m)
```

"16 passed" includes the 7 known-fault cases that are expected to fail.

Again on the merge with `3892a1512`:

```
API: plans-lock-line
      Tests  11 passed (11)
Web: both why-once files
      Tests  4 passed (4)
Phone: screens
      Tests  28 passed (28)
```

Type checks on both merges: api, web, mobile and tests clean. Lint on the changed files: clean.

"Tests: pass" at the top means every changed test passes. The two journey cases need the helper edit above.

Not checked: a real phone. Phone results are from its screen tests.
