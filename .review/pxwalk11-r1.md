# pxwalk11: the small findings of the phone night walk, check round 1 of 2

Reviewed commit: `510418bc6`, against `origin/main` at `31dbdfcc9` (common start `e3e7d0d6f`).
Blockers: 0
Majors: 1 from this work (finding 1), and 1 older one that `main` has too (finding 2)
Minors: 5 (2 from this work, 3 older)
Tests: pass
Verdict: may it land: **no, not until finding 1 is mended**. It is one line, tried here. Finding 2 is older and does not hold this work back.

The checker did not write the code. Made-up data only. Lines are those of `510418bc6`.

## 1. The table: all 7 findings of the walk

| # | The table says | On this code | Right? |
| --- | --- | --- | --- |
| 1, asks how a place was after "I didn't go" | still open, left with a row | The morning after, the night card shows "How was Ndizi Grill?". By reading, nothing there looks at the "I didn't go" answer. | yes |
| 2, called-off plan asks for the trip time | still open, left with a row | A called-off plan, five hours before: the question and its six choices show. | yes |
| 3, Plansy unreachable, plan not saved: "our side" | mended | All three night screens say Plansy can't be reached. "Try again" reads the plan once it answers. | yes |
| 4, no reason after "It hasn't arrived" | closed since `ff90cbe02` | The payer reads who says so and what to check first. That commit does change this screen. | yes |
| 5, "Tap their name" once all is settled | closed since `ff90cbe02` | The line is gone, and the line above says "Everyone is squared up." | yes |
| 6, Activity: "Try again" leaves the notice out | mended | Both come back, and both error lines go. | yes |
| 7, first check at a time already gone | mended | The check is now, with the second in 30 minutes. | yes, but see finding 1 |

Nothing is called closed that is not. No row is lost: the walk's one row became two, for 1 and 2. The reason given for leaving them is so: the held piece `a7d190229` changes `Night.tsx`, though not those two places.

The walk's three majors were not part of this task. By reading, today's code covers all three: the amount boxes stay, people who left keep their names, and an undone Take no longer counts. They were not walked again.

## 2. The changes

- **They do what they say, and nothing else.** Three source files, one line in a README, two test files, `docs/OPEN-ITEMS.md`.
- **Money:** `SquareUp.tsx` and its data files are not touched. No sum, no state of a payment and no rule on who may confirm has changed. The only change a person sees on Square up is the unreachable message, before any bill is shown.
- **320 wide, normal and 2 times text (the app's own limit):** no word runs over an edge or is cut off, on the three unreachable screens and seven states of Home safe.
- **Light and dark:** the new message and its button can be read in both (contrast 4.6 or better). The new line on Home safe uses the same style as the line it replaces. The drawing could not show the dark page behind it.
- **Screen reader (by roles and names in the page):** the message is one alert, and "Try again" is a button of its own after it. On Home safe the emergency numbers are still there.

## Findings

1. **[major, new] The choice "2 h later" can mean half an hour.** `apps/mobile/src/features/night/screens/HomeSafe.tsx:295-296`.
   - Trigger: the night ended at 10pm. At 11:30pm the person switches the check on. They read "The first check is now. We ask once more at Thu 12am." and, right below, one choice: "2 h later". Tapping it sets the check for midnight, 30 minutes away, not 1:30am.
   - Why: the choices count from the end of the night. This work takes away "When it ends (10pm)", the choice that said so. On `main` it stands beside them. "1 h later" does the same when the check is switched on within the first hour.
   - It is a major because the words on a safety check are not so, and it is worse than on `main`. After the tap, the line above does give the true time.
   - Smallest fix: put the time in the label, as the first choice has: "2 h later (Thu 12am)". Tried: it shows the right time, and all 116 tests of the night screens stay green.
   - Main too: no.
2. **[major, old] After an early "Not yet", the page promises a check that will not come.** `HomeSafe.tsx:45` and `:213`; `logic/homeSafe.ts` (`alertTimes`).
   - Trigger: the check is set for 10pm. At 9pm a friend asks "Home safe?" and the person taps "Not yet". The phone's only alert is now 9:30pm. The page still says "First check at 10pm".
   - Smallest fix: when "Not yet" comes before the first check time, keep that time's alerts as well. Not tried.
   - Main too: yes, the same. It needs its own row.
3. **[minor, new] Tapping the chosen time that has gone starts the check again.** `HomeSafe.tsx:296`.
   - Trigger: the check was at 10pm and was not answered. At 11:15pm the person taps "When it ends (10pm)", which is marked as chosen. The check moves to now, that choice disappears, and "You didn't answer the check" goes away.
   - Smallest fix: a tap on the chosen one does nothing. Tried together with finding 1, tests green.
   - Main too: no. There the tap changes nothing the person sees.
4. **[minor, new] "The first check is now" stays for 30 minutes.** `HomeSafe.tsx:46`.
   - Trigger: open the page 29 minutes after the first check. It still says "now". The time of the second check beside it is right.
   - Smallest fix: after the first minute or two, "The first check was at {time}. We ask once more at {time}." Not tried.
   - Main too: no.
5. **[minor, old] Square up: the bill can't be read while Plansy is unreachable, and it still says "That didn't work on our side".** `SquareUp.tsx:78`.
   - Trigger: the plan card opens, the phone has internet, and the bill's own read gets no answer. The hand-over says this openly, but it has no row.
   - Smallest fix: keep the kind of error in `useSquareUp` and use the new message. Not tried.
   - Main too: yes.
6. **[minor, old] Activity: when only our team's notice fails to load, there is no "Try again".** `apps/mobile/src/features/activity/index.tsx:226`.
   - Trigger: the list loads, the notice does not. The page says "Check your connection and try again", with nothing to tap. Leaving the page and coming back does read it again.
   - Smallest fix: the same button under that message. Not tried.
   - Main too: yes.
7. **[minor, old] "Try again" that fails again gives no sign.** `apps/mobile/src/features/night/ui/parts.tsx:73`.
   - Trigger: Plansy is still unreachable, tap "Try again". Nothing on the page moves, and nothing in the code speaks.
   - Smallest fix: show the button as busy while it reads. Not tried.
   - Main too: yes, with the older message.

## 3. Changed words

| Words | Plain | So |
| --- | --- | --- |
| "We can't reach Plansy right now, and this plan wasn't saved on this phone yet. Check your connection and try again." | yes | yes |
| "The first check is now. We ask once more at {time}." | yes | yes at first, less so later: finding 4 |
| "The first check was at {time}." | yes | yes |
| "First check at {time}." (old words, kept) | yes | not after an early "Not yet": finding 2 |
| "2 h later", "1 h later" (old words, now without the end time beside them) | no | no: finding 1 |

**For the owner:** the hand-over asks whether a check switched on late should ask at once. That is still open. It works as described.

## 4. Tests

Whole phone app, once, on `510418bc6`, nothing beside it:

```
 Test Files  194 passed (194)
      Tests  3089 passed | 2 skipped (3091)
```

`main` has moved since the start of this work, but not in the phone app or the shared packages, so this also holds for the two joined. `premiumFeel.test.tsx`, red once in the author's second run, was green here.

An earlier start of the same run does not count. The shared packages had not been built on this machine, so 133 files could not be loaded (`133 failed | 61 passed (194)`, `Tests  806 passed (806)`). After building them, nothing else was changed.

New tests, with one change taken out at a time (the two changed test files, 124 tests):

```
without the unreachable message    Tests  1 failed | 123 passed (124)
without the Home safe change       Tests  2 failed | 122 passed (124)
without the Activity change        Tests  1 failed | 123 passed (124)
```

Each time only the new tests for that change were red. No older test was changed, removed or made weaker: both test files only gain lines. One new test looks for the words "2 h later"; the fix in finding 1 keeps it green.

No test runs any more.

## Landing

- The only clash with `main` is in `docs/OPEN-ITEMS.md`. Keep both sides: `main`'s new rows, and this work's two rows in place of "7 minor findings".
- The branch name does not follow the repository's rule. The hand-over says so too.

## Not checked

- A real phone: the lock-screen alerts, VoiceOver and TalkBack, the phone's own text sizes. The pictures come from the test pages drawn in a browser.
- The app in a browser against a real server, and the phone app's database tests.
- Lint and types (the author reports both clean), other packages' tests, GitHub Actions.
- The walk's three majors, beyond reading the code.

## Rows for docs/OPEN-ITEMS.md

Finding 1 is to be mended before landing, so it has no row. Leave out the row for findings 3 and 4 if they are mended with it.

```
| pxwalk11 round 1, #2 (main too) | `.review/pxwalk11-r1.md`; apps/mobile/src/features/night/logic/homeSafe.ts (`alertTimes`); screens/HomeSafe.tsx:213 | Home safe: "Not yet" tapped before the first check time leaves one alert 30 minutes later and drops the first check, while the page still says "First check at" that time. Fix, not tried: keep that time's alerts as well. | major |
| pxwalk11 round 1, #3 and #4 | `.review/pxwalk11-r1.md`; apps/mobile/src/features/night/screens/HomeSafe.tsx:46 and :296 | Home safe: a tap on the chosen time that has gone starts the check again (fix, tried: that tap does nothing). "The first check is now" stays for 30 minutes (fix, not tried: say the time once it has passed). | minor |
| pxwalk11 round 1, #5 (main too) | `.review/pxwalk11-r1.md`; apps/mobile/src/features/night/screens/SquareUp.tsx:78 | Square up: the plan opens but the bill can't be read because Plansy is unreachable, and the page says "That didn't work on our side". Fix, not tried: the message the night screens now have. | minor |
| pxwalk11 round 1, #6 (main too) | `.review/pxwalk11-r1.md`; apps/mobile/src/features/activity/index.tsx:226 | Activity: when only our team's notice fails to load, the page says to try again but has no button. Fix, not tried: add it there. | minor |
| pxwalk11 round 1, #7 (main too) | `.review/pxwalk11-r1.md`; apps/mobile/src/features/night/ui/parts.tsx:73 | Night screens: a "Try again" that fails again shows and says nothing. Fix, not tried: show the button as busy. | minor |
```
