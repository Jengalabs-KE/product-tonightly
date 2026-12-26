# pxsheetfix, review round 1

Round: 1
Reviewed commit: d69e2e082ace5e8c093aed5c5015cc5fc2d2be38 (against main at fa9ba29d21a09a85c48b2c42538b1bd01e40204e, which is also the merge base)
Blockers: 0
Majors: 1
Minors: 4

The reviewer did not write this change. Report only: no code was changed. Made-up places only. No phone or emulator was used in this review.

## Findings

1. [major] `apps/mobile/src/features/plus/__tests__/__snapshots__/plus.test.tsx.snap`, caused by `packages/ui-native/src/v2/sheetFrame.tsx:304`. **Two phone app tests that pass on main fail here, every time.** No person sees a difference; it is a major only because the suite got worse than on main.
   - Trigger: run `src/features/plus/__tests__/plus.test.tsx`. "plan-people-limit" and "tilly-limit" fail. The strip under the sheet got a test name, `sheet-below`, and the stored pictures of these two sheets do not have it.
   - Expected `bg=rgb(245,246,248)`, received `id=sheet-below bg=rgb(245,246,248)`. That is the whole difference.
   - The hand-over says only `plan`, `place`, `ask` and `shell` of the phone app were run, so it was not seen.
   - Smallest fix: update the four stored lines (two sheets, light and dark). Tried in a copy: 4 updated, nothing else changed, 25 of 25 pass.

2. [minor] `packages/ui-native/test/pxbookwordsKeys.test.tsx:61-88`. **The new tests show that a call was made and which numbers were set, not what the phone does.**
   - The test named "a field on the page gives up the focus" has no field in it. It counts calls to `Keyboard.dismiss`. The strip test reads three style values.
   - Both go red when their repair is taken out, so they do guard the repair.
   - Smallest fix: put a real field on the page, give it the focus, open the sheet and ask which element has the focus. A test of my own did this: on main the field keeps it, here it does not, and the typed text stays.

3. [minor] `packages/ui-native/src/v2/sheetFrame.tsx:73-77`. **A trap for later: a sheet whose own field asks for the focus in an effect as it opens would lose it at once.** Effects run from the inside out, so the field asks first and the sheet's new step then takes it away.
   - No sheet of the app does this today (see point 1 below). With a `focus()` in an effect, the field had the focus on main and does not have it here; with the call in a timer it keeps it.
   - Smallest fix: one more sentence in the comment there.

4. [minor] `apps/mobile/src/features/plan/booking/Sheet.tsx:317,324`. **Switch off, a place we hold no record of: the panel still says "Call them or message them yourself"**, with no number and no button to do it. The next line says there is no way to book it.
   - Trigger: Tilly's answer with a booking action for a place that is not in our data, or a place whose record did not load. Whether the server sends such an answer today was not checked.
   - We do not know if that place has a number, so the words are not plainly false. The first line is the same on main; the second got better.
   - Smallest fix: with the switch off and no record, use "We can't book X through Plansy yet." alone.

5. [minor] `packages/ui-native/src/v2/sheetFrame.tsx:293-298`. **On some phones the last button can still lose one dot at its bottom edge.** In the layout engine, at a density of 2.625 dots to a point, rounding can put the end of the content one dot (0.38 points) below the edge that cuts. At 2 and 3 it does not happen.
   - The newer sheets have the same on main. In the older sheet the 8 points of room hid it, but there the strip then covered 8 whole points, so this is still far better than main.
   - The hand-over saw a whole button on the emulator. Smallest fix: none needed; look at it if someone sees it.

## 1. The cut button and the keyboard

**(a) The cause is right.** I compiled the layout engine that comes with the app's own React Native, with the settings that React Native gives it, and laid out the sheet frame.

- Older sheet on main, an example: the last line ends at 261.3, the strip begins at 253.0, so 8 points are covered. Here the strip begins at 285.0, the panel's own bottom.
- The engine leaves out the panel's padding only in the way React Native runs it. Run as a browser does, main's strip begins at the right place. That is why no browser test could show it.
- The newer sheet has no padding at its top, so its strip never covered anything. It is not changed for the eye.
- The strip still does its work. Pulled past its top a sheet moves at most 60 points; the strip is 400 high and now begins at the panel's bottom. No gap in any case tried.
- The 8 points of room and their two tests are rightly out. The room moved nothing: the button is at the same place with and without it, under the same strip.

**(b) The cause fits the code of React Native.** The page's field keeps the focus of its own window while the sheet is up. Once a field in the sheet has taken over, the app no longer knows of the page's field, so closing the sheet could only blur the sheet's field. Taking the focus as the sheet opens meets that.

**What is left of the earlier repair is still needed.**
- Closing the keyboard as the sheet closes: a field inside the sheet has the focus then.
- Scrolling "Join with a code" to its end (`endOnKeys`): with the keyboard up, worked out with estimated text heights, its content does not fit a 640 high phone at any text size, nor an 800 high one from 1.5 times.

**The emulator, from the hand-over; I did not repeat it.** Android 16, the same walk before and after, at normal and 2 times text: 8 of 18 checks before, 18 of 18 after.
- Seen: "Join the plan" with the keyboard up and down, both sizes; "Keep the plan" at normal text; "Paste a link" closed with the keyboard up, both sizes; the booking panel.
- Not seen: 1.5 times text, an iPhone, a real phone, other plan sheets at 2 times text. The hand-over does not say whether a sheet that opens over the keyboard was watched for a jump.

**The new step, sheet by sheet.** I listed every place in the phone app and the kit that draws a sheet, and every field that takes the focus by itself.

| Question | Answer |
| --- | --- |
| A sheet that opens with a field that takes the focus | None. "Paste a link" has the only one (`ask/poster/PosterSheet.tsx:113`). It is drawn on a later tap, inside a sheet already open; the step runs only on opening. The sheet starts afresh each time. |
| A native `autoFocus` field at opening | Would be safe after a tap, from the code: the phone reports the focus later than the step runs. |
| A sheet that opens by itself while a person types | One: Tilly's daily limit (`ask/AskScreen.tsx:253`), when the server refuses. The keyboard goes, the words stay in the box. On main the field lost the focus when that sheet closed. |
| Typed text or a save on leaving a field | Nothing is saved on leaving a field anywhere. The fields only change their border. Text is kept in the page's state. |
| A sheet from a sheet (Tilly, then "Wrong or missing?") | The first sheet's field gives up the focus, its text stays. The second has no field that takes the focus by itself. |
| A sheet that closes as another opens | The closing step runs before the opening one. Nothing is lost. |
| A sheet that goes to a page with its own `autoFocus` | As on main: the closing step was there already. |
| "Keep editing", "Keep writing" after typing | As on main: the keyboard does not come back by itself; the text is there. |

## 2. Every sheet, both kinds

The frame was laid out in the phone's engine at 10,800 combinations for each side and each of three densities: older and newer sheet, half, pulled up and tall, four screen heights, text at 1, 1.5 and 2, titles of one to three lines, short to very long content, loading and empty, 0 to 48 points of phone buttons, no keyboard and two keyboards.

| | main | here |
| --- | --- | --- |
| Last line covered by the strip | 1,728, all in the older sheet, 8 points | 0 |
| Last line, scrolled to the end, under the keyboard or off the screen | 0 | 0 |
| Last line under the phone's own buttons | 0 | 0 |
| Gap under a sheet pulled up | 0 | 0 |
| Panel or last line at another height than on the other side | 0 | 0 |

- So no sheet is taller, shorter or moved by this change, and none jumps because of the layout.
- This is the frame with blocks of a set height, not each sheet's real words. A long sheet still needs a scroll to its button, as on main.
- Closing by the scrim, the finger, the back button and the sheet's own button all set the same `open` to false, and a sheet its page takes away runs the same step. The Close button, a sheet its page closes and one its page takes away have tests of the keyboard step; the scrim, the finger and the back button were read in the code.
- In a browser nothing changes: the new step is skipped, and the page's field keeps the focus while the sheet is up.
- iPhone, from the code only: the strip fault was there too and is repaired. The page's keyboard now goes as a sheet opens. The missing room for the sheet's own keyboard is as on main (an open row).

## 3. The words

I rendered 25 cases with the switch off and 25 with it on, on both commits: both numbers, only WhatsApp, only a phone, only a website, only Instagram, none; no plan, a plan, a friend in the plan; and a place with no record.

- Switch on: every word is as on main.
- Switch off, no number, no plan: "We don't have a number for X. Walk in, or ask them another way.", with "Open their website" or "Message them on Instagram" where there is one. True in each case.
- Switch off with a number, or with a plan: not changed, and true. A place with only one of the two numbers says "Call or message", as on main.
- What is left is finding 4.
- `BookSheet` in `place/sheets.tsx` also says "Try calling on the day". No page opens it; checked.

## 4. The tests

- Two tests were taken out, both of the 8 points of room. They checked the wrong cause. No other test was made weaker. Three were added in the kit and two in the phone app.
- Each repair broken once, in a copy:

| Broken | Result |
| --- | --- |
| Strip placed from the top again | 1 failed, 10 passed |
| No step on opening | 1 failed, 10 passed |
| The step also in a browser | 5 failed, 6 passed |
| No keyboard step on closing | 6 failed, 5 passed |
| No scroll to the end | 1 failed, 10 passed |
| The no-number line only with a plan | 2 failed, 39 passed |
| The old "Try calling on the day" with the switch off | 1 failed, 40 passed |

Tests:

A clean copy of exactly the reviewed commit, four parts at the same time.

| Part | Result |
| --- | --- |
| `packages/ui-native`, all | `Test Files  32 passed (32)`, `Tests  1412 passed (1412)` |
| Phone app, part 1 of 3 | `Test Files  60 passed (60)`, `Tests  816 passed (816)` |
| Phone app, part 2 of 3 | `Test Files  59 passed (59)`, `Tests  901 passed (901)` |
| Phone app, part 3 of 3 | `Test Files  1 failed \| 58 passed (59)`, `Tests  2 failed \| 991 passed \| 2 skipped (995)` |
| Types and lint, both packages | clean |
| `plus.test.tsx` alone, here | `Tests  2 failed \| 23 passed (25)`, the same two |
| `plus.test.tsx` alone, on main | `Tests  25 passed (25)` |

- The two failures are finding 1. They are not shaky. Two are on record as shaky on main: "saves the first name" (`onboarding/__tests__/screens.test.tsx`) and the file `night/__tests__/screens.test.tsx`. Both passed in this run; one run does not show that they are steady.
- A first start of the run was stopped after about two minutes: the shared packages had not been built, so the phone app's files could not load. No result was taken from it.

Verdict: not clean, one major. The three repairs are right and nothing a person sees got worse. Update the four stored lines of finding 1, run `plus.test.tsx`, and it can land. The minors can wait.
