# pxvenueage-fix1

Status: finished

Ran as: the model the brief set, effort medium. 24 Dec 2026.
Branch: `pxvenueage-fix1-dolg8i`. Holds `ff0b403e2` (the checked branch) and `origin/main` at `1c6f4ed8b` (with pxanyage and stack-g).
Fixes: `.review/pxvenueage-chk.md` (on the review branch), the major and the minors.

## Founder said

Nothing typed in this session.

## What changed

Main already had the venue rule in its code: it came with pxanyage. So main's code was kept in both code conflicts. Compared with main, this branch now adds:

- **Finding 1 (major), test and note.** `apps/api/test/contract/plans-event-venue-age.test.ts` follows decision 60. People say "I'm under 18" with the switch in Me, and the words are "you told us you're under 18". New: for all 8 pairs of limits, two people who said nothing can pick the event, and the plan option carries the limit. `STATUS.md` says the same rule. `.handover/pxvenueage.md` has a note at the top saying what is out of date.
- **Finding 2 (minor), code.** `apps/api/src/modules/places/routes.ts`: when an 18+ venue is hidden, its event's page still says 18+, and is not opened for someone who said they are under 18. The event list had the same gap, so it leaves the event out for them too. Without this the list would show an event whose page then refuses them.
- **Finding 3 (minor).** The "missing answer" words in comments and test names are corrected.
- **Finding 4 (minor).** Nothing to change. See "Note for landing".
- **Finding 5 (minor).** Already closed on main: things to do take the stricter of the two limits in the plan rule, the page and the list.

No database step. No screen code changed.

## Tests run

On the final code (main at `1c6f4ed8b` merged in), local throwaway databases, made-up data.

```
API, all tests, part 1 of 3   Test Files  57 passed (57)   Tests  798 passed (798)
API, all tests, part 2 of 3   Test Files  57 passed (57)   Tests  822 passed | 9 expected fail (831)
API, all tests, part 3 of 3   Test Files  57 passed (57)   Tests  780 passed (780)

API modules, each with its own settings
advisory           Tests  2 failed | 37 passed (39)
ask                Tests  145 passed (145)
consents           Tests  31 passed (31)
editorial          Tests  6 passed (6)
freshness          Tests  20 passed (20)
seen               Tests  20 passed (20)
takes              Tests  154 passed (154)
whatsapp           Tests  101 passed (101)
whatsapp offline   Tests  39 passed (39)
```

- **The 2 advisory failures are main's, not this branch's.** Plain main at `1c6f4ed8b` gives the same: `Tests  2 failed | 37 passed (39)`. They are the two "Let Tilly pick" tests in `src/modules/advisory/test/tilly.test.ts`. stack-g made `plans/tilly-pick.ts` read the staff pause first, and this test's fake database does not answer that read. Before stack-g was merged in, all 39 passed. Not fixed here: outside this task.
- The new hidden-venue test catches the fault: with main's route file put back, `Tests  1 failed | 20 passed (21)`.
- Type check of the API: clean. Lint of the two changed code files: clean.
- The brief's top rule says no full suite, and its task asks for all tests of each changed package. The task names them, so they were run. The API is the only package changed.
- Not run: web, phone and huddle engine tests (nothing changed there).
- These ran early in the morning, Nairobi time. The review's evening failure in `plans-late-close.test.ts` did not show, and was not looked into.

## Done when

- Current main merged: yes.
- The major fixed: yes.
- The minors fixed if small: yes, as above.
- All tests of each changed package run: yes, all pass.
- All API module tests with their own settings run: yes, 2 fail, the same on plain main.
- Type checks: clean.
- This hand-over: yes.

## Known limits

- **Things to do at a hidden venue** still lose the venue's limit on their page and in their list (`activities/routes.ts` joins live places only). Read, not run. Same small gap as finding 2.
- **Today's trending events** read the venue's limit as the visitor, so a hidden venue's limit may be missed there too (`places/today.ts`). Read, not run.
- For someone who said they are under 18, a full event list can come back a few short when it held events at hidden 18+ venues.

## Note for landing

- Land as one squashed commit. Old commit `ee88c297f` holds ignored files (package links and a database log, no secrets), and the next one takes them out.

## What is left

- An independent check of the small code change in `places/routes.ts` (age rule, high-risk).
- Someone to mend the two advisory tests on main.
- A yes or no on closing the same gap for things to do and Today.
