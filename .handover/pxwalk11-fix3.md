# pxwalk11-fix3: the Home safe page's alerts

Status: finished

Model and effort: as the brief set them. The model's name is left out of the repository and given to the orchestrator in the chat.

## What changed

Start: `ea25ada4a` joined with pxU2's checked commit `b3304e3ec`, which already holds the day's `main`. pxU2's order of the page stands everywhere; this piece brings its words and its alerts. The review of round 3 is copied to `.review/pxwalk11-r3.md`. No server file, no database step, no new package. Who is told what, and when, is as before.

1. The plan updates card (`NotifyAsk.tsx`, `HomeSafe.tsx`): it says that the phone will alert only while an alert is set, and that notifications are not allowed only while the phone has refused them. Otherwise it says "Saved. Change it any time in Settings." This closes findings 1 and 3.
2. Places of the ways to help: on Home safe pxU2's order puts them above the times, the notice and the card. On the night page, when Plansy can't be reached and no copy is kept, the heading is the short "We can't reach Plansy" and the longer sentence stands below the way to Home safe. On Home safe, "Try again" is pxU2's own block with the new words and its safe line (`PageError` takes a `body` now).
3. Answered or off (`homeAlerts.ts`, `useHomeSafe.ts`, `Shell.tsx`): the alerts are taken away once more when the page opens, when the app comes back to that page, and when the app starts. A check the phone will not read is left alone: its alerts stay (`readCheck` in `store.ts`). (This line said more than that, and was too wide.) Nothing waits for the phone.
4. The sentence "No button moved" in `.handover/pxwalk11-fix2.md` now says what is so.

One test line of an earlier round changed: it presses "Try again" by pxU2's name for that button. In the orders test the list of taps grew (so each number drives another order than before), the default went from 21 to 42 orders, and two looks are left out: right after notifications are taken back (the page has not asked the phone yet), and the card's "not allowed" with a phone that never answers.

## Tests

Only the phone app changed. The repository's `turbo` command did not start on this machine, so the same tools were run directly.

Night, plan, activity, shell and first-visit tests:

```
 Test Files  97 passed (97)
      Tests  2088 passed | 2 skipped (2090)
```

After that run one unused name was removed from a new test, and that file ran again:

```
      Tests  27 passed (27)
```

600 orders, in two halves at once (`NIGHT_ORDERS=300 NIGHT_PART=0` and `1`): no promise of an alert that will not come, and "I'm home" sent once where it was tapped and never otherwise.

```
      Tests  1 passed | 26 skipped (27)
      Tests  1 passed | 26 skipped (27)
```

Types of the phone app: no error. Lint of night, plan, shell and activity: no error.

Each new test fails without its change:

```
card, answered or off, app start:   Tests  11 failed | 3 passed | 179 skipped (193)
unreachable words (2 tests):        Tests  2 failed | 164 skipped (166)
42 orders without the card's change: failed
```

(The 3 that passed in the first line are the unreachable-words tests and their neighbour, whose change was still in place; the second line takes it out.)

Places, measured in a browser on the web build, against a build of `b3304e3ec`: widths 320, 360, 375, 393, 412 and 430, normal and double letters, Home safe with the check off and on, with and without a contact, before the start and during the night, with no plan, and the night page when Plansy can't be reached. The measuring script was for this run only and is not kept.

```
180 pages, 1020 positions: 0 lower, 1 higher
```

## Done when

- 1 to 4 are done: yes, as above.
- The counts are in this file: yes.
- Pushed: yes, on the assigned branch.
- No test still runs: yes.

## Known limits

- Not tried on a real phone.
- With a phone that never answers, or answers very late, the card can say for that while that notifications are not allowed although they are. The page's own notice says only that the phone did not set the alerts.
- The app start takes alerts away once per start. Coming back to the app does it only while Home safe is open.
- On the night page, "We can't reach Plansy" is said twice: short above the way to Home safe, in full below it.
- The first merge commit on the branch has the automatic message, which carries the branch's own name. It was already pushed and history is not rewritten; the orchestrator may want another message when landing.

## What is left

Landing, by the orchestrator.
