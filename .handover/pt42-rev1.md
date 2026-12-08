# Hand-over: pt42 review, round 1

Status: finished
Model: opus, effort: high
Branch: claude/pt42-rev1-a1-d6xiwi (from origin/oracle/pt42 at cca83341)
Report: .review/pt42-r1.md. 8 findings: 0 blockers, 2 majors, 4 minors, 2 lows. Tests: pass. Verdict: fix needed.

## Round 1 earned (decision 144 (6))
- The build brief's "Done when", with a test for each edge case: present. The builder's self-check maps each line to a test (unit, screen or database contract).
- `.handover/pt42-build.md` pastes the test output of what the diff touches: yes. The count lines are there for mobile, web, notify and contracts. Lint and typecheck are given as "pass (all 5 Done)", not as full output. I accept that as pasted.
- Self-check and known limits: both present, plus "What is left or risky".
Result: round 1 was earned.

## Build "Done when", line by line
- Web and phone show Bolt, Uber and Little for going home, with no venue as drop-off and no made-up parameter: holds. `rideLinks(v, { home: true })` gives Uber `setPickup&pickup=my_location` only, and plain bolt.eu and little.africa.
- "Share my trip" names the venue being left, with no home address or live location: holds. `shareTripMessage` on web and phone: the venue name only, or "leaving now".
- A ping notifies only members still in who have not said they're home, never the sender or someone who left: holds in the code (state `in`, not home, not the sender). See finding 6 for "maybe" and finding 2 for guests, who are counted but get nothing.
- A second ping inside the limit, and two at once, send nothing more and say why: holds. The Plan row is locked `for update`, and the upsert is conditional. The screens say "You can ask again at …".
- A non-member, an undecided or called-off Plan, or one not yet started cannot ping: holds for these cases. Finding 3: a decided Plan with no window counts as started at once, and there is no end time.
- When everyone is home the ping is not offered: holds. The screens use `askOffer`; the server answers `nobody_to_ask` and does not use up the limit.
- No location is sent or stored: holds. The route has no body, the table has no place column, and the payload is planId, askerId and firstName.
- The existing "I'm home safe" behaviour and tests are unchanged: holds in the code and in the tests. But every night read now needs the new table, so finding 1 (shared migration version) can break it on deploy.

## Answers to the brief's "Look for"
- Lock and ask row: two taps at once are safe. A failed notification insert rolls back the ask row (one transaction). "Nobody to ask" writes no row. A push that fails later still uses up the 30 minutes (acceptable). How long after the night: the server allows it for ever (finding 3); the screens allow it until midnight after the morning after.
- Delivery: push only, `planCap: "outside"`, `staleAfterMin: 30`. Quiet hours are skipped only until 12 hours after the start (`tonight.afterH`). After that the ask is deferred and dropped, while the screen says it was sent (finding 4). Before that, past midnight works as the builder's hand-over says.
- "Still in" means state `in` only: findings 6 and 2.
- Migration version: finding 1. RLS: on, with no policy, service key only, and added to the coverage test's service-only list. Account deletion and download my data: `asked_by` is a foreign key to users, so `private.user_columns()` finds it for export and deletion. `on delete set null` is fine.
- Database contract test: I read it against the code. Its three assumptions hold. `agreed_window` is a plain tstzrange with no check; `setMyState` refuses only cancelled, expired or happened Plans, so "maybe" and "out" work on a booked Plan; `joinPlan` by link puts people in as `in`. A stranger gets 404 from `requireMember`. It was not run (no database here).
- pt41 conflicts: finding 7. The three test files conflict; the screens and the coverage SQL merge cleanly (checked with `git merge-tree`).

## Tests run (targeted, here in a cloud container; no database)
- `pnpm install --frozen-lockfile`: linked, exit 1 on ignored build scripts (esbuild, sharp), as expected.
- Built ui-web, analytics, fixtures, geo, huddle-engine and payments with `pnpm --filter … run build`: all Done.
- `pnpm --filter @tonightly/mobile exec vitest run src/features/night`
  `Test Files  8 passed (8)` / `Tests  141 passed (141)`
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/night/vitest.config.ts"`
  `Test Files  3 passed (3)` / `Tests  84 passed (84)`
- `pnpm --filter @tonightly/notify exec vitest run test/templates.test.ts test/config-catalogue.test.ts test/policy.test.ts test/phone-link.test.ts`
  `Test Files  4 passed (4)` / `Tests  135 passed (135)`
- `pnpm --filter @tonightly/contracts exec vitest run`
  `Test Files  4 passed (4)` / `Tests  31 passed (31)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts test/coverage.test.ts`
  `Test Files  2 passed (2)` / `Tests  13 passed (13)`
Could not run (and not counted): the database tests: apps/api/test/contract/night-ask-home-safe.test.ts, night-homesafe.test.ts, wiring2.test.ts and supabase/tests/001_coverage_test.sql. They need Postgres on the server.

## Founder said

(nothing in this session)
