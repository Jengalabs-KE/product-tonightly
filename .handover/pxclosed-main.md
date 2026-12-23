# pxclosed-main: the closed-place fix, brought onto main

Status: finished
Branch: `claude/pxclosed-main-merge-68bbuy`, from `origin/main` at `40d5c1d1a`
Model and effort: opus, effort as launched (the brief asked for medium)

## What changed

The part's own two commits (`33a5b9f9a` and `13f83117e`) were replayed on main. Nothing of pf20 was brought: main has it. The part's hand-overs and its clean check (`.review/pxclosed-c2.md`) came too.

What people get is in `.handover/pxclosed.md`: "Lock it now" says why no place can win and what to do, "I decide" warns about a closed place, and a called-off vote says so on its link.

## What I settled

| Where | Main had | The part had | Now |
|---|---|---|---|
| `plans/loop.ts` | all votes, for an honest lock line | the reasons a place can't win | both |
| `plans/routes.ts`, joining | one shared rule for who can still join | "This plan was called off." | the called-off words first, then main's rule |
| `guests/routes.ts` | a new first argument on the guest card, and a late-lock check | the called-off card and "Closed at the plan's time" | both |
| `IDecideHome.tsx` | "Change the place", and new words for a place no longer listed | the closed warning, beside the old words | main's words, plus the warning |
| `contracts/guests.ts` | a note on signed-in people | a note on called-off plans | both notes |
| "I decide" page test | main's new views | three closed views | both lists |
| `tests/journey/README.md` | the same fact in other words | an older line | main's text |
| Plan page snapshots | main's | the part's | made again: 3 new, 17 changed only in generated field ids |

**One real clash: an event page that gives a day but no time** (`services/agents/src/finder/extract.ts`)

- Main reads the day as the start (pf20's last fix). The part kept it as words for the curator. Both cannot be true.
- I kept main's reading and main's test.
- I kept the part's rule for everything else: a start the page does not back up is kept as words, not deleted. Two new test cases cover it.
- The part's own test for a day alone is gone.

## Did any behaviour change beyond keeping both?

- The part's rule for a day alone is not brought over (above). Main does not change there.
- A guest who takes back their typed words on a called-off vote plan now gets the called-off card. On main they got "link gone". This follows from the two changes meeting. Read in the code, not tested.
- Nothing else.

## Tests run

All tests of each changed package, as the task names them. The API ran in three parts, each on a fresh local database (143 migrations).

```
huddle-engine     Test Files  20 passed (20)               Tests  273 passed (273)
contracts         Test Files  26 passed (26)               Tests  357 passed (357)
agents            Test Files  51 passed (51)               Tests  2378 passed (2378)
API, part 1 of 3  Test Files  49 passed (49)               Tests  614 passed | 1 expected fail (615)
API, part 2 of 3  Test Files  1 failed | 48 passed (49)    Tests  10 failed | 614 passed | 9 expected fail (633)
API, part 3 of 3  Test Files  48 passed (48)               Tests  663 passed (663)
API WhatsApp      Test Files  10 passed (10)               Tests  82 passed (82)
web               Test Files  1 failed | 157 passed (158)  Tests  1 failed | 2490 passed (2491)
web first screens First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.9 KB.
```

- API tests beside their modules: ask 118, takes 143, advisory 39, consents 31, freshness 20, seen 20, editorial 6. All passed.
- Phone, `src/features/plan` (not changed, but it reads the same contract): Tests 165 passed | 2 skipped (167).
- Plan page: 295.6 KB of 300 KB. Guest page: 278.8 KB. Plans list: 294.6 KB.
- Types: clean for huddle-engine, contracts, agents, API, web and phone. Lint: clean on the changed files of each changed package.

### What failed, and main

- **`plans-late-close.test.ts`, 10 tests: main fails the same 10.** I ran the file on an untouched copy of main at the same hour. The tests plan a dinner "8 hours from now". After about 4pm in Nairobi that is tomorrow, and another closing rule applies.
- To check this code with the part in it, I ran those 10 with a dinner 4 hours away (a throwaway edit, not committed). 9 passed and 1 failed, and main gave the same 9 and the same 1.
- **`pf27fix.test.tsx`, "a refused refresh": failed once in the full web run**, with other suites running beside it. Alone: Tests 53 passed (53). The part's builder and checker both saw one-off failures in this file. I did not run it on main.

## Done when

- Branch from main with only this part's work: done.
- Both behaviours kept where they clash: done, except the day-alone case above, where only one can hold.
- All tests of each changed package, the API WhatsApp tests, type checks: run. The failures are listed above.
- Plan page under 300 KB: yes, 295.6 KB.
- Say what fails on main too: done.

## Known limits

- `/me` is 0.1 KB under the page limit. The next change that adds to it will fail the check.
- On main, a day with no time is stored as midnight UTC, which is 3am in Nairobi. The part's first review warned about this. It is worth its own small fix.
- The closed warning on "I decide" offers "change the time" but not "change the place", which main added later. The button is just below it.
- The four minors in `.review/pxclosed-c2.md` are still open.
- Not run: other packages, the browser journeys, the database's own SQL tests (no migration changed). No page was looked at by eye.

## Left

- Land it.
- Make `plans-late-close.test.ts` pass at any hour. It is main's own test, so I left it.
