Round: check of the merge
Blockers: 0
Majors: 0
Minors: 2 new, both for the landing (7 older ones stay open, see below)
Tests: fail (1 old test in the plans late-close file; it fails the same on main without this branch. Everything else passes.)

Checked: the pfrankm-main branch (`...-slf34l`) at `c1d06b171`, merged locally with `origin/main` at **`f8a1fbb11b4fb37e497ab3b4265c415b81a990dc`**. The merge was not pushed.
Reviewer: a fresh session that did not write the code. Report only, nothing fixed. Made-up data only.

**Ready to land.** "Let Tilly pick" no longer locks a plan on a place that closed, or went back to opening soon, after the offer. The person gets another place instead.

`main` moved during this check, from `1a34c5bd4` to `f8a1fbb11` (a database step, one API test, phone screens). I merged again and ran every API test again on the newer one. The counts below are from that run, unless it says otherwise.

## The questions asked

| Question | Answer |
|---|---|
| Does it merge with main? | **Yes, but not cleanly.** Only `STATUS.md` clashes (minor 1). No code file clashes. |
| Is the code the same as the checked fix? | **Yes.** The five earlier commits are line for line the same as on the fix branch. After the merge, the code change is exactly the branch's own. |
| Does the fix of the old minor 1 work? | **Yes**, for closed for now, closed for good and opening soon. |
| Does its new test catch the fault? | **Yes.** With main's old file put back, the three new cases fail. |
| Is any limit loosened? | **No.** The tap refuses three more statuses and allows nothing new. |

## The fix of the old minor 1, tried further

In a scratch test on a real test database, deleted afterwards (first merge, `1a34c5bd4`):

- Every place in the area closes after the offer: the tap answers that nothing fits. No plan is kept. Same for all three statuses.
- The places open again within the 15 minutes: the first offer can be confirmed.
- Two taps at once on a closed place: both get another place, and no plan is made.
- A place whose status is "unverified" can still be picked, as before.

By reading: the status is checked inside the same database transaction that makes the plan, so a refusal leaves nothing behind. Only the confirm step uses this code.

## Findings

1. [minor, landing] `STATUS.md`, top. **The merge stops on a conflict there.** Both sides added an entry at the top. Keep both. Also change "brought onto main, waiting to land" in this part's heading to "checked and ready to land".

2. [minor, landing] `docs/OPEN-ITEMS.md`. **The seven minors left open are not listed there.** That file is where findings go when their work merges. Today they are only in the review file, with a pointer in `STATUS.md`. One has a date: old minor 3 must be fixed before the live web search key goes in. Add a row for each of 2 to 8 in `.review/pfrankm-c2.md`.

## Still open from the last check

Minors 2 to 8 of `.review/pfrankm-c2.md`. This branch does not claim to fix them. I did not try them again.

## Tests run

On the merge with `f8a1fbb11`:

- API main suite, in four parts, each on its own fresh database (1905 tests in all):
  - `Test Files  37 passed (37)`, `Tests  484 passed | 1 expected fail (485)`
  - `Test Files  37 passed (37)`, `Tests  399 passed | 5 expected fail (404)`
  - `Test Files  1 failed | 35 passed (36)`, `Tests  1 failed | 503 passed | 4 expected fail (508)`
  - `Test Files  36 passed (36)`, `Tests  508 passed (508)`
- API modules, each with its own settings:
  - ask: `Test Files  15 passed (15)`, `Tests  118 passed (118)`
  - takes: `Test Files  11 passed (11)`, `Tests  143 passed (143)`
  - seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
  - WhatsApp: `Test Files  10 passed (10)`, `Tests  82 passed (82)`
  - WhatsApp offline, with its real-database part on: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
  - advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
  - consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
  - freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
  - editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- API type check: no errors

On the first merge (`1a34c5bd4`). The newer commits change no file in these two packages:

- `services/agents`: `Test Files  52 passed (52)`, `Tests  2379 passed (2379)`
- `packages/ranking`: `Test Files  18 passed (18)`, `Tests  353 passed (353)`
- `packages/ranking` ratings, own settings: `Test Files  1 passed (1)`, `Tests  20 passed (20)`
- Lint of the API, the agents and ranking: no errors
- Type checks of the agents and ranking: no errors. The API's type check also passes on the newer merge.
- The new test with main's old file: `Tests  3 failed | 22 passed (25)`. With the fix, that file and the late-close file together: `Tests  1 failed | 57 passed (58)`, the one below.

## What fails on main too

1. `apps/api/test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off".
   - Merge: 1 failed, 32 passed. `main` at `f8a1fbb11`, alone on a fresh database: `Tests  1 failed | 32 passed (33)`. `main` at `1a34c5bd4`: the same, twice.
   - All runs were between 21:24 and 21:45 Nairobi. The test makes a plan 8 hours ahead, which is the evening cause `docs/OPEN-ITEMS.md` gives for this file. I did not run it in the daytime to prove it.
2. The ranking package's separate database tests cannot load their made-up data (`menu_items_menu_id_fkey`). Merge and `main` at `1a34c5bd4`: `Test Files  8 failed | 1 passed (9)`, `Tests  2 passed | 135 skipped (137)`. So these 135 prove nothing either way. This branch changes no SQL.

## Limits

- Not run: the web and phone apps, because this branch changes no file in them. No GitHub Actions.
- The builder's web size figures were not measured again.

## Rules

- 23 files changed, all in scope. No migration, workflow, personal data or secret. No AI credit in the commits or files.
- The branch name breaks rule 8. Drop or rename it at landing, as the hand-over says.
