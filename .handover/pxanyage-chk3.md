# pxanyage-chk3

Status: finished
Model and effort: opus, high
Branch: `claude/pxanyage-chk3-uwf7an`
Report: `.review/pxanyage-chk3.md`

The age change is ready to land: no blocker and no major in it. The stack has one major of its own. Its night page tells people in the friends' test to call a real venue, and that makes one web test fail. It needs a two-line fix before the full test run.

## Founder said

Nothing was typed in this session.

## What changed

Only two files, both on this branch: the report and this hand-over. No product code. The merge of `origin/claude/pxanyage-fix2-6cel6w` (`50ffde0ea`) with `origin/oracle/stack-1224d` (`7debf0ce3`) stayed on this machine and was not pushed.

## Tests run

Tests: fail, because of the stack's web test.

```
API contract and neighbours  Tests  466 passed (466) | 477 passed (477) | 398 passed (398)
API contract, the other 14   Tests  66 passed (66) | 96 passed (96) | 63 passed (63)
API modules: ask 125, takes 143, whatsapp 88, advisory 39, consents 31, freshness 20, seen 20, editorial 6: all passed
notify                       Tests  278 passed (278)
notify, database             Tests  122 passed (122)
ranking                      Tests  353 passed (353)
ranking, database            Tests  138 passed (138)
plan engine                  Tests  273 passed (273)
contracts                    Tests  368 passed (368)
fixtures                     Tests  37 passed (37)
agents                       Tests  2687 passed (2687)
whatsapp service             Tests  870 passed (870)
web                          Tests  1 failed | 2597 passed (2598)
phone                        Tests  2183 passed | 2 skipped (2185)
store listing                Tests  73 passed (73)
admin, place history         Tests  3 passed (3)
site, app privacy            tests 11, pass 11, fail 0
SQL, shared                  total 5807 checks, 0 failed, 0 files with problems
SQL, notify                  total 27 checks, 0 failed, 0 files with problems
SQL, ranking                 total 299 checks, 2 failed, 1 files with problems
First screens: 62 measured, 0 over 300.0 KB; biggest /plans/... at 297.3 KB.
```

- The web failure is the same on the stack alone. The file passes on main.
- The last check saw the two SQL failures on plain main too. I did not run them on main again.
- The ranking database tests pass only with one database rule turned off in the throwaway database. The report says why.
- Type checks and lint on the changed files pass.

## Done when

- Fix hand-over and the last check read: yes.
- Fix merged locally with the stack, not pushed: yes. Five files conflicted; both sides kept.
- No place still shows 18+ things to a person who said under 18: yes for lists, pages, search, alerts and ideas. Three small leftovers are minors 2, 3 and 4.
- Nothing new asks an age, and a missing answer blocks nothing: yes.
- Nothing else breaks: not from the age change. The stack broke the night page note (major 1).
- Tests of changed files and neighbours, database tests of changed packages, type checks: run, except one admin database test that comes with the stack.
- Report with blockers, majors, minors and the tests line: yes.

## Known limits

- Tested in the test tools, not on a real phone or browser.
- `pwfix-history.test.ts` (admin, database) was not run.
- The new number for the database step was not tried.

## What is left

1. Fix the night page note in the stack (report, major 1).
2. Land the age change: renumber its database step after `20261224060300`, use `seq` in it (minor 1), and keep `{ forViewer: false }` on the event share card.
3. The merge session's full test run.
