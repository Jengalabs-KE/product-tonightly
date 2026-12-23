# Hand-over: pfgdelc-rev2 (review, round 2)

Status: finished
Model: Opus 5.6, effort high
Branch: oracle/pfgdelc-rev2-a1 (commit only, nothing pushed)
Report: `.review/pfgdelc-r2.md`

## Result

Verdict: minors only. No blocker, no major, 2 minor, 5 low. Round 1's three majors are fixed. It can land.

1. Before landing, rename the migration to 20261223210000. Main now has later numbers, so the Supabase tool refuses the old
   place without `--include-all`. Our own scripts go by file name and work either way.
2. On the phone, a guest who changes their name while the payer's split screen is open keeps the old name in the chat after
   deleting. One-line fix in `apps/mobile/src/features/night/data/liveSquareUp.ts:52`.
3. Four of round 1's low findings are still open, as the fix brief said. The tester notice in
   `docs/legal/19-tester-privacy-check.md` becomes untrue once this lands.
4. No page links to `/my-data` yet.

## Notes

- **My mistake:** my first test run had `TEST_DATABASE_URL` set but not `TEST_DB_NAME`, so it rebuilt the shared default test
  database `tonightly_api_test` (at about 07:45) from the merged tree. Nobody was connected when I looked just after; I cannot say
  whether someone was before. It now also holds this change's migration. The next API test run without its own name rebuilds it.
- No code was changed. I merged main into my folder without committing, tested, and undid it. My temporary tests are deleted.
- My databases `tonightly_pfgdelc_rev2` and `tonightly_pfgdelc_rev2b` are dropped. `fastsetup db create` refuses this project,
  as in round 1, so I used `apps/api/scripts/test-db.sh`.
- Main moved four commits while I tested. The merge is still clean; those four were not tested with this change.

## Founder said

Nothing.
