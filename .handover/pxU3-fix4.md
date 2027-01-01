# pxU3-fix4: the day in the line for other days

Status: finished

Ran as: sonnet, effort medium (as the brief set). Started from `c94d3993d`.

## What changed

- `TodayRows.tsx`: the line says "At other times:" and gives each name the card's own words for the time (`whenLabel`, with a comma).
- `today.ts`: the sentence says "The events at other times are named above."
- `today-day.test.tsx`: old quoted words updated; 10 new tests (0:30 and 0:00 under "Tomorrow", by day and in the evening, also on 31 December: 8; 1:30am under "Tonight": 1; one name, one day, two hours: 1).
- `docs/OPEN-ITEMS.md`: row for the report's minor 2; the row for r3 minor 1 names the line by its new words.
- `STATUS.md`: the pxu3-fix2 entry corrected.
- `.handover/pxU3-fix3.md`: a note on the line that said two same-named events on one day read the same.
- `.review/pxU3-r4.md`: copied in unchanged.

## Tests run

today-day, today, today-states, look-rules, with the change:

```
 Test Files  4 passed (4)
      Tests  134 passed (134)
```

today-day with both source files as before (all 10 new tests and 7 changed ones red):

```
 Test Files  1 failed (1)
      Tests  17 failed | 96 passed (113)
```

After that run only the title of the eight "Tomorrow" tests was reworded; the four files were run again (134 passed).

Types of apps/web (`tsc --noEmit`, after building the shared packages): no errors. Lint of the three changed code files: no errors. Not run: the whole suite, a browser, a running build. No test is still running.

## Done when

- All points done: yes. Major 1, minor 1, the tests, the row for minor 2, the corrections. Minor 3 left, as asked.
- Counts in this file: yes, above.
- Pushed: yes, on `claude/pxu3-fix4-date-events-4zqgkg`.
- No test runs any more: yes.

## Known limits

- Minor 2 stays: an event with a date and no time is still kept as 0:00.
- No row in `docs/OPEN-ITEMS.md` or `STATUS.md` on this branch said that two same-named events can not be told apart. The nearest words were the known limit in `.handover/pxU3-fix3.md`, so the note went there. The report `.review/pxU3-r3.md` is left as written.
- Two events with one name at the same day and hour still read the same.

## What is left

Landing, by the orchestrator.
