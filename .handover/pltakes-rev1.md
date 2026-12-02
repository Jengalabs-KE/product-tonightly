# Hand-over: pltakes rev1 (review round 1)

Status: finished
Model and effort I ran as: opus (Opus 5.5), effort high
Kind: review, fresh session (did not write this code)

## What I reviewed
- The branch `oracle/pltakes` at 9ded673, compared with `main` at b30247422 (`git diff b30247422...origin/oracle/pltakes`, 26 files). My local `oracle/pltakes` ref was out of date, so I reviewed `origin/oracle/pltakes` in a separate worktree.
- The build hand-over `.handover/pltakes-build.md`. The rules and the K20 timing in plan/12, plus docs/product/04 and 11 on "Did you go?". The push side in services/notify (`produceReviewNudges`, Activity, push caps). The night module (`PUT /plans/:id/night/went`).
- I could not find the build brief file in this repo, so I checked against the Done-when lines in the review brief.

## Round 1 earned? Yes
- The brief has a Done when, with a test for each line. The builder pasted full test and lint results for the API, phone and web. The self-check and known limits are in its hand-over.

## Result
Report: `.review/pltakes-r1.md`. There are 9 findings: 0 blockers, 1 major, 7 minors, 1 low. Verdict: fix needed.
- The major: "asked once" fails across channels. The in-app ask comes 3 hours after the start, and the 10:00 push "How was it?" never checks whether the person already answered. That includes a person who said "No, I didn't go".
- The main minors:
  - Nobody can reach the in-app ask yet: the card is not on any screen and the web page is not linked.
  - The timing and the check-in rule differ from K20.
  - The Plan Take screen asks before the night has started.
  - The card's "Not now" is permanent.
  - The web photo route re-reads the Take for every photo, using up a shared rate limit.
- Photos by signed upload work: the paths are safe, the order is kept, the read links are signed and the web route checks type and size. Quick review, criteria, tags, reactions and moderation are B30's, and their tests are green.

## Checks I ran (cloud container, local Supabase in Docker)
- The API, all tests (`TEST_DB_REUSE=1 pnpm test`): 19 test files and 198 tests, all passed.
- The API Takes module (`npx vitest run --config src/modules/takes/vitest.config.ts`): 6 test files and 94 tests, all passed.
- The phone app, all tests (`pnpm test`): 23 test files and 408 tests, all passed.
- The web app, all tests (`pnpm test`): 13 test files and 139 tests, all passed. The web Takes tests on their own config: 1 test file and 13 tests, all passed.
- Typecheck and lint for the API, phone and web apps: each exited 0.
- These match the builder's numbers. I did not run `next build`. I did not run CI (rule 11).
- Problems in this container, not caused by this change:
  - `TEST_DATABASE_URL` was set to a database from another project, so I unset it.
  - `apps/api/scripts/test-db.sh` failed to copy the managed schemas: the storage and realtime dump refers to the `private` schema before the migrations create it.
  - I built the test databases with `TEST_DB_FROM_TEMPLATE=1` instead, pausing the other stack containers for a moment so the copy could run.
  - I started `dockerd` myself and created the Supabase network by hand, because `scripts/db-start.sh` failed when the network was missing.

## Founder said

(nothing)
