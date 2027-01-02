# pxU2, round 3, the last: the phone's night page and Home safe page

Reviewed commit: `87076bafd` on the pxU2-fix2 branch. The change alone: against `bc79aedbf`. Ways to help: against today's `origin/main`, `d05640136`.
Checker: a session that did not write it. Report only. Made-up people and places.
This repository is public. A safety fault that is open stands here by page and severity only. The detail is with the owner.

Blockers: 0
Majors: 1 (new with this piece)
Minors: 8 (6 in what this change touches, 1 on main too, 1 about the join)

The one rule about where the ways to help stand holds, by my own measuring. All five majors of round 2 are closed. The one major left is a press on the night page. A fix of a few lines was tried in a scratch copy and it works.

## Majors

1. **Night page. Safety, major. New with pxU2.** `apps/mobile/src/features/night/screens/Night.tsx`. The detail is with the owner. On main the same page has presses that go wrong in a worse way, and this change closes those. Fix tried: the wrong presses are gone in all 25 cases, and the 61 tests of `waysToHelp.test.tsx` stay green. No test holds it yet.

## Minors

In what this change touches:

2. **Night page before the start. Minor.** The detail is with the owner. The hand-over says that nothing is lower than on main. That is so from the start on. Before the start it is not so for every plan.
3. **Night page with no answer and no copy, double letters. Minor.** The detail is with the owner.
4. **Night page, double letters, a late answer. Minor.** The detail is with the owner. The fix of number 1 does not close it.
5. **Night page when somebody is there before the start. Minor.** The detail is with the owner.
6. **Home safe page at 320 with double letters. Minor.** The detail is with the owner.
7. **Plan page with a slow answer, an old copy on the phone. Minor.** `apps/mobile/src/features/plan/data/useSavedNight.ts`. The detail is with the owner.

On main too, in a place this change does not alter:

8. **Home safe page of a plan that was called off. Minor, main too.** A sentence that is not so. The detail is with the owner.

About the join:

9. **The branch does not join with today's main.** Seven files conflict: `apps/mobile/scripts/store-shots/config.mjs`, `night/screens/SquareUp.tsx`, `night/ui/parts.tsx`, `plan/ui/parts.tsx`, `docs/OPEN-ITEMS.md`, `packages/ui-native/src/components/Huddle.tsx` and one snapshot file. In `night/ui/parts.tsx` this branch's `NightFrame` and its waiting part must stay whole; main only changed the error card there. Run the night's tests again after the join.

## Round 2, each major

| Finding | Closed? | How it was tried |
|---|---|---|
| 1 and 4, night page | Yes | Measured, 25 moments |
| 2, called off | Yes | Measured, 4 moments |
| 3, Home safe | Yes | Measured, 25 moments |
| 5, slow or missing answers | Yes, but see 7 | Seen, each answer slow and failing, with and without a copy |

## The questions asked

1. **Is any way to help lower than on main, or gone?** No, from the start to 6am, after "I'm home" and called off.
   - Measured: 25 moments, organiser with and without a contact, friend with one, 320, 393 and 430, normal and double letters. 900 measurements for each of the two builds, no page error.
   - From the start on: 6,108 pairs. None lower. "Call" is gone in one case only: a place with no phone number. On main that button is grey there. Here a WhatsApp button stands in its place, which works.
   - Both emergency numbers end at 156 with normal letters, and at 302 or higher up with double.
   - Before the start: see 2.
2. **Slow, failed, coming back.** 348 of 360 loads. The other 12 were a called-off plan with a copy, and the phone keeps no copy of one.
   - The way to Home safe, and the numbers on Home safe, were there in every drawing from the first one on.
   - No press came to a button that tells the crew something. On main it did.
   - One button takes another's place: 1, and in small ways 3, 4 and 6.
3. **Does the plan page lead to the night whenever the plan is on?** Yes, and the result too: 9 of 9 moments from its day on, and with a slow or failed answer when the copy is there. With no answer, no copy and no tapped row, neither page knows the plan, so there is no button. Main is the same. See also 7.
4. **Who is told what, and when?** As before. The files that tell the crew, keep what was not told and hold the sentences have no change. No server, database or contract change.
5. **Are the new tests red without their change?** Yes: 64 red and 26 green on `bc79aedbf`, as the hand-over says. The green ones are 25 older tests and one guard.

"I'm home" on Home safe stands lower than on main, as the hand-over says. The night page has the same button at the top.

Tests: pass

```
apps/mobile, src/features/night, at 87076bafd
  screens.test.tsx
 Test Files  1 passed (1)
      Tests  151 passed (151)
  waysToHelp.test.tsx
 Test Files  1 passed (1)
      Tests  61 passed (61)
  the other nine files
 Test Files  9 passed (9)
      Tests  173 passed | 47 skipped (220)
apps/mobile, src/features/plan, in four parts
 Test Files  8 passed (8)
      Tests  141 passed (141)
 Test Files  8 passed (8)
      Tests  388 passed (388)
 Test Files  7 passed (7)
      Tests  90 passed (90)
 Test Files  7 passed (7)
      Tests  123 passed | 2 skipped (125)
```

New tests on the old code `bc79aedbf`:

```
waysToHelp.test.tsx
      Tests  60 failed | 1 passed (61)
nightWay.test.tsx
      Tests  4 failed | 25 passed (29)
```

Not checked:
- A real phone, a simulator, and a phone's own large letters. Letters were doubled in the browser.
- The real server. A made-up one from the repository's own test fakes answered.
- The joined tree. Main was measured as it is today, and the branch as it stands.
- The whole app's tests, types and lint. The place and shared folders were not run.
- The booking page in the browser. Its tests ran.
- A page left open while the clock passes the start or 6am. Read in the code only.
- Dark. Slow and failing answers at 393 and 430 with double letters, except for number 1 (393) and number 3.

Verdict: may it land: **no**, by the rule of this check: number 1 is a new major. It is a few lines in one file, and the join has to be made by hand anyway, so both can be done in one go. As it stands the branch is still much safer than main. If the owner would rather land it at once and mend number 1 the same day, that is a sound choice, and it is the owner's.

## Rows for docs/OPEN-ITEMS.md

```
| pxU2-chk3, 30 Dec 2026, #1 | `apps/mobile/src/features/night/screens/Night.tsx` | Safety, new with pxU2. The detail is with the owner. Fix tried. Add a test. | before landing, major |
| pxU2-chk3, 30 Dec 2026, #2 | phone app, night page before the start | The night's ways to help. The detail is with the owner. | minor |
| pxU2-chk3, 30 Dec 2026, #3 | phone app, night page with double letters (two cases) | The night's ways to help. The detail is with the owner. | minor |
| pxU2-chk3, 30 Dec 2026, #4 | phone app, night page when somebody is there before the start | The night's ways to help. The detail is with the owner. | minor |
| pxU2-chk3, 30 Dec 2026, #5 | phone app, Home safe page with double letters | The night's ways to help. The detail is with the owner. | minor |
| pxU2-chk3, 30 Dec 2026, #6 | `apps/mobile/src/features/plan/data/useSavedNight.ts` | The night's ways to help. The detail is with the owner. | minor |
| pxU2-chk3, 30 Dec 2026, #7 | phone app, Home safe page of a plan that was called off | A sentence that is not so. The detail is with the owner. | minor, on main |
```
