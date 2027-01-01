# pxU3-fix3

Status: finished

Model and effort: the model set in the brief (not named here), effort medium.

## Start
`c437c7d70` was joined with `origin/main` (`14a90f3ab`). `STATUS.md` and `docs/OPEN-ITEMS.md` clashed; both sides stay. `.review/pxU3-r3.md` was copied in unchanged. `main` had not moved when this was written.

## What changed
1. Major 1: `apps/web/src/consumer/lib/today.ts` (`quietWords`) now says "The events on other days are named above. You can also ask Tilly."
2. Minor 2: `components/TodayRows.tsx`: the line "On other days" has the day after each name, then the warnings.
3. Minor 3: `STATUS.md` names the right hand-over. Its entry also says that each name has its day.
4. Minor 4: the two spaces are back.
5. Minor 1: one new row in `docs/OPEN-ITEMS.md`. No code change for it.

Tests (`today-day.test.tsx`): the quoted sentence and the quoted line are updated. New: two events with one name are told apart by their day; an area whose only events are on days no button covers, under each of the four buttons.

## Tests run
On the last code commit (`2b658eac2`).

```
today-day.test.tsx, source before the change    Tests  7 failed | 96 passed (103)
today-day.test.tsx, with the change             Tests  103 passed (103)
apps/web part 1 of 2                            Test Files  132 passed (132)              Tests  1705 passed (1705)
apps/web part 2 of 2                            Test Files  1 failed | 130 passed (131)   Tests  1 failed | 1804 passed (1805)
the failing file, clock set to 31 Dec 2026      Test Files  1 passed (1)                  Tests  205 passed (205)
typecheck (tsc --noEmit)                        no errors
lint (eslint .)                                 no errors
build                                           passed
first-screen                                    First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 295.0 KB.
```

The 7 that fail without the change are the five new tests and the two changed ones. The two spaces have no test: nothing on the page changes with them.

### The one red test
`app/(consumer)/_lib/test/consumer.test.ts`, "shows the outside row with its source, number, count, via and checked date, and its own link". It expects a 2026 date with no year. The run was on 1 Jan 2027, when the page adds the year. Neither the test nor the code it checks is changed by this piece. It was left alone: the task says nothing else. It should be red on `main` too from 1 Jan 2027 (not run there).

## Done when
- 1, the sentence, its test and the area test: done.
- 2, minors 2, 3 and 4, and a row for minor 1: done.
- Counts in this file: done.
- Pushed: yes.
- No test runs any more: yes.

## Known limits
- Not looked at in a browser. `packages/ui-web` tests were not run: nothing there is changed by this repair.
- Two events with one name on the same day still read the same in the line. (No longer so since pxU3-fix4: the line gives the hour.)
- The branch this session was assigned does not follow the branch naming rule in `CLAUDE.md`. It was used because the session allows no other.

## What is left
- Land (the orchestrator).
- Mend the year-dependent test in its own small piece.

## Founder said
Nothing in this session.
