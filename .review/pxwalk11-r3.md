# Home safe on the phone: check round 3, of the one extra repair

Reviewed commit: `ea25ada4a`, against `b3d5c8c48`, `bc79aedbf` and `origin/main` at `16cf127c3`.
Blockers: 0
Majors: 2, both new with this repair or its join (findings 1 and 2)
Minors: 3 (findings 3 and 4, which `main` has too, and finding 5, a sentence in the hand-over)
Tests: pass
Verdict: may it land: **no**, not as it stands. **Yes** once finding 1 is mended (two files, tried here, tests green) and finding 2 is accepted by the orchestrator or the owner.

In plain words: the four findings of round 2 are closed. On a phone that answers, no message was lost or sent twice, and no alert was left behind. One new sentence promises an alert that will not come. And the join did move buttons, though the hand-over says it did not. The emergency numbers, "I'm home", "Not yet" and the switch have not moved.

The checker did not write the code. Made-up data only. Lines are those of `ea25ada4a`.

## 1. Findings 1 to 4 of round 2, each by its own trigger

The check is set for 10pm. "Base" is `bc79aedbf`, driven with the same taps.

| # | Trigger | Base | Now | Closed |
| --- | --- | --- | --- | --- |
| 1 | "Not yet" at 10:10pm, page left open until 10:40pm | "We'll ask again in 30 minutes." stays, no alert left | "We'll ask again at 10:40pm.", gone once that alert has come | yes |
| 2 | Notifications off, check on, then turned on from the card | no alert set, page says nothing | 10pm and 10:30pm set. Before that the page says "on this page only" | yes, but see finding 1 |
| 2 | The same, page closed and opened again | the page forgets that they are off | it says so again. Allowed in the phone's settings: set on coming back | yes |
| 2 | Allowed, then a tap on the chosen time | sets them | sets them | yes |
| 3 | The phone never answers, "Not yet", then "I'm home" | "Sending to your crew…", not sent | sent once, 50 thousandths of a second after the tap | yes |
| 4 | "Not yet" and the switch in one go | the words stay, and an alert for 10:10pm is left | no words, no alert | yes |
| 4 | "Not yet" and another time in one go | the words stay | only the new time, and its alerts | yes |

## 2. Did the repair break or open anything?

The real page was driven through **600 orders** of two to five taps, with **7,312 comparisons** of the words and the alerts. The app's own phone code was used, on a made-up notification centre where each step has its own delay. That is closer to a phone than the made-up phone in the repair's own test, which answers in one step.

- The taps: "Not yet", "I'm home" once and twice at once, another time, the chosen time, the switch once and twice, "Turn on", closing and opening, coming back to the front, allowing and taking back notifications, "I'm home safe" on the night page, the network going and coming, slow storage.
- The page was opened from 90 minutes before the first check to 170 minutes after it, so over midnight. Waits from none to 65 minutes.
- The phone was quick, slow, very slow or mixed in 480 orders. In 120 it stopped answering part-way.

| | A phone that answers (480) | A phone that stops answering (120) |
| --- | --- | --- |
| "I'm home" not sent, or sent twice | 0 | 0 |
| "I'm home" late | 0. One went when the network came back: it was cut right after the tap | 0 |
| The crew "can see it" when they can't | 0 | 0 |
| A time named with no alert to come, once the phone has answered | 0 | 0 |
| The plan updates card promises an alert that will not come | **yes, 6 orders: finding 1** | not seen |
| An alert left after "I'm home" or after another time | 0 | yes: finding 4 |
| An alert left after switching off | 0 | 0 |

"I'm home" was tapped in 289 of the 600 orders.

While the phone is still working on a change, the words can be ahead of it for up to 5 seconds. They were right each time it had answered.

The same driver on the base found 127 broken promises in 25 orders, so it does see such faults.

## Findings

1. **[major, new] The card says "Saved. Your phone will alert you for this check." when no alert will come.** `apps/mobile/src/features/plan/ui/NotifyAsk.tsx:86`, shown by `apps/mobile/src/features/night/screens/HomeSafe.tsx:219`. These words came with this repair. They are written once and stay until the page is closed.
   - Trigger a: check at 10pm, "Turn on" at 9pm, page left open. At 10:31pm both alerts have come and none is left. The card still says that the phone will alert.
   - Trigger b: after "Turn on", take notifications back in the phone's settings and return. The page says "on this page only" and "Your phone didn't set the alerts". The card under it says that the phone will alert.
   - Trigger c: after "Turn on", choose another time that the phone will not set. The same two opposite sentences.
   - The words come after every "Turn on" here that the phone allows, in a build that has no address for plan updates yet. By the note in the code (`NotifyAsk.tsx`, `phonePush`) that is so today.
   - Smallest fix: let these words follow the phone. The page gives the card what it knows (`alerts={coming.length ? alertsOn : null}`), and the card falls back to its own "Saved. Change it any time in Settings." when that no longer fits. **Tried**, two files: a, b and c are right, the orders that failed are clean, night screens and orders `Tests  181 passed (181)`. It is not in the branch.
   - `main` too: no. It has no such words.
2. **[major by the brief's own rule, new] Buttons stand elsewhere than on `bc79aedbf`, and the hand-over says "No button moved".** `HomeSafe.tsx:214` and `:218`; `apps/mobile/src/features/night/ui/parts.tsx:77`. Measured in a browser, both versions side by side, 320 and 393 wide.
   - The same place in all states: "Call 999", "Call 112", "I'm home", "Not yet", the switch. With the check off, every button is in the same place.
   - With the check on, before or at the first check: the later times now name their hour, so they are wider and take one more row. "Turn on", the trusted contact and the rides stand 44 to 60 lower. Where the line above them takes two rows, "When it ends" is 16 lower as well.
   - When the phone has not set the alerts, its notice comes in too: 130 to 164 lower.
   - After the last ask: "1 h later" is no longer offered, so at 393 wide "2 h later" stands in its place.
   - When Plansy can't be reached and no copy is kept: "Try again" is at the left and 47 to 54 higher, not in the middle. pxU2's "Your votes and plans are safe." is not on that page.
   - No tap can land on the wrong button: 0 faults in 18 loads. pxU2's pause after a change covers the new notice as well.
   - Smallest fix: none in the code is advised. The hours in the choices closed a major of round 1, and the notice is what closes round 2's finding 2. Put the sentence in the hand-over right, and let the orchestrator or the owner accept the places. For "Try again": use pxU2's own block with the new words (not tried).
   - `main` too: does not apply.
3. **[minor, old] The same card can say "Your phone hasn't allowed notifications yet" when it has.** `NotifyAsk.tsx:88`.
   - Trigger: notifications are allowed, the last ask has gone, and the person taps "Turn on". Or: refused at first, then allowed in the settings. The words stay, also when alerts are set later.
   - By the letter this tells a person what is not so. It is graded minor because nobody misses an alert by it, and the line above it is right.
   - Smallest fix: the one of finding 1 mends this as well. Tried.
   - `main` too: yes, and more often. There it is said after every "Turn on" in such a build.
4. **[minor, old] A phone that stops answering keeps an alert after "I'm home".** `apps/mobile/src/features/night/data/homeAlerts.ts:57`.
   - Trigger: the check is on and its alerts are set. The phone then never answers the call that takes them away. The message to the crew goes out at once. The alert still comes at 10pm.
   - It needs a phone call that never answers. That was made by hand here and has not been seen on a phone.
   - Smallest fix, not tried: when the page or the app opens and the check is answered or off, take the alerts away once more. Today only a check that is on is set again.
   - `main` too: yes.
5. **[minor, words only] The hand-over says "No button moved."** See finding 2. The rest of the hand-over was found to be so.

## 3. The join with pxU2

- `HomeSafe.tsx`: nothing of pxU2 is lost. The numbers are right under the header, "I'm home" is there all night, the soft look of the times is kept, and so is the pause after a change.
- `night/ui/parts.tsx`: pxU2's block stands for every failed page except the one where Plansy can't be reached (finding 2).
- The tests: all there. No test line of `bc79aedbf` was taken out of the night, the plan pages or the shell. Two lines differ: one import that gained a name, and one that now asks for the time in place of "in 30 minutes".
- A trial merge with `origin/main` at `16cf127c3` clashes only in `STATUS.md`.

## 4. Tests

On `ea25ada4a`, only what these points need. Nothing was skipped by this check.

```
night, all files (3 runs)
 Test Files  1 passed (1)    Tests  165 passed (165)
 Test Files  2 passed (2)    Tests  30 passed (30)
 Test Files  8 passed (8)    Tests  160 passed | 47 skipped (207)
plan pages, all files (3 runs; they share the card)
 Test Files  10 passed (10)  Tests  237 passed (237)
 Test Files  10 passed (10)  Tests  342 passed (342)
 Test Files  10 passed (10)  Tests  159 passed | 2 skipped (161)
activity (pb7), one-person stores, plan nightWay
 Test Files  3 passed (3)    Tests  53 passed (53)
```

The night together: 355 passed, 47 skipped, as the hand-over says. The 47 are the website's half of pxU2's table. Types: exit 0. Lint of the night and the card: exit 0.

A first run stopped before some files began, because a shared package had not been built on this machine. After building it, everything above ran.

No test runs any more.

## Not checked

- A real phone: its lock-screen alerts, how long it takes to set them, a screen reader.
- The places of the buttons with large letters, at other widths, and in the dark.
- `main` was read, not driven. What is said of it comes from its code and from round 2.
- The rest of pxU2, which has its own check. The whole phone app in one run, other packages, database tests, GitHub Actions.
- If the app is stopped in the short moment in which opened alerts are set once more, one could be missing until the page is opened again. Seen only as a passing state here.

## Rows for docs/OPEN-ITEMS.md

If the tried fix is taken before landing, leave out rows #1 and #3. If the places are accepted, leave out #2.

```
| pxwalk11 round 3, #1 | `.review/pxwalk11-r3.md`; apps/mobile/src/features/plan/ui/NotifyAsk.tsx:86; apps/mobile/src/features/night/screens/HomeSafe.tsx:219 | Home safe: after "Turn on", the card goes on saying "Your phone will alert you for this check" when the last alert has come, or when the phone no longer sets them. Fix, tried: the page tells the card whether alerts are set, and the card's words follow. | major |
| pxwalk11 round 3, #2 | `.review/pxwalk11-r3.md`; apps/mobile/src/features/night/screens/HomeSafe.tsx:214 and :218; apps/mobile/src/features/night/ui/parts.tsx:77 | Home safe with the check on: the later times, "Turn on", the trusted contact and the rides stand 44 to 164 lower than in pxU2; "Try again" stands elsewhere when Plansy can't be reached. The numbers, "I'm home", "Not yet" and the switch have not moved, and no tap lands on the wrong button. To accept, or to draw again. | major |
| pxwalk11 round 3, #3 (main too) | `.review/pxwalk11-r3.md`; apps/mobile/src/features/plan/ui/NotifyAsk.tsx:88 | Home safe: the card can say that the phone hasn't allowed notifications when it has. The fix of #1 mends it. | minor |
| pxwalk11 round 3, #4 (main too) | `.review/pxwalk11-r3.md`; apps/mobile/src/features/night/data/homeAlerts.ts:57 | Home safe: when the phone never answers the call that takes alerts away, one can still come after "I'm home". The crew is told at once. Fix, not tried: take them away again when the page or the app opens. | minor |
```
