# pxunit1-rev

Status: finished

Review of the pxunit1 branch at 2612212ca, round 1 of 1. Report: `.review/pxunit1-r1.md`.
Model and effort: as set in the task brief (effort high). The model name is not written here, because the repository bars
naming AI tools.

## Result
It may land: yes. Blockers 0, majors 0, minors 7. Six of the seven are on main too; one is a gap in the list of test files
in the new hand-over.

## What changed
Two files on this branch: the report and this hand-over. No code, no test and no document of the product was changed.

## Tests run
```
reviewed, fresh install, pnpm test:unit      Test Files  19 passed (19)              Tests  172 passed (172)
one test broken, root pnpm test (exit 1)     Test Files  1 failed | 19 passed (20)   Tests  1 failed | 172 passed (173)
one test broken, root pnpm check (exit 1)    Test Files  1 failed | 19 passed (20)   Tests  1 failed | 172 passed (173)
base, tests/unit                             Test Files  2 failed | 17 passed (19)   Tests  2 failed | 170 passed (172)
reviewed + trial lines, two word tests       Test Files  2 failed (2)                Tests  2 failed | 11 passed (13)
base + trial lines, two word tests           Test Files  2 failed (2)                Tests  2 failed | 11 passed (13)
ranking, newly included                      Test Files  1 passed (1)                Tests  20 passed (20)
ui-web, newly included                       Test Files  2 passed (2)                Tests  21 passed (21)
admin claims, newly included                 Test Files  1 passed (1)                Tests  45 passed (45)
admin collections, newly included            Test Files  5 passed (5)                Tests  47 passed (47)
```
The red runs are red on purpose, except the base, which is red without this change. The WhatsApp service build stops on
the base and passes on the reviewed commit.

## Done when
1. Fresh install, `pnpm test:unit`, and root `pnpm test` red with a broken test: done, yes.
2. No test weaker, skipped or looser: done. The old name and a drink are each red. One sentence with only "drink" and
   "bar" was not caught, on the base as well (minor 3).
3. Each storage key never shown: done, yes for all four.
4. Every store answer read beside its files: done, each is so. Three facts behind them are a little wider than the code
   (minors 4, 5 and 6).
5. List of test files that no run takes: done. Not whole; the missing ones are named (minor 2).
6. Report pushed, no test running: done.

## Known limits
- No database here, so the database tests were read and not run. Root `pnpm test` was not run to its end.
- In this container turbo could not start the package manager's launcher. A link in the scratch copies solved it.
- The branch name was assigned to the session and does not follow the repository's naming rule.

## What is left
The seven ready rows at the end of the report, for the open-items list. Minors 4 and 5 come first: they matter before the
lower alcohol answer is chosen.

## Founder said
Nothing.
