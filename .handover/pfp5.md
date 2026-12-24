# pfp5: Premium-feel group P5 (plan screens)

Status: finished

Ran as: the model set in the brief (named in the session's reply, not in committed files), effort high. No helper sessions.

Branch: the one assigned to this session, started from origin/main at ec4f8a8b2. The assigned name starts with the AI vendor's name, which the repo rules forbid for branch names. I used it because the brief says to push only there. The orchestrator may want to land it under another name.

## What changed, item by item

None of the seven items was already on main. Files are under `apps/mobile/src/features/plan/`. Tests are in `__tests__/premiumFeel.test.tsx` (30 new).

| Item | Fix | Tests |
|---|---|---|
| M3-14 press feedback | Plan rows, crew card, occasion tiles, "More occasions", friend rows, "Who's coming", call off, runners-up, "Can't make it" and the dismiss line use the kit's shared press. Rows highlight, tiles tick, call off and "Can't make it" warn. | Row shrinks and dims while held; Reduce Motion keeps the dim only; tile and crew card; who's coming and call off; person row |
| M5-07 vote list | The vote list is the kit list and is the page's scroller. | One row per pitch and none while swiping; a vote lands on its own row |
| M6-06 plan states | A block that changes fades and settles (plan page, vote, members, booking page, booking sheet). The plan's title is shared between its row and its page, and shows while the page loads. | Calling off fades the new blocks in; the page shows the row's title while loading |
| M7-04 swipe deck | The top of the next card shows behind, with its name. "Everyone's in for X." with one success haptic when that becomes true on screen. The result says "Everyone picked the same place." when the lock came first. | Next card, and none behind the last; the moment and one buzz; no buzz if already true; the rule's cases; the result line |
| M8-03 result reveal | No pulse, no 1.6 s wait, no 900 ms bounce. The deciding words show only while the result is on its way, with a way out and an offline line. One 24 px spring and one success haptic. | Winner with no forced wait and one buzz; an old result opens still and silent |
| M8-04 show the tap | Pitch, undo, time answer, confirm time and "Let in" show at once, and are put back with the reason when refused. Booking buttons say what is being sent. "You're booked." appears only after the server says so, then settles with one success haptic. | Pitch held, then refused; undo; time answer; let in; booking held, then booked; an old booking is silent |
| M9-04 loading | Shapes in place of the spinner and "Loading…", "Looking…", "Searching…" and "Checking how … takes bookings…". Old search results stay, dimmed, during the next search. Errors and pitch notices sit beside the bottom button. A vote card keeps room for its totals. | Plans list and plan page; needs and chat; search; people; new plan; refusal beside the button |

No voting rule changed. "Everyone's in" only reads totals the person may already see.

## Small visible changes to know about

- "Can't make it" (time answer) now shows as chosen, like the other two answers.
- "Confirm this time" shows the time as agreed at once, and takes it back if refused.
- On the vote, pitch, plan and invite pages, error messages moved to the bottom bar.
- `e2e/walk.mjs` no longer waits for the deciding words. It was not run.

## Shared lines (outside the group's folder)

- `apps/mobile/src/shell/__tests__/onePersonStores.test.ts`: two lines added to the list of things kept in memory (`data/justBooked.ts: fresh`, `ui/sharedTitle.tsx: tapped`). Both go when the person signs out. Other sessions may add lines to the same list.
- No app source outside `features/plan/` changed.

## Tests run

Before any change, `vitest run src/features/plan`:

    Test Files  16 passed (16)
    Tests  236 passed | 2 skipped (238)

At the end, `vitest run src/features/plan`:

    Test Files  17 passed (17)
    Tests  266 passed | 2 skipped (268)

At the end, the plan folder with the app tests that use these screens (`shell/__tests__` onePerson*, arrival, signOut, sessionEnd, frame, made-up-gate, plansy-build, phone*; `ui/__tests__`; `features/u1`). This ran before the last count above, with the same code:

    Test Files  33 passed (33)
    Tests  590 passed | 2 skipped (592)

Type check (`tsc` with `tsconfig.json` and `tsconfig.node.json`) and lint on the changed folders: clean. The full suite and GitHub Actions were not run.

## Done when

- Each item is listed with its fix and its test: yes, the table above.
- The type check is clean: yes.
- What needs a real phone is listed, not claimed: yes, below.

## Needs a real phone (not checked)

Nothing was looked at on a phone, a simulator or a browser. Tests run in jsdom, which lays nothing out.

- The title moving from its row to its page.
- How the press, the haptics, the fades and the result and booking springs feel.
- Reduce Motion on the device.
- Whether each loading shape is the size of what lands.
- The next card peeking out, on small and large screens.
- Scrolling and recycling in a long vote list.

## Known limits

- The next card is a strip with the next place's name, not a whole card. A whole card behind needs a change to the kit's swipe card, which belongs to another group.
- "Loading the totals…" stays as words. It is part of how vote totals are explained.
- The notifications ask can still push content down when it appears.
- The result page's loading shape is the light plan shape, not the night background.

## What is left

- The real-phone checks above.
- `STATUS.md` was not edited (outside the group's files). Suggested line: "Premium feel P5 (plan screens): done on its branch, waiting for merge and a phone check."
