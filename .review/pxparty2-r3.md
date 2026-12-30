# pxparty2, review round 3: short check of the one extra repair

Reviewed commit: 8e26fb7884705ef6075e9749279c2b83ea493210 (the difference from 757c25bb0, joined with main at 31dbdfcc9; and how it joins main today, d9959bbac)
Blockers: 0
Majors: 0 from this repair. The older one (finding 2 of round 2) is on main too, is not touched here, and has a true row.
Minors: 2
Tests: pass
Verdict: may it land: **yes**. One conflict must be settled while landing, in one test file (finding 1 here). The settled form was tried and is green.

The reviewer did not write this change. Report only: no code was changed. Made-up people and addresses only. Parties stay switched off. "Tried" means: tried in a copy that was thrown away.

## Question 1: is each finding of round 2 closed by its own trigger?

| Round 2 | Closed? | How it was seen |
| --- | --- | --- |
| 1, major: the host's sentence about who gets the address | yes | Approval switched off and somebody waiting: the host now reads "...who answer Going or Maybe.", in all 112 such states. With the old line back, the table is red for both kinds of host (64 and 48 states). A guest who waits keeps "...guests Amani lets in."; with that part taken out the table is red too (128 states). |
| 2, older major, main too | not closed, and not claimed | It has a row, marked as needed before parties are switched on. The row is true. |
| 3, older minor | not closed, and not claimed | It has a row. The row is true. |
| 4: no test for `&& !!code` | yes | Taken out: `1 failed, 97 passed (98)`, the new test. |
| 5: "has begun" and "blocked" missing in the table | yes | Both are crossed with everything, and who gets the address follows `seesDetails` of the server. If the server shows a blocked person the party, the table is red. If the stand-in for the database gives them the address too, the table names the address in 112 states. The other states that round 2 listed as missing are still not in the table; the hand-over does not say that they are. |
| 6: a wait that is too short | yes, for the test it named | With the renewal 60 ms late, that test and the two like it are red as they were at 757c25bb0, and all are green now: `27 passed (27)`. See finding 2 here for the rest of the file. |
| 7: "The host" inside a sentence | yes | The whole table was read with no name for the host: no sentence has the capital in the middle. Each of the seven places was put back alone, and each turns a test red. |

## Question 2: did this change break or open anything?

No.

- **Every page, before and after.** All 9872 states that the server can give were opened with the page of 757c25bb0 and with the page of 8e26fb788, and every sentence was compared. 112 states differ, all in one sentence: the host's, when approval was switched off and somebody waits. Nothing else changed for anybody, and the address is shown in the same states as before.
- That sentence is true in all 112, also when the party is closed, full or has begun, or the link is off. It says who can get the address at most.
- `apps/api` is not changed by the repair. The joining with main at 31dbdfcc9 is exactly what git makes by itself; nothing was slipped in.
- **Older tests.** None is weaker. The older `guest-watch` tests pass on the new page: `90 passed (90)`. The older table is red on the new page only for the host's sentence, which is the fault that was repaired (48 and 36 states).
- In the table a party that has begun is also past its RSVP date. So the table alone does not show that the start closes RSVPs. The server's own test does (`apps/api/test/parties/parties.test.ts:188`), so this is not a finding.

## Findings

### Minors

1. [minor, for the landing] `apps/web/test/ask-signed-in.test.tsx:188`. **It does not join main today without a conflict.**
   - Trigger: main at d9959bbac repaired the same test in another way after this branch was joined with it.
   - Smallest fix: in "renews an old sign-in first, then asks once with the new one", keep main's form. Keep `until` and its two other uses from this branch: main does not have those two, and with the renewal 60 ms late they are red on main.
   - Tried: `Test Files  7 passed (7)`, `Tests  176 passed (176)`, `types exit 0`, lint of the file exit 0. `docs/OPEN-ITEMS.md` joins by itself. No other file is in conflict.
   - Main too: no, it is about the joining.

2. [minor, main too, not from this change] `apps/web/test/ask-signed-in.test.tsx:243`, `:258`, `:293` and the two tests on a renewal that fails, under "a passing fault is not an ended sign-in". **Five more tests in this file still have the short wait.**
   - Trigger: a renewal that fails, with its answer 60 ms late. All five are then red. They were not seen red without that.
   - Smallest fix: `until`, as in the three that were repaired. Not tried.
   - Main too: yes.

## Tests

Tests: pass

Each was run once at 8e26fb788:

- Whole web app: `Test Files  234 passed (234)` / `Tests  3218 passed (3218)`, `vitest exit 0`
- The party files and the sign-in file alone: `Test Files  7 passed (7)` / `Tests  176 passed (176)`
- The table: `Tests  6 passed (6)`; `States crossed: 36864. The server can give: 9872.`
- Types: `types exit 0`. Lint: `lint exit 0`.
- Size check: `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.`, `size exit 0`

Red without its change, one thing taken out at a time:

| Taken out | Result |
| --- | --- |
| The old `letsIn` line back | `2 failed, 102 passed (104)` |
| `letsIn` without the guest who waits | red, the guest on the link |
| `&& !!code` | `1 failed, 97 passed (98)` |
| The capital back everywhere | `7 failed, 91 passed (98)` |
| The capital back in one place: thanks; address card; called off; asking about room; "So the host"; the sign-in words; no answer found | 1; 3; 1; 2; 1; 1; 1 failed |
| The server shows a blocked person the party; and gives the address too | red; red |
| The sign-in tests of 757c25bb0, renewal 60 ms late | the three repaired tests are red |

## Not checked

- No real browser was opened, and the real API and database were not run: the repair does not touch them. The database tests were not run, for the same reason.
- The whole web app was not run again on the joined tree, only the files named above and the types.
- The rest of the piece was not walked again, as the brief asks.

## Ready rows for docs/OPEN-ITEMS.md

The rows for findings 2 and 3 of round 2 are in the branch already. One new row:

| pxparty2-r3, 30 Dec 2026 (main too) | `.review/pxparty2-r3.md`, finding 2; apps/web/test/ask-signed-in.test.tsx | Five tests on a sign-in renewal that fails still wait only a short, fixed time, so they may fail on a busy computer. Wait until the page is so, with `until`, as the three repaired tests in the same file do. | minor |
