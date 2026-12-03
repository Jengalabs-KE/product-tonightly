Status: finished
Model and effort I ran as: fable, medium
What I did: Made the merged tree (oracle/plwa 70c4876e4 + origin/main 7cf1cff0f) in my folder without committing it,
ran the four commands through the heavy gate, all green, then `git merge --abort`. No code change.
Files changed: .handover/plwa-dbtest.md (new)
Wiring files touched: none
Tests run and result: all four pass; see the block below.

## For the merge seat (copy this block)

- Repository: Jengalabs-KE/product-tonightly. Branch and tip tested: `oracle/plwa` 70c4876e4
  (70c4876e40363a39aeb98a0d6a213f8e14ef7a18).
- Merged in the working folder only (`git merge --no-commit --no-ff origin/main`, clean, no conflict) with
  `origin/main` 7cf1cff0f (7cf1cff0f51766b641809f68d2d6640914073c6b).
- When and where: 3 Dec 2026, 17:09 to 17:12 EAT, on the server jenga-cloud, local Supabase Postgres
  (container `supabase_db_tonightly`, port 54422, running and healthy).
- Set-up: `pnpm install --frozen-lockfile` (stopped at the end on "Ignored build scripts: esbuild, sharp", as
  expected; none approved), then `pnpm turbo run build --filter=@tonightly/api^...` (2 tasks successful).
- Every command ran from the repo root as `~/Work/repos/Jengalabs-KE/agency-plan/orchestrator/bin/heavy -- <command>`:

1. `pnpm --filter @tonightly/api exec vitest run --config src/modules/whatsapp/vitest.config.ts`: pass, exit 0
   ```
   Built tonightly_b22 from 48 migrations.
    Test Files  6 passed (6)
         Tests  50 passed (50)
   ```
   (The module README says 47; the number seen now is 50.)
2. `env PEOPLE_TEST_PG_URL=postgresql://postgres:postgres@127.0.0.1:54422/postgres pnpm --filter @tonightly/api exec vitest run --config src/modules/whatsapp/test-offline/vitest.config.ts`: pass, exit 0, 0 skipped
   ```
    Test Files  3 passed (3)
         Tests  25 passed (25)
   ```
3. `pnpm --filter @tonightly/api typecheck` (`tsc --noEmit`): exit 0, no output.
4. `pnpm --filter @tonightly/api lint` (`eslint .`): exit 0, no output.

- **No code change: merge 70c4876e4.**
- Tests run twice: none. Every command passed on its first run.

Self-check against the brief:
- Module database tests pass on 70c4876e4 merged with main on the server: command 1 above, 6 files and 50 tests
  passed, `origin/main` was 7cf1cff0f.
- 1:1 plan flow tests pass with the real SQL, none skipped: command 2 above, 25 passed (25), no skipped line.
- API typecheck and lint clean on the merged tree: commands 3 and 4, both exit 0.
- No merge of main committed and the folder is clean: after `git merge --abort`, `git status --short` printed
  nothing; `git log --oneline oracle/plwa..HEAD` showed only `f8f91d2f plwa-dbtest: started` (plus this
  hand-over commit).
- No code changed: no code change; the tip to merge is 70c4876e4.
- Hand-over says `Status: finished` and is committed: this file.

Known limits:
- `origin/main` moved during the fetch (761daea1 to 7cf1cff0f). The run is against 7cf1cff0f; if main moves again
  before the merge, this run does not cover the newer commits.
- Only the four commands in the brief were run: no full API suite, no `services/whatsapp` tests, no
  `supabase test db`.
- `people.migration.sql` is still not in `supabase/migrations` (limit 2 of the people hand-over); not this part.
- `tonightly_b22` was left as the test set-up built it.

What is left or risky: nothing for this part. The seat can merge 70c4876e4.

## Founder said
nothing
