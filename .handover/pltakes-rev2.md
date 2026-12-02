# Hand-over: pltakes rev2 (review round 2)

Status: finished
Model and effort I ran as: opus (Opus 5.5), effort high
Kind: review, fresh session (did not write this code)

## What I reviewed
- `oracle/pltakes` at 166af0b. As the brief says for round 2, I read only the fix since round 1: commit 49c3e30 (fix1b). It changes `services/notify/src/producers.ts` and `services/notify/test/db/producers.test.ts`.
- The round 1 report `.review/pltakes-r1.md` and the hand-overs for build, rev1 and fix1b.

## Was the round earned?
- Partly. The fix and its self-check are in the fix1b hand-over, and it says plainly that the new database test was not run (there was no Docker in its container). That one test is the only test of the fix, and it fails (finding 1).

## Result
Report: `.review/pltakes-r2.md`. There are 2 findings: 0 blockers, 1 major and 1 minor. Tests: fail. Verdict: fix needed.
- Round 1 major ("asked once" across channels): the code fix is right. A person who answered, was shown the in-app ask, or wrote a Take from the Plan gets no "How was it?" push. I checked all three by hand. But its test fails on the branch, because of a wrong assertion in the test, not in the producer. That is finding 1, a major: the fix has no passing test.
- Finding 2 (minor): the fix makes round 1 minors 5 and 6 worse. Showing the question without an answer now also cancels the morning push.
- Round 1 minors 2 to 9 were left alone, as the fix brief said. They go to OPEN-ITEMS.

## What happens next
This is round 2 of a normal build, so it is the last allowed round. The major is fixed and then gets one targeted check (`.review/pltakes-c1.md`). The fix is in the test file only: correct Kevin's assertion and add the "Yes" and "wrote a Take" cases. Then run test:db on the server. No blocker was found, so Nilay does not need to be told under decision 144.

## Checks I ran (jenga-cloud, through the heavy gate)
- `pnpm install --frozen-lockfile`: ok. The ignored-build-scripts message is expected.
- services/notify `pnpm test:db` on my own database `tonightly_b24_rev2`: **1 failed, 55 passed** (4 files). The failure is `producers.test.ts > the morning after, already asked in the app`: "expected [ 'review_nudge' ] to deeply equal []" at line 136.
- A throw-away edit of that test, with a corrected Kevin assertion plus a "wrote a Take" case, run on the same database: 1 passed. Reverted with `git checkout`. My database was dropped afterwards.
- services/notify `pnpm test`: 5 files and 134 tests, all passed. `pnpm typecheck`: exit 0. `pnpm lint`: exit 0.
- I did not rerun the API, phone or web suites, because fix1b did not touch them. I did not run CI (rule 11).
- One oddity: between two of my runs, `public.plan_night` was missing from my own test database. A clean rebuild brought it back. This is not caused by this change. It may be another session on the shared Postgres server.

## Founder said

(nothing)
