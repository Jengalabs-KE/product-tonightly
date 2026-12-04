Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Merged origin/main into the branch. Took main's `sql.ts` whole and removed the pbp96 tracking plan migration, because main's pbp32 migration already holds the same plan plus "trending".
Pointed the pgTAP test header at the pbp32 migration and added one check that the three feed lists hold "trending" and "explore".
Files changed:
- supabase/migrations/20261209130000_pbp96_01_tracking_plan.sql (deleted; no new migration)
- packages/analytics/src/sql.ts (now main's, no diff from origin/main)
- supabase/tests/pbp96_tracking_plan_test.sql (header line and one new check)
- .handover/pbp96m-fix1.md
(The merge also brings in main's other files unchanged.)
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/analytics test`: pass. `Test Files  5 passed (5)` / `Tests  124 passed (124)`; `plan.test.ts` holds 14 tests (counted in the file), all in this run.
- `pnpm --filter @tonightly/analytics lint`: pass, no output.
- `pnpm --filter @tonightly/analytics typecheck`: pass, no output.
- Not run here (need the database): `supabase/tests/pbp96_tracking_plan_test.sql` (with the new check) and the other plan pgTAP files. The server must run them: `bin/heavy -- supabase test db` on a scratch database built from the collected branch.
Self-check against the brief:
- Migration gone, no new one: `git diff --stat origin/main` lists only `.handover/*`, `.review/pbp96m-r1.md` and the pgTAP file.
- `sql.ts` is main's: `git diff origin/main -- packages/analytics/src/sql.ts` is empty. `git grep '^<<<<<<<' -- packages supabase` printed nothing.
- `plan:sql` equals main's pbp32 block: I diffed its output (111 lines) against lines 7 to 117 of `20261207130000_pbp32_trending_feed_tracking.sql` (111 lines). The diff printed nothing.
- The 11 pbp96 events (alert_muted, alert_unmuted, experiment_shown, explore_viewed, good_for_tapped, handoff_made, not_for_me, trending_tapped, watch_ended, watch_made, why_opened): `grep -c` of them as event keys in the plan output printed `11`. "trending" is in the `feed` list of feed_viewed, card_impression and card_tapped (seen in the output).
- pgTAP file names the pbp32 migration (line 3) and checks "trending" and "explore" in the three feed lists.
Known limits:
- The pgTAP file, never run, is unverified against a database; the new check is plain `@>` on jsonb.
- The brief's Part-Token check (`372b077..HEAD`) also lists main's own commits that came in with the merge; they cannot carry the token. My own commits (checked with `--first-parent`) all carry it. If collect checks every commit, this part needs a squash on its side.
- `pnpm` printed `ERR_PNPM_IGNORED_BUILDS` (esbuild) on install; the scripts still ran.
What is left or risky: The server's database gate must run the plan pgTAP files. Nilay signs off on the fixed version (high-risk branch).

## Founder said
nothing
