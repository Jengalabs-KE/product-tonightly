pxu3-fix2

Status: finished



## Start
The local branch began at `origin/main` (`c4c1100f9`). `ee8d685ab` was merged into it, with no clash.
`.review/pxU3-r2.md` was copied in from the branch of that session, unchanged. The task asks for it, though `.review/` is not in the brief's list of files this part may touch.

## What changed
1. `apps/web/src/consumer/lib/today.ts` (`chipRange`): between midnight and 5am, "Tomorrow" starts at 5am of the coming day.
2. The same file (`leftOut`) and `components/TodayRows.tsx`: when events were sent but the chosen day leaves them out, one line says "On other days:", names each once with its warnings, and links to `/events?when=week` ("See the week's events"). Names are in the line so that no event goes without a word.
3. `docs/OPEN-ITEMS.md`: the row "pxU3-fix1, #1" is corrected, and there is a new row for minor 2. Minor 3 already had its row (pxU3 check, r1, minor 14).
4. `STATUS.md`: one entry.

### The changed test
"a row with every day in it still keeps to the chosen one": at 1:30am on Saturday, "Tomorrow" was expected from 00:29 on Sunday. It is now expected from 05:29 on Saturday. Both ends are still compared exactly, so it is no weaker: the first one kept also shows that what starts before 5am stays with tonight. Its other three cases are as they were.

### New tests (`today-day.test.tsx`)
- "Our picks" at 1am on a Monday, 1:30am on a Saturday, 4:59 and 5:01: the coming day's event is under its button, and under each of the four buttons every event sent is drawn or named in the line.
- The line names what was left out, with its warning, and links to the week. With nothing left out there is no line.
- An event sent in two rows is named once.

With `today.ts` and `TodayRows.tsx` as before the change, all six new tests and the changed one failed: `Tests  7 failed | 91 passed (98)`.

## Tests run
On the last code commit (`f50d49258`); what came after is text only.

```
today-day.test.tsx, without the change   Tests  7 failed | 91 passed (98)
apps/web part 1 of 2                     Test Files  131 passed (131)   Tests  1693 passed (1693)
apps/web part 2 of 2                     Test Files  131 passed (131)   Tests  1800 passed (1800)
build                                    passed
size check                               First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.2 KB.
typecheck (tsc --noEmit)                 no errors
lint (eslint .)                          no errors
```

## Done when
- 1, after midnight: done, with tests.
- 2, one line with a link to the week's events: done, with tests.
- 3, the rows: done.
- Pushed: not by this session. Committed only; the orchestrator pushes.
- No test runs any more: yes.

## Known limits
- Not looked at in a browser. `packages/ui-web` tests were not run: nothing there changed in this repair.
- With only left-out events, the empty state still says "Pick another day". For a day that no button covers that is not so; the line under it names the events and links to the week. The sentence was not changed.
- "Next 7 days" on the events page may not reach an event further off than that. The line still names it.
- The line's events are names, not links.
- Under "Tomorrow" between midnight and 5am, two days show (the coming one and the next), as the report's fix has it.

## What is left
Push and land (the orchestrator).

## Founder said
Nothing in this session.
