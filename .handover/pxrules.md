# PXRULES hand-over

Status: finished

Ran as: the model the brief names, effort medium. (No model name here: the brief and CLAUDE.md rule 8 forbid naming a vendor or tool.)
Branch: `claude/scorecard-guest-count-b466gg`, the one this session was given, from `origin/main` at `40d5c1d1a`. Its name does not follow CLAUDE.md, so rename it when landing.

## Founder said

Nothing typed in this session.

## What changed

All in `loadLoop`, `apps/api/src/modules/plans/loop.ts`. No rule, engine code, contract or database step changed.

1. **The shorter trip now breaks a tie.** Each member with a known start point is marked `hasStartArea`, and each place carries the members' `travelMinutes` the server had already worked out. Guests have no start point. With fewer than 2 known, the step is still skipped.
2. **The size check counts everyone.** `scoreAll` gets `groupSize` from `headCountOf` (`card.ts`), the plan's one head count: the number set by hand, else members and guests who are in. A place too small can no longer win, and the organiser cannot pick it with "Just pick" (the answer is the 409 that was there already).

Tests:

- New: `apps/api/test/contract/plans-group-size.test.ts`, 5 tests through the server.
- `apps/api/test/scenarios/sc-04.test.ts`: the shorter-trip test was kept as a known failure (`it.fails`). It is a normal test now.

## Failing first

Before the fix, both files together: `Test Files 2 failed (2)`, `Tests 4 failed | 6 passed (10)`. The four: 2 members and 4 link guests; the count set by hand; the shorter trip (new file); the shorter trip (sc-04). After the fix: `Test Files 2 passed (2)`, `Tests 10 passed (10)`.

## Tests run, with the fix

- API, every `test/contract/plan*` file: `Test Files 1 failed | 27 passed (28)`, `Tests 1 failed | 506 passed (507)`. See "The one failure".
- API, `test/guests` and the plan and pitch files at the top of `test/`: `Test Files 19 passed (19)`, `Tests 249 passed (249)`
- API, `test/scenarios` and `test/integration`: `Test Files 17 passed (17)`, `Tests 170 passed | 9 expected fail (179)`
- API, `guest-gone-pitches`, `member-gone-pitches`, `vote-totals-own-vote`, `votes-keys`: `Test Files 4 passed (4)`, `Tests 45 passed (45)`
- Huddle engine: `Test Files 20 passed (20)`, `Tests 272 passed (272)`
- Module, WhatsApp: `Test Files 10 passed (10)`, `Tests 82 passed (82)`
- Module, WhatsApp offline, with its real-Postgres part switched on: `Test Files 4 passed (4)`, `Tests 29 passed (29)`
- Module, takes: `Test Files 11 passed (11)`, `Tests 143 passed (143)`
- Module, ask: `Test Files 15 passed (15)`, `Tests 118 passed (118)`
- Module, seen: `Test Files 2 passed (2)`, `Tests 20 passed (20)`
- Module, advisory: `Test Files 3 passed (3)`, `Tests 39 passed (39)`
- Module, consents: `Test Files 1 passed (1)`, `Tests 31 passed (31)`
- Module, freshness: `Test Files 2 passed (2)`, `Tests 20 passed (20)`
- Module, editorial: `Test Files 1 passed (1)`, `Tests 6 passed (6)`
- Type checks: API and huddle engine clean. Lint: clean for `loop.ts` and the two test files.

Not run: the rest of the API suite, as the brief says.

### The one failure

`plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". It fails the same way with `main`'s own `loop.ts` put back (run twice, about 21:00 in Nairobi). `STATUS.md` already lists tests in this file that fail in the evening on main. Run the file again in the daytime when landing.

## Done when, line by line

- `loadLoop` passes `hasStartArea` and `travelMinutes`: **done**.
- `scoreAll` in `loadLoop` gets the one head count, guests and a count set by hand included: **done**.
- Both tested through the server, each failing first: **done**.
- No other rule changed: **done**.
- API tests of plans, guests and scenarios, huddle engine, all API module tests, type checks: **run**; all pass but the one evening failure above.
- This hand-over: **done**.

## Known limits

- **The fit score can still be asked with the member count only** in other places: `plans/list.ts` and `pitches/room.ts` (which place gives way on a full list) and `plans/tilly-pick.ts`, `pitches/candidates.ts` and `ask/suggest.ts` (suggestions). So a place too small for the guests can still be suggested or kept on the list; it cannot win. The brief named `loadLoop` only, so they are unchanged.
- **Older plans** (not the group loop) decide by another path, `lock.ts`, which this work did not touch or check.
- **A place already leading can drop out** when guests join or the count is raised by hand. That is the rule working, but the group sees the leader change.
- "The shorter trip" line is now shown to groups for the first time in real use. In a group of 2 it hints at where the other person starts. The words are the engine's own and were not changed.
- A count set by hand below the people going lets a smaller place win. The count set by hand is the count, as on the card.
- `scripts/db-start.sh` stopped on this fresh machine (it misreads a missing Docker network, as `idecide-fix2` noted). I made the network by hand; the script is unchanged.

## What is left

- A check of this work, then landing.
