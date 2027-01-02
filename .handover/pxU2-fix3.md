# pxU2-fix3: a way to help that moved takes no press for a second

Status: finished
Branch: the one this session was given, from `87076bafd` joined with `origin/main` at `14a90f3ab`. The report of round 3 is copied to `.review/pxU2-r3.md`.
Model and effort: opus, medium, as the brief sets. No helpers.

The brief says "only on Nilay's yes to list 182". No record of that yes is in the repository. The start of this session was taken as the yes. Check it before landing.

## Founder said

Nothing beyond the brief.

## What the pages do now

- **A way to help that moved takes no press for one second.** It stays in sight. After that it answers. A way that stands still always answers, also when others on the page move.
- **The words of an "I'm home safe" that did not go have their room.** At 393 wide or more, with normal letters, nothing moves. Narrower, or with larger letters, the box grows and the rule above holds.
- **The way to Home safe answers while its own words grow.** Only the new strip, where something else stood, waits.
- **Before the start nothing that helps stands lower than on main.** "The organiser books it" stands under the ways now.
- **Home safe.** The contact and the rides each wait only when they moved themselves. 999 and 112 answer from the first drawing on. They wait one second in one case only: a line above every page ("You're offline", "Your crew hasn't been told") came or went and moved them.
- **Share my trip.** Its buttons come once the contact has been read from the phone, so one pair never takes the other's place under a finger.
- **Plan page.** A tapped row that says the night is on wins over an old copy, until the next 6am.
- **A plan that was called off.** The contact's button says "WhatsApp" and the chat opens empty.

Who is told what, and when, does not change. No server file, no database step, no new package.

## What can grow above a way to help

| Part | When | What holds |
|---|---|---|
| Lines above every page | No internet, crew not told, and back | All ways, 999 and 112 wait |
| The page's name | Large letters, a longer second line | What stands under it waits |
| The box of "We're here" and "I'm home safe" | A tap that failed or went, longer labels | Room kept; past it, the ways wait |
| The waiting box | "Still opening", could not load | Room kept; past it, "Try again" and the way wait |
| The row to Home safe | Its own words | It answers; the strip and what is under it wait |
| The tiles | "Ride" goes, "WhatsApp" for "Call", two lines | The tiles that moved, and the rides home, wait |
| The card, before the start and from 6am | Booking arrives, "Leave now", place shut, "How was it?" | The ways under it wait |
| The crew's part | Who is here, an ask, an error | It stands under the ways; the card under it waits |
| The contact on Home safe | Longer labels, the form | The rides wait |

## The join

Main's look is everywhere. `NightFrame` and the waiting part are this branch's, whole. Main's `config.mjs`, `Huddle.tsx` and snapshot file were taken as they are; no snapshot was made again. The place and event pages have main's error card. The list of plans keeps its own, with the filled "Try again", and takes the sentence from main's one place for it.

Older tests that changed, each to follow main or this piece, none weaker: the vote's grey, the longer day labels of the booking sheet, the error card's words on place and event, the name of "Try again" on Home safe, and "Share my trip" waits for its button.

## The findings of round 3

| Finding | State |
|---|---|
| 1, major | Done |
| 2, 3, 4, 6, 7, 8 | Done |
| 5 | Its detail was not given to this session. The moment is in the browser check, with 0 wrong presses. Row pxU2-chk3 #4 |
| 9, the join | Done |

## Tests run

The browser check (`apps/mobile/src/features/night/e2e/aim.mjs`), in a window 3200 high and at the middle of each way only. Round 4 looked at more points and in the window of a phone, and found presses that still went wrong: see `.review/pxU2-r4.md` and pxU2-fix4. It looks at what a press on each way's old place opens, 100, 250, 500 and 900 ms after each change, at 320, 393 and 430, with normal and double letters, in two parts.

```
this branch
30681 presses after 449 changes: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 9 looks came too late to count
24540 presses after 423 changes: 0 open something else; 0 on a way that did not move got no answer; 0 scenes failed; 0 looks came too late to count
87076bafd
35829 presses after 484 changes: 3050 open something else; 267 on a way that did not move got no answer; 0 scenes failed; 9 looks came too late to count
25965 presses after 430 changes: 1570 open something else; 313 on a way that did not move got no answer; 0 scenes failed; 1 looks came too late to count
```

A look is "too late" when a busy machine drew its frame after the second was over. An earlier run, before these were counted apart, had one wrong press of that kind; the same scene three times alone had none.

Where the ways stand against `origin/main`, each way in each moment from before the start to the morning after, side by side: first round 672 pairs, second round for the moments it had not reached 474 pairs (some counted twice). In these moments none was lower than on main and none was gone. Round 4 found one state that was not among them, where some stood lower; it is mended in pxU2-fix4.

The whole phone app, in halves, on the last code:

```
half 1
 Test Files  109 passed (109)
      Tests  1646 passed (1646)
half 2
 Test Files  108 passed (108)
      Tests  2154 passed | 49 skipped (2203)
```

The 49 skipped were skipped before too. A first whole run had 4 failed in half 1, all from the join; they are mended, and this is the run after that.

```
packages/ui-native
 Test Files  35 passed (35)
      Tests  1443 passed (1443)
```

Types of the phone app (both settings) and of ui-native: clean. Lint of the whole phone app: clean. ui-native was not linted again: after the join it has no change of this piece.

New tests without their change: 10 red. Two more are guards and are green either way: an ordinary plan still sends the plan, and both buttons answer at once when a failed answer fits its room. The four of `useHeld.test.tsx` test a new file.

## Done when

- 1, the major, and the list of every part that can grow: done.
- 2, minors 3, 4 and 6, by the same rule: done.
- 3, minor 2, nothing lower than on main before the start: done, measured in the moments above.
- 4, minor 7: done. 5, minor 8: done; minor 5: a row.
- The aiming test: 0 wrong presses at the points it looks at, red on `87076bafd`, and no way that stood still was held back: done.
- The join is clean: done.
- Each new test red without its change: done, with the two guards named above.
- The counts are here, it is pushed, and no test runs any more: done.

## Known limits

- Measured in the browser build, not on a real phone. Row pxU2-fix3 #1.
- Letters were doubled in the browser, not with a phone's own setting.
- A press on the dark part behind an open sheet was not counted.
- While the night is on the ways stand 28 points lower than on `87076bafd`, for the room of the words. They are still no lower than on main.
- Before the start the tiles still move down when a booking arrives late. They wait a second then. Row pxU2-fix1 #2.
- After the browser check only comments of the night page changed, and the error cards of place, event and the list of plans.

## What is left

A check by somebody who did not write it, then landing. The rows are in `docs/OPEN-ITEMS.md`.
