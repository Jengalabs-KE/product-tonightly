# pxwalk11: the small findings of the phone night walk, check round 2 of 2

Reviewed commit: `b3d5c8c48`, against `510418bc6` and `origin/main` at `d9959bbac`.
Blockers: 0
Majors: 0 from this work. 2 older ones that `main` has too (findings 1 and 2)
Minors: 4 (2 from this work, 2 older)
Tests: pass
Verdict: may it land: **yes**. Findings 1 to 4 of round 1 are closed. On Home safe the repair keeps promises that `main` breaks.

Two small things are weaker than on `main`: finding 3, and the second part of finding 2. Both are graded minor, for the reasons given there. Read by the letter of the brief ("something worse than on main") they could be called major. One small change to one file mends both, and finding 4 as well. It was tried here, with the night tests green.

The checker did not write the code. Made-up data only. Lines are those of `b3d5c8c48`. `HomeSafe.tsx` is `apps/mobile/src/features/night/screens/HomeSafe.tsx`.

## 1. Round 1, findings 1 to 4, by their own triggers

| # | Trigger | Now | Closed |
| --- | --- | --- | --- |
| 1, major | Night over at 10pm, switched on at 11:30pm | The choice reads "2 h later (Thu 12am)". The tap sets 12am and 12:30am. | yes |
| 2, major | Check at 10pm, "Not yet" at 9pm | Alerts at 9:30pm, 10pm and 10:30pm. The page says "First check at 10pm". | yes |
| 3, minor | Check at 10pm not answered, tap on "When it ends (10pm)" at 11:15pm | Nothing moves. "You didn't answer the check" stays. | yes, but see finding 2 |
| 4, minor | Page opened 29 minutes after the first check | "The first check was at 10pm. We ask once more at 10:30pm." | yes |

### Home safe: the alerts against the page

The real page was driven with 1,280 orders of two or three taps out of "Not yet", "I'm home", another time, the chosen time, and the switch. The taps came 60 and 20 minutes before the first check, at it, and 10, 40, 130 and 170 minutes after it, so over midnight too. The check was on in 960 orders and off at the start in 320. The page and the phone's alerts were compared before and after each tap, 4,551 times.

| | The repair | `main` (a quarter of the same orders) |
| --- | --- | --- |
| "First check at" a time with no alert to come | 0 | yes, in many orders |
| "We ask once more at" a time with no alert to come | 0 | not said there |
| An alert left after "I'm home" or after switching off | 0 | 0 |
| "You didn't answer" while an alert is still to come | 0 | 0 |
| "We'll ask again in 30 minutes" still shown after that ask has come | yes: finding 1 | yes |

When the phone answers slowly, or notifications are off, there is more to say: findings 2 to 5.

## Findings

1. **[major, old] "We'll ask again in 30 minutes." stays after that ask has come, when nothing more will come.** `HomeSafe.tsx:232` and `:299`.
   - Trigger: check at 10pm, "Not yet" at 10:10pm, page left open. The alert comes at 10:40pm. At 10:41pm the page still says "We'll ask again in 30 minutes." No alert is left.
   - Smallest fix: stop showing it once 30 minutes have passed since the tap. Tried: in a quarter of the orders it is never again shown with no alert left, and the night tests stay green. Better still, name the time, as the other lines do (not tried).
   - Main too: yes, the same.
2. **[major, old, with a small new part] Turning notifications on from this page does not set the check's alerts.** `HomeSafe.tsx:83`, `:318`, and `:314` for the new part.
   - Trigger: notifications are off. The person switches the check on and reads "Turn on plan updates to get it on your lock screen." They tap "Turn on" and the phone allows it. No alert is set, and the page still says notifications are off. If the page is closed and opened again, that notice is gone and only "First check at 10pm" is left, still with no alert.
   - New part, minor: on `main` a tap on the chosen time then set the alerts. Now that tap does nothing. It is minor because few would tap a time that is already chosen, the page still says notifications are off, and switching the check off and on does set them.
   - Smallest fix: set the alerts again when notifications are allowed and when the page opens (not tried). For the new part alone: when notifications were off, a tap on the chosen time sets the same alerts again and changes nothing else (tried, works, tests green).
   - Main too: yes, except the new part.
3. **[minor, new] "I'm home" is sent only after the phone has finished setting earlier alerts.** `HomeSafe.tsx:125` and `:162`.
   - Trigger: the phone never answers the call that sets an alert, and the person taps "I'm home". The page stays on "Sending to your crew…", with no "Try again now". Nothing was sent in this trial. By reading, it goes out when the app is next started. On `main` it is sent at once.
   - It is minor because it needs a phone call that never answers. That was made by hand here and has not been seen on a phone. A slow answer only delays the message.
   - Smallest fix: wait for the saving only, and let the alerts follow in their order (`await saved` in place of `await job`). Tried: the message goes at once, no alert comes back after it, tests green.
   - Main too: no.
4. **[minor, old] Two quick taps can still leave "We'll ask again in 30 minutes." with the check off.** `HomeSafe.tsx:231-232`.
   - Trigger: "Not yet", then the switch or another time, before the phone has set the first tap's alerts (60 thousandths of a second here). The words are written after the second tap took them away.
   - Smallest fix: write the words before the saving, not after. Tried with finding 3, tests green.
   - Main too: yes, and worse: there the words stay however slowly the taps come, and an alert can be left too.
5. **[minor, old] Leaving the page while alerts are being set, then "I'm home": the alerts can come back.** `HomeSafe.tsx:107`.
   - Trigger: "Not yet", leave the page and return within the time the phone needs (150 thousandths of a second here), then "I'm home". Three alerts are left. The order of the changes is kept by the page, so a new page starts a new order.
   - Smallest fix: keep that order outside the page. Not tried.
   - Main too: yes, with one alert.
6. **[minor, new] After an early "Not yet" the page does not name every ask.** `HomeSafe.tsx:47`.
   - Trigger: check at 10pm, "Not yet" at 9:40pm, page opened again at 10:01pm. It says "We ask once more at 10:30pm." There is one at 10:10pm as well. Found by reading; the new logic test shows the three times. Nothing promised is missing: there is one more than said.
   - Smallest fix: name the next ask. Not tried.
   - Main too: no. There only the ask after "Not yet" came.

## 2. Did the repair break or open anything?

- Findings 3 and 6, and the new part of finding 2. Nothing else was found.
- The phone keeps three alerts for each plan. An early "Not yet" needs three, so none is dropped.
- The night card and its reminders list still name the first check. After an early "Not yet" that is now true.
- What is kept for a person whose session ended reads the same state. After an early "Not yet" it now knows the check is still on.
- Activity: the new button reads only our team's notice. When the list failed too, only the list's own button shows, and it reads both. No state was found with no button or with two.
- Square up and its data files are not touched. No sum and no rule on who confirms has changed.
- A trial merge with `origin/main` shows no clash. `main` has changed nothing in the phone app or the shared packages since the merge in this branch.

## 3. Changed words

| Words | Plain | So |
| --- | --- | --- |
| "1 h later (11pm)", "2 h later (Thu 12am)" | yes | yes, over midnight too |
| "The first check is now. We ask once more at {time}." (two minutes) | yes | yes |
| "The first check was at {time}. We ask once more at {time}." | yes | yes, but see finding 6 |
| "We'll ask again in 30 minutes." (old words, now taken away on switching off or another time) | yes | at the tap, yes. Later no: findings 1 and 4 |
| "Try again", under our team's notice | yes | yes |

The longer choices are shorter than "When it ends ({time})", which round 1 saw fit at 320 wide with twice the text size.

## 4. Tests

Whole phone app, once, on `b3d5c8c48`, nothing beside it:

```
 Test Files  194 passed (194)
      Tests  3102 passed | 2 skipped (3104)
```

Each change taken out on its own (screens, logic and activity tests):

```
choices without their time            Tests  3 failed | 172 passed (175)
early "Not yet" drops the alerts      Tests  3 failed | 172 passed (175)
early "Not yet" in the page's state   Tests  1 failed | 174 passed (175)
chosen time starts again              Tests  1 failed | 174 passed (175)
"is now" for 30 minutes               Tests  1 failed | 174 passed (175)
note stays after switching off        Tests  1 failed | 174 passed (175)
note stays after another time         Tests  1 failed | 174 passed (175)
alerts not one at a time              Tests  1 failed | 174 passed (175)
"Not yet" with the redraw's time      Tests  3 failed | 172 passed (175)
no button under our notice            Tests  1 failed | 174 passed (175)
```

Only new tests went red. No older test of the phone app was removed, changed or made weaker: the one line that differs is an import that gained a name.

The fixes tried for findings 1, 3, 4 and the new part of 2, together, in one file (night screens and logic): `Tests  166 passed (166)`, types clean. They are not in the branch.

No test runs any more.

## Not checked

- A real phone: its lock-screen alerts, how long it takes to set them, a screen reader, its own text sizes.
- A drawing of the longer choices. The width is judged by reading.
- Lint, the phone app's database tests, other packages' tests, GitHub Actions.
- Round 1's findings 5 and 7, which have their rows.

## Rows for docs/OPEN-ITEMS.md

If the tried fixes are taken before landing, leave out rows #1, #3 and #4, and the last sentence before the fix in row #2.

```
| pxwalk11 round 2, #1 (main too) | `.review/pxwalk11-r2.md`; apps/mobile/src/features/night/screens/HomeSafe.tsx:232 and :299 | Home safe: "We'll ask again in 30 minutes." stays on the open page after that ask has come, when no alert is left. Fix, tried: stop showing it 30 minutes after the tap. | major |
| pxwalk11 round 2, #2 (main too) | `.review/pxwalk11-r2.md`; apps/mobile/src/features/night/screens/HomeSafe.tsx:83, :314 and :318 | Home safe: notifications turned on from this page do not set the check's alerts, and a page opened again no longer says they are off. New with pxwalk11: a tap on the chosen time no longer sets them. Fix, not tried: set the alerts again when notifications are allowed and when the page opens. | major |
| pxwalk11 round 2, #3 | `.review/pxwalk11-r2.md`; apps/mobile/src/features/night/screens/HomeSafe.tsx:125 and :162 | Home safe: "I'm home" waits for the phone to finish setting earlier alerts, so a phone that never answers holds the message back until the next start. Fix, tried: wait for the saving only. | minor |
| pxwalk11 round 2, #4 (main too) | `.review/pxwalk11-r2.md`; apps/mobile/src/features/night/screens/HomeSafe.tsx:231 | Home safe: "Not yet" and then the switch or another time in quick order leaves "We'll ask again in 30 minutes." on the page. Fix, tried: write the words before the saving. | minor |
| pxwalk11 round 2, #5 (main too) | `.review/pxwalk11-r2.md`; apps/mobile/src/features/night/screens/HomeSafe.tsx:107 | Home safe: leaving the page while alerts are being set, returning and tapping "I'm home" can leave alerts behind. Fix, not tried: keep the order of the changes outside the page. | minor |
| pxwalk11 round 2, #6 | `.review/pxwalk11-r2.md`; apps/mobile/src/features/night/screens/HomeSafe.tsx:47 | Home safe: after a "Not yet" less than 30 minutes before the first check, the page names one more ask when two will come. Fix, not tried: name the next one. | minor |
```
