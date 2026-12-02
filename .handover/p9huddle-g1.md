Status: finished
Model and effort I ran as: opus (Opus 5.5), medium

What I did: Built huddle engine v2 to the G0 spec (`04` of 2 Dec, plan/12 1.0 to 1.9) in `packages/huddle-engine/src/v2/`, exported as `v2`: one K-table (K1 to K24), Simple mode, the open vote with In / Maybe / Pass, the guard and every tie step, Can't with keep/remove and the floor of 2, shapes A to D and slots, lock prompts (no automatic lock), Just pick, decline → runner-up, re-pick asks, quick re-pick, helper, head count. Every decision returns a `why` (code, counts, one line).
v1 is left as it is, because `apps/api`, `services/whatsapp` and `packages/fixtures` still import it. G3 moves them over. One additive v1 change: the `standInVote` config flag (default true, so v1 behaves the same). `V2_FIT_CONFIG` turns stand-in votes off for the v2 fit score.

Files changed:
- packages/huddle-engine/src/v2/ktable.ts, types.ts, decide.ts, plan.ts, repick.ts, index.ts (new)
- packages/huddle-engine/src/index.ts (adds `export * as v2`)
- packages/huddle-engine/src/config.ts, src/scoring.ts (the `standInVote` flag, default keeps v1)
- packages/huddle-engine/test/v2/helpers.ts, ktable.test.ts, simple.test.ts, open.test.ts, plan.test.ts, repick.test.ts, why-and-timers.test.ts (new)
- packages/huddle-engine/README.md (v2 section, test count)
- .handover/p9huddle-g1.md

Tests run and result:
- `pnpm install --frozen-lockfile`: pass. Packages installed; pnpm reported only "Ignored build scripts: esbuild, sharp" (the normal approve-builds notice).
- `pnpm --filter ./packages/huddle-engine typecheck` (through the heavy gate): pass. `$ tsc --noEmit`, no errors, exit 0.
- `pnpm --filter ./packages/huddle-engine test` (through the heavy gate): pass.
  ```
   Test Files  14 passed (14)
        Tests  169 passed (169)
  ```
  That is 98 v1 tests, unchanged and all green, plus 71 new v2 tests.
- `pnpm --filter ./packages/huddle-engine lint`: pass (`$ eslint .`, no findings).
- `pnpm --filter ./packages/huddle-engine build`: pass (dist/v2 written; dist is git-ignored).
- Not run: the turbo run of dependents (api, whatsapp, fixtures). The change is additive and v1 defaults are unchanged, so they should be unaffected, but this was not run.

Self-check against the brief:
- **Simple mode picks from three options with one tap, with the fallback when nobody votes.** `test/v2/simple.test.ts`:
  - "one tap is the RSVP and the pick; the option with most picks wins"
  - "fallback when nobody picks: the first option stands and the organiser is asked"
  - "fallback locks at K2 on the first option, reason default_pick ..."
  - Also covered: a tie goes to the organiser's pick, then the fit score; no Pass, Can't or suggestion is accepted (`canAct`); "Let Tilly pick" gives a locked shape D with "Plansy's pick, confirmed by X."
- **In / Maybe / Pass counts follow the spec's weights and tie rules, one test per tie case.** `test/v2/open.test.ts`:
  - step 2: most In
  - step 3: fewest Pass
  - step 4: most Maybe
  - "Maybe never outweighs an In"
  - step 5: shorter trip, and skipped with fewer than 2 start areas
  - step 6: fit score
  - step 7: the organiser is asked before K2; a seeded coin flip at K2 gives the same result whatever the input order
  - the guard
  - a Maybe is not a pass under the guard; the guard lifts when no other place is in
  - a stored Love counts as In; silence changes no count; latest vote wins
  - Fit-score weights (In 0.8, Maybe 0.55, Pass 0, Love counts as In, no stand-in vote): `V2_FIT_CONFIG` plus the `standInVote` flag in v1 scoring.
- **Re-pick after a decline picks the runner-up and says why.** `test/v2/repick.test.ts`, "the venue says no: the next place that passed step 1, whatever its score". The line is "Place A said no. Next up is the runner-up, Place B (1 In)." There is a Simple mode version too. Also tested:
  - re-pick asks: eligibility, false after K16 with and without a confirmed table
  - quick re-pick: a tie keeps the current place, ends at K18, once per plan
  - helper: only reachable members
- **Every pick carries a non-empty why.** `test/v2/why-and-timers.test.ts`:
  - a fast-check property over 300 random plans: open vote, Simple mode, decline and quick re-pick all return a non-empty line, and a limit-breaking place never wins
  - `decidePlan` gives a why on every shape × mode
- **No timer number is hard-coded outside the K-table.** The test "src/v2 files other than ktable.ts hold no time values" scans the source for time patterns and passes. Manual grep, pasted:
  ```
  $ grep -nE '\b[0-9]+ *\* *60\b|\b(MINUTE|HOUR|DAY)\b|\b[0-9]{4,}\b' src/v2/*.ts | grep -v '^src/v2/ktable.ts'
  src/v2/types.ts:3: * (G0, 2 Dec 2026) and `plan/12` sections 1.0 to 1.9.
  ```
  The one hit is the year in a doc comment. All 38 MINUTE/HOUR uses are in ktable.ts. The plan/12 1.6 worked example (made 1pm, 4pm and 6:30pm, for an 8pm table) is a fixture, and every cell matches (`test/v2/ktable.test.ts`).
- **The hand-over says `Status: finished` and is committed.** Yes. This is a server session, so it is committed on `oracle/p9huddle-g1-a1` and not pushed, as the brief says.

Known limits:
- The API, the WhatsApp service and the fixtures still use v1. G3 switches them to `v2`.
- The fit score is an input on each option (`Option.fit`, plus `breaksLimit` for step 1). The caller computes it with v1 `scorePlace` + `V2_FIT_CONFIG` and v1 `checkPlace`. v2 does not call them itself.
- Not built in v2:
  - the 1.5 suggestion limits (1 per person, a list of 6 with replacement of the lowest Tilly pick, concierge at most 2, K3 close). v1 `pitches.ts` still has the old limits.
  - the hold guards of 2.3, and "move to another day"
  - the "one limit is hiding more than half the places" note
  - the late joiner's list re-check
  - grouping asks made within 15 minutes of each other
- Choices where the spec is silent are listed in the README v2 section (8 items):
  - Simple mode's final tie goes to the option shown first.
  - The guard lifts when every place left is guarded.
  - A quick re-pick tie that does not include the current place goes on through the open-vote steps.
  - The 20-minute K1 floor applies to every case.
- Slot lines show local HH:MM from `utcOffsetMin`. They are not localised wording.

What is left or risky:
- The v1 `standInVote` flag touches `src/scoring.ts`. The default keeps v1 exactly as it was (all 98 v1 tests pass), but the dependents' tests were not run.
- plan/12 still says "In and Pass" in 1.0, 1.4, 1.5, 1.8 and 1.9. I built from `04` and decision 17, as plan/12 section 11 (GD-16a) says to.
- The G0 spec branch `oracle/p7spec` is still in review. If K values change there, only `ktable.ts` and its fixture change.

## Founder said
nothing
