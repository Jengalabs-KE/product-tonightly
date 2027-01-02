# pxU2, round 4, the last: the phone's night page after pxU2-fix3, and its join with main

Reviewed commit: `0169544c8` on the pxU2-fix3 branch. The change alone: against `87076bafd`. Ways to help and the join: against `origin/main`, `14a90f3ab`.
Checker: a session that did not write it. Report only. Made-up people and places.
This repository is public. A safety fault that is open stands here by page and severity only. The detail is with the owner.

Blockers: 0
Majors: 6 (none of them is new with pxU2-fix3; two of them last longer than before it)
Minors: 4

The major of round 3 is closed: in its own moments I find no wrong press. But the title of the piece, "no press opens something else", is not so yet. The browser check that came with the change looks at the middle of each way to help, in a window 3200 high. Mine looks at five points of every button, and also at the real height of a phone. It finds six things that the first one cannot see.

## Majors

By the rule of this check each of these counts as a major. They stand in order of weight.

1. **Home safe page. Safety, major.** Also on `87076bafd`. On main other presses go wrong in the same moment. This is the one that matters most.
2. **Home safe page. Safety, major.** Also on `87076bafd`, and of the same kind on main. Since this change it starts sooner.
3. **Home safe page. Safety, major.** Also on `87076bafd`, and in part on main. Since this change it starts sooner.
4. **Night page. Safety, major.** Also on `87076bafd`. On main it is worse.
5. **Night page. Safety, major.** Also on `87076bafd`. Not on main: it is new with pxU2 as a whole.
6. **Night page. Safety, major: a way to help that stands lower than on main, in one state.** Also on `87076bafd`. The way to Home safe, the rides home and "Share my trip" stand far higher than on main in that same state.

Numbers 1 to 5 were tried again with real touches in the browser, not only measured.

## Minors

In what this change touches:

7. **`STATUS.md` and `.handover/pxU2-fix3.md`: two sentences are not so.** "No press on the phone's night page opens something else" and "None lower than on main". They are not in the app. Change them when 1 to 6 are mended.
8. **`apps/mobile/src/features/night/e2e/aim.mjs`.** It looks only at the middle of a way, and only in a very high window. Add the sides, a real window that is scrolled to its end, and the moments of 1 to 6.

On main too, and no way to help:

9. **Home safe page, when the plan stops being open to this person.** A button that is no way to help takes the place of another one.
10. **Night page before the start, and under the line "You're offline".** Buttons that are no way to help take each other's place. The choice of the travel time is one of them: a press can choose another time.

## The questions asked

1. **The major by its own triggers, and every other part that can grow.** 51 moments: the 26 of the change and 25 of my own. 320, 393 and 430, normal and double letters. Presses each 100 ms from 100 to 900 ms, at five points of every button.
   - The major of round 3: closed. 0 wrong presses on a way to help in its moments.
   - Is a way held back that has not moved? No, never: 0 in all runs.
   - Is a way held longer than a second? No. The longest was 1.15 seconds after its last move; the part over the second is the time of a few drawings.
   - At 393 and 430 with normal letters nothing moves when an "I'm home safe" did not go: 0 points, measured.
   - Wrong presses that are left: 1 to 5, 9 and 10.
2. **The ways to help.** 88 moments from a day before the start to the morning after, called off, no answer with and without a copy, not sent, and no internet. 3,120 pairs against main. None is gone. 3,111 stand as high or higher. 9 stand lower, all in the one state of number 6.
3. **The join.** Clean. Nothing of pxU4's look and nothing of this piece is lost. See the table.
4. **Minors 2 to 8 of round 3.**

| Minor of round 3 | State | How |
|---|---|---|
| 2, before the start | Closed | Measured against main |
| 3, no answer and no copy | Closed | 0 wrong presses |
| 4, a late answer | Closed | 0 wrong presses |
| 5, somebody is there before the start | Nothing wrong found | The moment was run; its own detail was not given to this session. Keep the row |
| 6, Home safe | Closed for the rides. What is left is number 2 above | Measured |
| 7, plan page with an old copy | Closed | By its test, red without the change |
| 8, a plan that was called off | Closed | By its test, red without the change |

5. **The new tests are red without their change.** 10 red and 2 green, as the hand-over says. The two green ones are the guards it names. The 4 of `useHeld.test.tsx` test a new file and cannot run without it.

## The join, file by file

| File | Result |
|---|---|
| `apps/mobile/scripts/store-shots/config.mjs` | Main's, whole. This branch's one word was on main already |
| `night/screens/SquareUp.tsx` | Main's error card, this branch's button |
| `night/ui/parts.tsx` | This branch's `NightFrame` and waiting part, whole. Main's error card where a page still has one |
| `plan/ui/parts.tsx` | Main's `PageError` with a title added; this branch's header, tag and empty page |
| `packages/ui-native/src/components/Huddle.tsx` | Main's, whole: the newer look of the same change |
| `packages/ui-native/test/__snapshots__/snapshots.test.tsx.snap` | Main's, whole. The kit's tests pass |
| `docs/OPEN-ITEMS.md` | All rows of both sides. Two rows were written anew, both rightly |

No mark of a conflict is left. The older tests that changed follow main's look; none got weaker. The types of the joined phone app are clean.

Tests: pass

```
apps/mobile: src/features/night, src/features/plan, src/ui, src/shell
 Test Files  82 passed (82)
      Tests  1802 passed | 49 skipped (1851)
apps/mobile: src/features/place, src/features/event
 Test Files  10 passed (10)
      Tests  100 passed (100)
packages/ui-native
 Test Files  35 passed (35)
      Tests  1443 passed (1443)
```

The new tests of `waysToHelp.test.tsx` on the code right after the join, without the change:

```
 Test Files  1 failed (1)
      Tests  10 failed | 2 passed | 61 skipped (73)
```

My browser check on `0169544c8`, all 51 moments:

```
472590 presses after 1859 changes; 0 on a way that did not move got no answer; 2 scenes failed; 12 looks came too late to count
```

It also counted 6,866 points where something else would open. Most of them are not findings: my own scrolling in two moments, and going to another page. Those were taken out in the later runs. What is left is 1 to 5, 9 and 10. The 2 failed scenes were mine (a button out of sight); the same moment ran at the real height of a phone with 0 failed.

Not checked:
- A real phone or a simulator, and a phone's own large letters. Number 1 has to be seen on one: a phone may move a page that got shorter in another way than the browser.
- The real server. The repository's own made-up one answered.
- The rest of the phone app's tests, lint, and the types of ui-native alone.
- The author's own browser check was not run whole. Its 26 moments ran in mine.
- Number 3 at the height of a real phone, and dark.
- Main for the moments that need a button main does not have.

Verdict: may it land: **no**, by the rule of this check: majors are left. None of them is new with pxU2-fix3, and the branch is much safer than main: on main far more presses go wrong on the same two pages. If the owner would rather land it now and mend number 1 first thing after, that is a sound choice, and it is the owner's. Number 1 should not wait long.

## Rows for docs/OPEN-ITEMS.md

```
| pxU2-chk4, 1 Jan 2027, #1 | `apps/mobile/src/features/night/screens/HomeSafe.tsx` | Safety. The detail is with the owner. Add a test, and see it on a real phone. | before landing, major; first |
| pxU2-chk4, 1 Jan 2027, #2 | `apps/mobile/src/features/night/screens/HomeSafe.tsx` | Safety. The detail is with the owner. Add a test. | before landing, major |
| pxU2-chk4, 1 Jan 2027, #3 | `apps/mobile/src/features/night/screens/HomeSafe.tsx` | Safety. The detail is with the owner. Add a test. | before landing, major |
| pxU2-chk4, 1 Jan 2027, #4 | `apps/mobile/src/features/night/screens/Night.tsx` | Safety. The detail is with the owner. Add a test. | before landing, major, on main |
| pxU2-chk4, 1 Jan 2027, #5 | `apps/mobile/src/features/night/screens/Night.tsx` | Safety. The detail is with the owner. Add a test. | before landing, major |
| pxU2-chk4, 1 Jan 2027, #6 | `apps/mobile/src/features/night/screens/Night.tsx` | The night's ways to help: one state stands lower than on main. The detail is with the owner. | before landing, major |
| pxU2-chk4, 1 Jan 2027, #7 | `STATUS.md`, `.handover/pxU2-fix3.md` | Two sentences are not so yet: "no press opens something else" and "none lower than on main". Change them with #1 to #6. | minor |
| pxU2-chk4, 1 Jan 2027, #8 | `apps/mobile/src/features/night/e2e/aim.mjs` | The browser check looks only at the middle of a way and in a very high window. Add the sides, a real window scrolled to its end, and the moments of #1 to #6. | minor |
| pxU2-chk4, 1 Jan 2027, #9 | phone app, Home safe page when the plan stops being open to this person | A button that is no way to help takes the place of another. | minor, on main |
| pxU2-chk4, 1 Jan 2027, #10 | `apps/mobile/src/features/night/screens/Night.tsx` | Buttons that are no way to help take each other's place, before the start and under "You're offline". The choice of the travel time is one. | minor, on main |
```
