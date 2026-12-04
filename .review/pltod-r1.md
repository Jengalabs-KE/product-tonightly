Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [low] apps/mobile/src/features/me/__tests__/b17Fake.ts:163 The same stale test double fix1 fixed in the Plan fake is still here: the fake `GET /crews/:id` answers a crew with no `usualDay`, which `Crew` has required since e2b56e5 (packages/contracts/src/crews.ts:19). It does not fail today (Me screens.test.tsx: 39 of 39 pass), but it no longer matches the contract, and fix1 did not look for other fakes with the same cause. Suggested fix: add `usualDay: null` here too.
2. [low] apps/api/test/contract/wiring.test.ts:91 The API wiring test no longer checks "an event that starts later tonight" (fix1 says so). That case is still covered one layer down: packages/ranking/test/db/feeds.test.ts:132 runs Events tonight at a fixed 19:00 Nairobi against fixture events that start 20:00 to 22:00 (packages/fixtures/src/events.ts:72), and packages/ranking/test/client.test.ts:5 checks `tonightEnd`. The wiring test's job is the route-to-ranking wiring, which a live event proves. Suggested fix (optional): if the API layer should keep the case, seed a second event at `ranking.tonight_end(now(), 'Africa/Nairobi') - interval '30 minutes'`, which falls inside tonight at every hour.
Tests: pass
Verdict: minors only

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per case: yes. The fix1 hand-over self-check maps each brief item to a run (both tests at 04:30 and 12:00, causes, no product change, whole files green).
- Builder's test and lint output: partly. Test results are pasted as summaries with the failing assertion text and pass counts. Typecheck and lint are stated as "clean", not pasted. Acceptable for a fix that changed two test lines.
- Self-check and known limits: yes (lost "later tonight" case, hand-started faketime Postgres, `Date` pin not usable for the whole mobile file).
- Scope of runs: targeted files plus api and mobile typecheck and lint, not the full suite. For a fix-only task that touches one line in each of two test files this is the right size, and CLAUDE.md rule 11 asks for lean runs. Not a finding.

## Review

1. Only tests changed. `git diff --stat e7010886 oracle/pltod` lists `.handover/pltod-fix1.md`, `apps/api/test/contract/wiring.test.ts` (1 line plus a comment) and `apps/mobile/src/features/plan/__tests__/fakePlanApi.ts` (1 field). No product code, no assertion changed.
   The feed is right to leave out an event after 05:00 when asked between 00:00 and 05:00. docs/product/20-explore-and-things-to-do.md:168: "Tonight before 05:00 means the night in progress, from now to 05:00." The SQL window is `[at, ranking.tonight_end(at))` (supabase/migrations/20261205130000_plfeeds_event_collections.sql:505 and 20261201120200_b25_03_feeds.sql:294), and `at` comes from the Node clock (packages/ranking/src/client.ts:141).
2. Clock soundness. The event now runs `[now() - 10 min, now() + 4 h)`. The pool keeps an event when `starts_at < tonight_end(at)` and `ends_at > at` (20261201120200_b25_03_feeds.sql:274). `tonight_end(at)` is always after `at`, so the start test holds at every hour; the end test holds while the database and Node clocks are within 4 hours of each other. Just after 05:00 (say 05:05), the event started at 04:55, in the old night, but it is still live and `tonight_end` is the next 05:00, so it is shown, which matches "live now" in the spec. Run at 05:05 below.
3. Nothing weakened: see finding 2.
4. Mobile cause confirmed. Commit e2b56e5 (plg3m3, 04:23 +0300 on 4 Dec, inside the window the failure was reported in) added `usualDay: UsualDay.nullable()` to `Crew`. The pre-fix fake fails at a faked 12:00 Nairobi with the same assertion, so it is not a clock failure. The screen under test is given a fixed `now` (screens.test.tsx:62).
6. No secrets, client data, personal data or hard-coded paths in the diff. No unrelated changes.

## Tests (targeted only, each under `timeout 900`)

Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`; `tsc -p tsconfig.build.json` in huddle-engine and geo, and also in analytics, fixtures and ranking (the mobile file does not load without their `dist`). Postgres 16.16 with PostGIS 3.4.2 and pgvector 0.8.7 (PGDG), pgTAP; stand-in auth, realtime, storage and vault schemas; all 56 migrations applied. `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/tonightly_api_test TEST_DB_REUSE=1`. Clock: `LD_PRELOAD=libfaketimeMT.so.1 FAKETIME='@2026-12-04 HH:MM:SS'` on Node, and on Postgres started by hand with `pg_ctl` under the same variables. Printed clocks are below; the container's real clock read about 05:43 to 06:00 Nairobi.

| Run | Node printed (vitest "Start at", UTC) | Postgres `now()` in Nairobi | Result |
|---|---|---|---|
| API wiring.test.ts, fixed, 04:30 Nairobi | 01:30:00 | 04:30:02 | pass, 16 of 16 |
| API wiring.test.ts, pre-fix (e7010886), 04:30 | 01:30:00 | 04:30 | fail, 1 of 16: `expected [ …(2) ] to include '<eventId>'` at wiring.test.ts:93 (cause confirmed) |
| API wiring.test.ts, fixed, 05:05 Nairobi | 02:05:00 | 05:05:01 | pass, 16 of 16 |
| API wiring.test.ts, fixed, 12:00 Nairobi | 09:00:00 | 12:00:01 | pass, 16 of 16 |
| Mobile plan screens.test.tsx, fixed, 04:30 | 01:30:00 | n/a | pass, 15 of 15 |
| Mobile plan screens.test.tsx, fixed, 12:00 | 09:00:00 | n/a | pass, 15 of 15 |
| Mobile "starts a plan with the crew", pre-fix fake, 12:00 | 09:00:00 | n/a | fail: `expected 'Just you for now…' to contain 'Friday crew'` (not the clock) |
| Mobile Me screens.test.tsx (for finding 1), real clock | 02:45:58 | n/a | pass, 39 of 39 |

A first API run at 04:30 had 11 failures in `signIn`, caused by my stand-in `auth.users` lacking columns (`instance_id`, `aud`, ...). After adding them the file passed; that first run says nothing about fix1. The pre-fix files were checked out only for the two runs above and restored at once; nothing else changed in the tree.

## Notes

- Not a finding against fix1, no fix asked: the mobile night screens test "failed I've paid" failed once under load and passed 3 of 3 alone. Not re-run in this review. Worth watching for a timing (waitFor timeout) flake if it recurs.
- fix1's "what is left" is fair: other API tests set times with database `now() + interval`; none I found reads the Events tonight window, so none should hit the 04:00 to 05:00 gap.
