Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] services/agents/src/guardrails/cost-map.ts:186 (same quote in .handover/ps203fx-build.md:20) The new wording "at most CATEGORISE_DAILY_CALLS (default 500) calls per answer-cache file" drops the day. The code counts calls per UTC day and keeps that count in the answer-cache file: `day = today or datetime.now(UTC).date().isoformat()` (`categorise.py:373`), `calls_on(day)` / `count_call(day)` keep one count per day key and drop older days (`categorise.py:298-302`), and the cap check is `cache.calls_on(day) >= daily_calls` (`categorise.py:426`). `test_categorise.py:225` shows the count starting again the next day. So the line now reads as one total per cache file, while the real limit is 500 calls a day for as long as the file lives, and it starts again at 0 with a new, lost or unreadable cache file. Round 1's suggested text ("per answer-cache file") was itself inexact. Suggested fix: "at most CATEGORISE_DAILY_CALLS (default 500) calls a UTC day, counted in the answer-cache file (a new or lost cache file starts the count again)". The build hand-over's leftover "The daily cap (500 calls of up to 20 places each)" (`.handover/ps203fx-build.md:20`) is true to the code (`BATCH_SIZE = 20`, `categorise.py:50`) and is not a finding.
Tests: pass
Verdict: minors only

## Round 1 findings

- Round 1 major (lower-confidence reload; false "no source change is lost" claim): fixed as far as this part can fix it. Proof: `.handover/ps203fx-build.md:17` now says "a reload at lower confidence can still lose to the older value ... the gap needs its own task"; `supabase/tests/ps203_place_kinds_test.sql:54-59` say on a tie "either row may win (the recompute has no tie-break)" and name the gap as "Known gap, not covered here"; `.handover/ps203fx-fix1.md` ("What is left or risky") carries a clear note for a new task (new migration plus pgTAP for a lower-confidence reload and a sort after one). A search of `services/`, `supabase/` and `.handover/` for "no source change is lost", "later reload wins" and "reload is newer" finds only the corrected sentence and the hand-overs quoting the old one. Checked against `recompute_place_fields` (`20261130100800_b08_09_data_jobs.sql:50`): `order by licence_rank, confidence desc nulls last, fetched_at desc`, no key after `fetched_at`. The comment matches.
- Still open (not a finding against this part): the lower-confidence reload gap itself is not fixed here and still needs its own task (a new migration plus pgTAP).
- Round 1 minor (`cost-map.ts:186`, "calls a day"): fixed as asked. "calls a day" is gone from `cost-map.ts:186` and from the build hand-over quote. But the new wording is also inexact (finding 1 above).
- Round 1 low (`ps203_place_kinds_test.sql:56`, "the old one stays the winner"): fixed. Line 55 now says "on a tie either row may win (the recompute has no tie-break)".

## What was checked

- Scope: `git diff --stat 4abab45c..oracle/ps203fx` lists only `.handover/ps203fx-build.md` (2 lines), `.handover/ps203fx-fix1.md` (new), `services/agents/src/guardrails/cost-map.ts` (1 string) and `supabase/tests/ps203_place_kinds_test.sql` (comment lines only). Nothing extra.
- Migrations: `git diff --exit-code ed80b95e..oracle/ps203fx -- supabase/migrations` is empty. The ps203 migration is unchanged.
- SQL file, lines 40-65: the diff removes 3 lines and adds 6, every one starting with `--`. No `/*` block comment, no stray character. The `update public.place_field_values set fetched_at = now() - interval '1 day' where place_id = pg_temp.k('1');` line, the `update public.places set subcategory = 'event_venue' ...` line and the test-9 assertion `select ok(pg_temp.pending(pg_temp.k('1')), 'a place whose source category changed is sorted again');` are byte for byte the same as in round 1. The assertion still tests what it says: with the earlier rows dated a day back, the new `event_venue` row wins on `fetched_at` (same licence, both confidence null), so the place's source category changes and it is pending again.
- Rules: no secrets, client data or hard-coded paths in the diff; no workflow change; no `main` change; nothing touches the data plan (rule 1).

## Tests run

- `timeout 900 pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: `Test Files 1 passed (1)`, `Tests 54 passed (54)`.
- `timeout 900 pnpm --filter @tonightly/agents typecheck`: `tsc --noEmit`, exit 0, no errors.
- Not run: `supabase/tests/ps203_place_kinds_test.sql`. This cloud machine has no Docker daemon (`/var/run/docker.sock` missing) and no Postgres server. The diff to that file is comment lines only, so I judged it by reading lines 40-65 (see above).
- No CI or workflow was run (rule 11). The full suite was not run.
