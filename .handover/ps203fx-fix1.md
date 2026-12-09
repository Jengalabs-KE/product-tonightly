Status: finished
Model and effort I ran as: Sonnet 5.5 (sonnet), medium
What I did: Rewrote the test comment above the fetched_at line (tie = either row may win; names the lower-confidence gap).
Changed "calls a day" to "calls per answer-cache file" in cost-map.ts and in the build hand-over quote.
Replaced the false "no source change is lost" sentence in the build hand-over with the true one.
Files changed: supabase/tests/ps203_place_kinds_test.sql (comment lines only), services/agents/src/guardrails/cost-map.ts (one string), .handover/ps203fx-build.md, .handover/ps203fx-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: pass. "Test Files 1 passed (1)", "Tests 54 passed (54)".
- `pnpm --filter @tonightly/agents typecheck`: pass (tsc --noEmit, no errors).
- `pnpm --filter @tonightly/agents lint`: pass (eslint ., no output).
- pgTAP file not run: no Docker or Supabase in the cloud. Only comment lines changed.
Self-check against the brief:
- Test comment: it now says either row may win on a tie and names the lower-confidence gap. `git diff` of the SQL file shows 6 added comment lines and 3 removed comment lines; no SQL statement or assertion changed.
- Cost-map: grep for "calls a day" in services/agents and in .handover/ps203fx-build.md found nothing. The cost-map test passes (54/54).
- Build hand-over: the "no source change is lost" sentence is gone and replaced by the true one.
- Migrations: `git diff --stat` lists no file under supabase/migrations/.
- Agents package: all three commands pass (above).
- Gap named below as needing its own task.
Known limits: pgTAP not run here (comment-only edit). I did not look into whether other files repeat the "later reload wins" claim; I only changed the files listed in the brief.
What is left or risky: The lower-confidence reload gap (review finding 1) needs its own task, which I did not start. The fix is a new migration where a source's newest value replaces its older ones (or the recompute ranks only each source's newest value), plus pgTAP cases for a lower-confidence reload and for a sort after one. The bug is older than ps203fx, but ps203 makes it common because it writes our category value on every place it sorts as everyday.

## Founder said
nothing
