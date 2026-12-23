# Review PFW3, round 1: web plans and the night, with Reduce Motion

Round: 1
Blockers: 0
Majors: 0
Minors: 6
Tests: pass

Reviewed: branch `motion-reduced-setting-x9t5dc` at `85677e144`, merged locally with `origin/main` at `6db5482518ddf77525162e9111a6a274790af713`. The merge was not pushed. Main had not moved when the checks ended.
**The merge is not clean.** Two files conflict and were resolved by hand (finding 1). Every result below is for that hand-made merge.
Reviewer: a session that did not write this code. Report only, nothing fixed. Made-up data only.

In short: the four fixes do what the hand-over says. With Reduce Motion on, nothing moves. The work agrees with the pvmot motion rules except in one place: "It's on" gets no fade (finding 2). It can land once the conflict is resolved as described below.

## Findings

1. **[minor, landing] `apps/web/src/consumer/plan/PlanHome.tsx:8`. The branch conflicts with main, and the easy way to resolve it breaks locked plans.**
   - Why: main (pf20) now loads the result part later and shows `LoadingState` meanwhile. The branch removes the `LoadingState` import. Git merges the import line by itself, without `LoadingState`, and marks only the lines further down.
   - Trigger: resolve only the marked lines. The type check then fails: `PlanHome.tsx(29,74): error TS2304: Cannot find name 'LoadingState'`. If that were missed, the plan page would fail when it loads.
   - Smallest fix: keep both sides of the marked block (the branch's `sawOpen` lines and main's longer preload line), and put `LoadingState` back in the import on line 8. `STATUS.md` also conflicts: keep both entries.

2. **[minor, new here] `apps/web/src/consumer/plan/plan-feel.css:6`. With Reduce Motion on, "It's on" appears at once instead of fading in.**
   - Why: `design/MOTION.md` says every move becomes a 150 ms fade. Since pvmot, a new animation needs its own Reduce Motion rule with `!important` to keep one. `.plw-settle` has none.
   - Trigger: Reduce Motion on, watch an open plan get locked. Measured in Chromium: the block is at full opacity on the first frame, while the tick inside it still fades in. So the two parts do not match.
   - Smallest fix (not tried): in `plan-feel.css`, add `@media (prefers-reduced-motion: reduce) { .p2 .plw-settle { animation: pl-fade var(--motion-duration-reduced) var(--motion-easing-standard) both !important; } }`. The hand-over's "no animation" line and any test wording should follow.

3. **[minor, new here] `apps/web/src/consumer/plan/usePlan.ts:31` and `PlanHome.tsx:91`. Going back to a plan can show an old answer without saying so.**
   - Trigger: open a plan, go back to the list, lose the connection (or the API fails), open the plan again. The kept plan shows with no notice. Measured with the API answering 503. The Plans list says "These may be out of date" in the same case.
   - On main this showed an error page with a retry. Main is also silent when a refresh fails on a plan that is already open, but there the answer was read on that visit. A kept one can be as old as the tab.
   - Why minor: it tries again every 15 seconds, and the memory goes with a reload. Being removed from the plan is handled: it says "We can't find that plan".
   - Smallest fix: show the list's notice on the plan page when a re-read fails.

4. **[minor, new here] `apps/web/src/consumer/plan/PlansList.tsx:108`. "Got a code?" is hidden until the list of plans answers.**
   - Trigger: a slow or hanging line. After 3 seconds with no answer the card was still hidden. Main shows it at once. If the list never answers, a code cannot be typed on this page. A failed answer does show it.
   - Why it was done: the card used to be pushed down when the list landed (shift 0.088 on main, 0 now).
   - Smallest fix: show the card after about 2 seconds even if the list is still on its way.

5. **[minor, new here] `apps/web/src/consumer/plan/lastAnswer.test.tsx:18`. The sign-out test may fail now and then on a busy machine.**
   - Seen once: "are kept while signed in and gone at a sign-out" failed while other checks ran beside it, in a run where only `Decided.tsx` had been changed, which this test does not use. It then passed 24 of 24, 6 of them sharing one core, and it passed in the full run.
   - Likely cause, by reading only: sign-out downloads the API client first, and the test waits for ten zero-length ticks, not for the result. `browserKeys.test.tsx` on main waits the same way.
   - Smallest fix: wait until the stored sign-in is gone (`vi.waitFor`).

6. **[minor, mostly already on main] The page weight is tight.** `/me` is at 299.8 KB of 300 on main and on this merge, so this branch adds nothing there. The plan page has 3.4 KB left and Plans 4.4 KB.
   - Trigger: almost any addition to `/me` or to the shared code fails `pnpm --filter @tonightly/web test`.
   - Smallest fix: none here. `/me` needs a trim of its own.

## Do the two agree?

The branch already contained pvmot when it was finished; its base is `41ff0ef42`. The conflict comes from pf20, not from pvmot. Read back in Chromium on the built merge, with each part held down:

| Part | Motion on | Reduce Motion on | `linear()` missing |
| --- | --- | --- | --- |
| Tick rows on a plan | shrinks to 0.97, dims to 0.85 | dims only, 150 ms | as motion on |
| "More options" on New plan | shrinks and dims | dims only, 150 ms | as motion on |
| The album's consent tick (a stand-in label on the night page) | box shrinks, label dims | dims only, 150 ms | as motion on |
| "It's on" | rises 24 px and fades in, 350 ms | no movement, **no fade** (finding 2) | moves on the plain curve |

`scripts/design/check-taste.mjs`: 144 hits, the same as main.

## The four fixes

| Fix | Checked |
| --- | --- |
| M4-08 press answer | True, see the table above |
| M6-12 going back | True. With the API silent, the list and the plan both show at once, with no skeleton. Emptied at sign-out and when the sign-in is refused; not shown to another person (by the tests and by reading) |
| M8-10 "Deciding" | True. The 1.2 s hold is gone. The settle shows only for someone who was watching |
| M9-11 jumping pages | True for the five pages measured below. The night, booking and square-up pages were not measured |

Layout shift on a slowed line, phone width, one run each:

| Page | Main | Merged |
| --- | --- | --- |
| Today | 0.210 | 0.011 |
| Plans | 0.088 | 0 |
| Plan, open | 0 | 0 |
| Plan, locked | 0 | 0 |
| New plan | 0 | 0 |

The new tests are real. Four faults were put in one at a time (memory not emptied at sign-out, the 1.2 s hold back, the settle for everyone, the press still shrinking under Reduce Motion) and each made its test fail. They read the CSS as text, so they do not notice finding 2.

## Tests, on the merge with `6db548251`

The branch changes one package, `apps/web`. The two packages behind the motion rules were run as well.

```
apps/web         Test Files  159 passed (159)   Tests  2495 passed (2495)
packages/ui-web  Test Files  31 passed (31)     Tests  1405 passed (1405)
packages/tokens  Test Files  3 passed (3)       Tests  22 passed (22)
apps/web first-screen: 63 pages, 0 over 300.0 KB. Budget kept.
```

Type check and lint of `apps/web`: clean.

| First screen | Main | Merged |
| --- | --- | --- |
| Plan page `/plans/[id]` | 295.5 KB | **296.6 KB** |
| Plans | 294.5 KB | 295.6 KB |
| New plan | 289.4 KB | 290.3 KB |
| Today | 240.5 KB | 241.2 KB |
| The night | 260.2 KB | 260.4 KB |
| Me (the biggest) | 299.8 KB | 299.8 KB |

## Not checked

- No real phone, no real Safari, no screen reader. The hand-over's list of real-phone checks still stands.
- The album tick on a real night with photos: only its style rules were read.
- The signed-in browser tests (`src/consumer/e2e`) need a database and were not run.

## For landing

- Resolve the conflict as in finding 1, then run the type check, the `apps/web` tests and the first-screen check again.
- The branch name has a vendor's name in it. Rename when landing (decision 146). The commits are clean.
