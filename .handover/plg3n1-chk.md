# Hand-over: plg3n1 chk (targeted check 1 after fix1b)

Status: finished
Model and effort: opus, high
Branch: claude/plg3n1-chk-a1-z493t5 (holds origin/oracle/plg3n1 at 7961533f)

## Result

Report: `.review/plg3n1-c1.md`. Check 1: Fixed 3, Still open 0, Tests: pass.

1. Major 1 (cap proof) is fixed. The suppressed rows carry an allowed reason, and earlier rows are spread over earlier days. Every held case asserts the cap's own text. The organiser's 5, and the first reply as the fifth, are proven with a control case. The lifecycle check that could not fail is gone.
2. Major 2 (three plan reminders) is fixed. A plan gets the day-before reminder if made ahead, else leave-now. Leave-now is skipped only when that person has a live day-before row for the same start time. Parties are unchanged.
3. Major 3 (table lost held) is fixed. Exactly four types skip the 3-a-day plan limit: `plan_table_lost`, `plan_helper_request`, `plan_repick_answer` and `plan_checkin`. No other limit changed.

No new blocker or major from fix1b's diff. One minor, not counted: the mobile Reminders view (`apps/mobile/src/features/night/logic/reminders.ts`) still lists "2 hours before" and "leave now" for every plan.

## Tests (count lines)

- notify unit tests (6 files): "Test Files  6 passed (6)", "Tests  160 passed (160)"
- `pnpm --filter @tonightly/notify test:db` (NOTIFY_DB_REUSE=1, fresh tonightly_b24): "Test Files  6 passed (6)", "Tests  82 passed (82)"
- apps/api `plans-lifecycle.test.ts` (TEST_DB_REUSE=1, fresh tonightly_api_test): "Test Files  1 passed (1)", "Tests  17 passed (17)"
- typecheck notify and api: pass
- Mutation check (source restored, nothing committed): "Tests  4 failed | 31 passed (35)" and "Tests  1 failed | 117 passed (118)", so the tests catch both fixes when broken.

## Known limits

- Scratch Postgres 16 with stand-in auth, realtime and vault schemas, PostGIS 3.4, and pgvector 0.8.0 built from source. Not the hosted stack; nothing of it is in git.
- The container presets `TEST_DATABASE_URL` to port 5432. The API test needs it set to the 54422 URL, or all 17 fail on connection.

## Founder said

(nothing)
