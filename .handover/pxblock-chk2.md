# pxblock-chk2: blocking a person, check of the repair, round 2

Status: finished
Ran as: the model and effort the brief sets, unchanged (no name here, as the brief asks). Branch: the one this session was given. Its name breaks decision 146: rename it when merging.

Report: `.review/pxblock-r2.md`. **May it land: no.** Blockers 0, majors 1, minors 5.

## What was found
- Round 1's majors and minors are closed, except major 2, which is half closed: the number is held back in the API and on the phone, but the web bill page was not changed with it. A person on the web who owes and gets no number has no way to say they paid. The fix is small and on one page.
- No name and no number crossed a block in any answer tried, except in one narrow case the repair's hand-over already lists.
- A third person's answers were the same, letter for letter, before and after the block.
- The numbers of the three database steps are still free. Main has not moved since the repair joined it.

## What changed
Only `.review/pxblock-r2.md` and this file. No code. The throw-away tests are not committed.

## Tests
All on 5856adbab, which holds main 27ffd33b4. Each part had its own throw-away database.

```
Database rules (pgTAP), all 79 files     5944 ok, 0 not ok
API contract tests, part 1 of 3          Test Files  31 passed (31)             Tests  484 passed (484)
API contract tests, part 2 of 3          Test Files  1 failed | 29 passed (30)  Tests  1 failed | 437 passed (438)
API contract tests, part 3 of 3          Test Files  30 passed (30)             Tests  382 passed (382)
The red file again, with the line test   Test Files  2 passed (2)               Tests  70 passed (70)
Cost map (services/agents)               Test Files  2 passed (2)               Tests  61 passed (61)
Phone app, whole, nothing beside it      Test Files  183 passed (183)           Tests  2818 passed | 2 skipped (2820)
Web, night and bill pages                Test Files  9 passed (9)               Tests  140 passed (140)
Old name, store listing, age rating      Test Files  3 passed (3)               Tests  87 passed (87)
```

Without the repair, the new tests are red: 21 of `pxblock-places`, 4 more with the two checks of minor 7 taken out, 1 on the phone, 1 for the old name.

The one red contract test reads the clock twice. It is main's own, and was green in 4 runs after (minor 6 of the report).

## Done when
- The report is pushed: yes.
- No test runs any more: yes. The database is stopped too.

## Known limits
- No real phone, no browser, no real push or WhatsApp.
- Lint, the messages package and the API tests outside the contract folder were not run, apart from the line test.

## What is left
- The fix of major 1 on the web bill page, then a look at that page alone. Or Nilay's word that it may stay as a listed limit.
- At landing: the three step numbers again, the branch name, and the pxblock row in `docs/OPEN-ITEMS.md` (line 74).

## Founder said
Nothing.
