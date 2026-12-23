Round: 2 (check of the first fix)
Blockers: 0
Majors: 1
Minors: 3
Tests: fail

The round 1 major is closed. Round 1 minors 3 and 4 are closed. The fix broke one web test, and that is the new major.

1. [major, new, made by the fix] `apps/web/src/consumer/plan/_tests/__snapshots__/views.test.tsx.snap`, entry "each view draws in light > plan-error 1". The fix changed the web's offline words but not this stored picture of the plan page. It still expects "Your vote didn't save. Try again." So `views.test.tsx` fails every time (7 runs of 7), and the web app's test command fails with it. Main passes. The fix's hand-over ran only two web test files, so it did not see this. People using the app see the right words; only the test is wrong. Smallest fix: update that one entry. Tried locally and thrown away: one line changes, only the sentence "Your vote didn't save." goes, and all web tests then pass (`Tests  2237 passed (2237)`).
2. [minor, still open, Nilay's choice before landing] `apps/web/src/consumer/components/TodayRows.tsx:17`, `apps/mobile/src/features/tonight/today/model.ts:17` (round 1 finding 2). The match percentage is still shown here and removed on the pf20m branch, which has not landed. The two still conflict in the same four files. My advice is unchanged: show the reason only, until the number means something.
3. [minor, older than this work, same on main] `apps/web/app/(guest)/_components/plan/PlanHome.tsx:206`. The guest plan page says "You're offline. We can't reach the internet." for almost any failed first load, also when the internet works and our own server returned an error. The signed-in page tells the two apart (`apps/web/src/consumer/plan/PlanHome.tsx:92`). Found by reading the code, not run. Smallest fix: use the "network" words only for a network error, else the "broke" words.
4. [minor, older than this work, same on main] `apps/mobile/src/features/tonight/today/model.ts:21` (round 1 finding 5). Event cards on the phone's Today still show no day. The pf20m branch fixes it. Nothing to do here.

Verdict: one very small fix round, for finding 1 only. After it, run all web tests, not single files.

## What was checked

The cloud branch `pxlooks-date-formatting-fix-xt6xrs` at `ebb14ab13`, merged locally with `origin/main` at `ce05c6e89`. No conflict. The merge was not pushed.

## Round 1 findings

| Round 1 finding | State | How it was checked |
| --- | --- | --- |
| 1, major: untrue offline words on the web | Closed | Built app, light and dark, signed in, plan request cut off: "You're offline. We can't reach the internet. Try again." No word about a vote. Only the two plan pages show these words, both only when no plan has loaded. |
| 2, minor: match percentage | Open | Finding 2 above. |
| 3, minor: food-need chips | Closed | Built app, light and dark: all five chips have 14px side padding and 14px text. The chosen chip is clearly filled. |
| 4, minor: brand words | Closed | `brand/BRAND.md` gives the phone's and the web's words apart. Both match what the code says. |
| 5, minor: no day on phone event cards | Open | Finding 4 above. |

## Did the fix break anything else

- No other break found. The chip change reaches only the older kit's chips; the newer kit's chips use another class.
- The Me > Privacy switches still show their track when off, in light and dark.
- The new offline and button-reset tests fail on main's code (7 failed) and pass on the branch.
- The phone keeps its own words and was not changed by the fix. The phone app was not run on a device or simulator.

## Tests

- apps/web, all, on the merge, first run: `Test Files  2 failed | 142 passed (144)` `Tests  2 failed | 2235 passed (2237)`
- apps/web, all, on the merge, second run: `Test Files  1 failed | 143 passed (144)` `Tests  1 failed | 2236 passed (2237)`
- apps/web, all, on main: `Test Files  143 passed (143)` `Tests  2236 passed (2236)`
- packages/ui-web, all: `Test Files  19 passed (19)` `Tests  1359 passed (1359)`
- apps/mobile, `features/tonight` and `features/explore/hub`: `Test Files  5 passed (5)` `Tests  94 passed (94)`
- apps/mobile, all the rest: `Test Files  118 passed (118)` `Tests  1864 passed | 2 skipped (1866)`
- Type checks (`tsc --noEmit`): clean in ui-web, web and mobile. `eslint`: clean on the changed TypeScript files.
- First-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 297.9 KB.`

The second failure in the first web run is `apps/web/src/consumer/test/pf27fix.test.tsx` ("a refused refresh clears kept plans and opened links, and forgets the guest cookie"). It failed once, while other test suites ran beside it. It passed in the next three full runs (two of them with finding 1 fixed locally) and in five runs of its own file. The branch does not touch that code, so it is most likely an unsteady test. It was not seen to fail on main, and the cause was not looked for. Not counted as a finding.
