Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Fixed round 2's blocker (fresh drill failed on the Supabase image) and major (nightly and drill dumped the whole database, deploy.sh dumps app schemas only).
One shared schema list (schemas.sh) feeds the nightly backup and the drill; the scratch database is prepared like staging; the allow-list was set from a real run.
Files changed: infra/monitoring/schemas.sh (new), infra/monitoring/drill-scratch.sql (new), backup-drill.sh, nightly-backup.sh, test.sh, monitoring.env.example, .handover/plmon-fixe.md
Attempt 1 branch (claude/plmon-fixe-a1*): not found on origin, so nothing to copy. No analytics or migration change was needed; plan.ts and the b46_04 migration are unchanged and the earlier round found them clean.

| Finding | Change | Test |
|---|---|---|
| 1 blocker: fresh drill FAILs on the Supabase image | Scratch DB is prepared like staging (drill-scratch.sql: extensions, vault, grant set on parameter pg_trgm.word_similarity_threshold; managed schemas auth/realtime/storage copied structure-only), no migrations. Only app schemas restored. Default allow-list = the 4 harmless lines measured on the image: `schema "public" already exists` x1, `permission denied to change default privileges` x3. | test.sh part 3: "a fresh drill with the DEFAULT allow-list PASSES" on a throwaway DB built by test-db.sh (194 tables identical) |
| 2 major: dump scope differs from deploy.sh | schemas.sh (APP_SCHEMAS public private pseudo ranking wh_export staging_ops) sourced by nightly-backup.sh and backup-drill.sh; dumps use `-n` per schema; row counts only for those schemas | test.sh: "schemas.sh equals APP_SCHEMAS in deploy.sh" (reads oracle/p2stage), "nightly backup dry run names the app schemas only", part 3 "--from-latest ... nightly (app-schema) dump PASSES" |
| 3 minor (touched by the blocker's test) | Part 3 runs on the Supabase container when no local binaries exist; throwaway DB dropped at the end | part 3 itself |

Tests run and result:
- `heavy -- bash infra/monitoring/test.sh`: `Result: 28 passed, 0 failed` (part 1 incl. dry runs, part 3 on the real image all ok). Before the fix the review measured the same drill: FAIL "permission denied for table spatial_ref_sys".
- Drill dry run: part 1 test "drill: dry run touches nothing" ok. Health check fixtures ok.
- Throwaway databases dropped (checked: none left).
- Not run: packages/analytics vitest (not touched).

Self-check against the brief:
- Each blocker and major has a fix and a test: table above.
- No file outside the list changed: all files are under infra/monitoring/** and .handover/ (git diff --stat).
- Hand-over says Status: finished; committed (server: not pushed).
Known limits: deploy.sh lives on oracle/p2stage and is not on my list, so I did not edit it; schemas.sh says it must match, and test.sh compares them (SKIPs if p2stage is not in the repo). When p2stage is merged, deploy.sh could source schemas.sh. Minors 4-10 left as the brief says (fix only blocker and major). Old whole-database nightly dumps made before this change are not guaranteed to pass `--from-latest`.
What is left or risky: nothing else known.

## Founder said
nothing
