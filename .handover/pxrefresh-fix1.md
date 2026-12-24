# pxrefresh-fix1: a lost answer while signing in again

Status: finished
Ran as: the model the brief set, effort medium.
Branch: `oracle/pxrefresh-fix1-a1`, from the cloud branch tip `53c5b475b`. Nothing pushed.
Merged `origin/main` at `dfcf13d55` (23 Dec 2026), no conflicts, its own commit.

## What people get

A phone that lost the answer to a sign-in renewal still stays signed in. An old key is no longer treated more loosely than on main in the two cases the review found.

## Findings of `.review/pxrefresh-r1.md`

| Finding | Answer | Test that failed first |
|---|---|---|
| 1, major: after a lost answer, one holder could stay in while the other was signed out | Closed. When an answer is sent again, the hash of the old key is kept for the life of the session. If that key comes back after a further renewal, the session ends for everyone (`reuse`) and the audit record says so. Every such key is kept, not only the last. | Three, in `apps/api/test/auth/refresh-lost-answer.test.ts` ("one that was answered twice ..." at 1 second and 1 hour, "every one that was answered twice ...") |
| 2, minor: for 10 seconds the old key worked although the new one was already used | Closed. A second try works only while the new key is unused. Otherwise 409, as on main. | One, same file ("inside 10 seconds, but the new one was already used ...") |
| 3, minor: the hand-over said too much for a public repository | Closed. `.handover/pxrefresh.md` now has the trade-off in plain words, and its wrong claim is corrected. One test name and comment were reworded too; that test checks the same as before. | Text only, no test |

## Database step

- `20261224020800_pxrefresh_01_lost_answer.sql` had not landed, so it was changed in place: one more column (`resent_refresh_hashes`, hashes only) and one index for it.
- **Its number is given at landing.** Main now has steps up to `20261224060300`, so it needs a later one.
- It must run before the new API starts.

## Tests

Each part ran through the server's gate on its own database, dropped afterwards. Made-up data only.

New tests on the code before the fix: `Tests  4 failed | 19 passed (23)`. The four are the ones named above.

On the fixed code:

| What | Files | Tests |
|---|---|---|
| Lost-answer and sign-in files | `2 passed (2)` | `52 passed (52)` |
| API, all, part 1 of 4 | `38 passed (38)` | `504 passed \| 1 expected fail (505)` |
| API, all, part 2 of 4 | `38 passed (38)` | `410 passed \| 5 expected fail (415)` |
| API, all, part 3 of 4 | `38 passed (38)` | `538 passed \| 4 expected fail (542)` |
| API, all, part 4 of 4 | `1 failed \| 36 passed (37)` | `3 failed \| 517 passed (520)` |
| The failed file of part 4 again, on a free port | `1 passed (1)` | `39 passed (39)` |
| ask | `16 passed (16)` | `124 passed (124)` |
| takes | `11 passed (11)` | `143 passed (143)` |
| seen | `2 passed (2)` | `20 passed (20)` |
| whatsapp | `10 passed (10)` | `82 passed (82)` |
| whatsapp offline, with the real SQL | `4 passed (4)` | `29 passed (29)` |
| advisory | `3 passed (3)` | `39 passed (39)` |
| consents | `1 passed (1)` | `31 passed (31)` |
| editorial | `1 passed (1)` | `6 passed (6)` |
| freshness | `2 passed (2)` | `20 passed (20)` |
| Phone `src/shell` | `25 passed (25)` | `341 passed (341)` |
| Phone against the real API | `2 passed (2)` | `7 passed (7)` |

- Database tests, all: `Files=72, Tests=5718`, `Result: PASS`.
- Type checks (`tsc --noEmit`): API and phone, exit 0. Lint: API, and the one phone file changed, exit 0.

**The three failures in part 4** are in `test/auth/tester-codes.test.ts`. The test starts the API on the fixed port 5187, and another program on this server has held that port since 3 December (`node proxy.mjs` in `/tmp/fix1`). It was not stopped, because it is not this session's. The whole file passes from a throwaway copy with only the port number changed. The test in the repository is unchanged. It was not run on plain main; the cause is the port.

## Not reached, and what to know at landing

- **Main moved after the merge.** It is at `232fbb6a3`, 28 commits further. These newer commits are not in this branch and were not tested with it. A trial merge gives **one conflict, in `apps/api/src/app.ts`**: main changed the body limit and added `venueOutlet`, right where this branch adds `markRotationSeen`. Keep both: main's new lines, then `app.use("*", markRotationSeen(deps));`, still before every route. Run the sign-in tests, main's new `test/auth/link-crowd.test.ts` and the type check again after that merge.
- The phone's full suite did not run: only a comment in `src/shell/session.ts` changed there.
- `fastsetup db create` refuses this project ("needs no test database"), so the databases were made with the repository's own `apps/api/scripts/test-db.sh`.
- `CLAUDE.md` still calls the repository private; the review says GitHub shows it as public. That file is outside this part.
- Someone should look at the program on port 5187: it makes that test fail for every session on this server.

## Founder said

Nothing from Nilay by name. One message came in this chat, signed as the orchestrator:

- 24 Dec 2026, about 01:03 EAT: "Orchestrator (order 104): your tests now have a better place in the line, but only for a wait started from now on. Your build has waited since midnight under the old rules. Please stop only YOUR OWN waiting after-landing.sh build command (by its own process id; pxrefresh has two, one in red) and start the same command again at once. Change nothing else. Then run your tests as planned and finish. End with Status: finished in the hand-over as soon as they are green."
  - Done: both waits stopped by process id and started again.
