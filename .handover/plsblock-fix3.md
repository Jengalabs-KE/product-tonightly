Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Renamed the two plsblock migrations to versions after every version on main and on every open branch (SQL unchanged, 100% renames). Checked there is no duplicate version. API typecheck is clean.

Files changed:
- supabase/migrations/20261206130000_plsblock_01_comment_blocks.sql -> 20261211150000_plsblock_01_comment_blocks.sql (git mv)
- supabase/migrations/20261206130100_plsblock_02_plan_messages.sql -> 20261211150100_plsblock_02_plan_messages.sql (git mv)
- .handover/plsblock-fix3.md (new)
No test file named the old versions (`git grep 20261206130` only finds past hand-overs and reviews, which stay), so no test needed a change.

Wiring files touched: none

Tests run and result:
- Version check. `git log --remotes --diff-filter=A --name-only -- supabase/migrations` (every migration file any remote branch ever added) shows the newest versions in use are: 20261208123000 (main, pbp41b_01), 20261208140000 (ps11), 20261208171000 (ps14), 20261209130000 (pbp96), 20261210120000 (plg3k, newest). 20261211150000 and 20261211150100 are used by no other branch.
- `git ls-tree --name-only origin/main supabase/migrations/` plus my two files, cut to 14-digit versions, `sort | uniq -d`: pass, printed nothing.
- `git diff -M --stat origin/oracle/plsblock HEAD -- supabase/migrations`: pass, two renames, 0 lines changed.
- `pnpm install --frozen-lockfile`: all 1192 packages installed, but pnpm exits 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not approved). This is an environment setting, not caused by this change.
- Built `@tonightly/huddle-engine` and `@tonightly/geo` (the typecheck failed first on "cannot find module" for both).
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no output).
- `git log --merges origin/oracle/plsblock..HEAD`: no merge commit (I never merged or pulled main).

Database tests owed (for the batched server gate; I did not run them):
- Build a test database from `origin/main`'s migrations plus the branch's two renamed plsblock files (`20261211150000_plsblock_01_comment_blocks.sql`, `20261211150100_plsblock_02_plan_messages.sql`), in version order (`apps/api/scripts/test-db.sh`). Every migration must apply.
- pgTAP: `supabase/tests/plsblock_01_comment_blocks_test.sql` and `supabase/tests/plsblock_02_plan_messages_test.sql` on that database (the check had 11 of 11 and 10 of 10).
- `pnpm --filter @tonightly/api exec vitest run test/contract/plsblock.test.ts` on that database (the check had 20 of 20).

Self-check against the brief:
- No version twice: the `uniq -d` check printed nothing.
- Both new versions are later than every version on main (newest 20261208123000) and every other branch (newest 20261210120000), and unused: see the listing above.
- SQL unchanged: `git diff -M --stat` shows two renames, 0 lines.
- No file names the old versions apart from past hand-overs and reviews: `git grep 20261206130` shows only `.handover/*` and `.review/*`.
- API typecheck clean: pass.
- No merge commit: the check printed nothing.
- Database tests are listed as owed, and nothing here says they passed.

Known limits:
- No database was available, so the SQL has not been applied in the new order. I read it instead (step 3).
- I scanned branch versions from the commit history of all fetched remote branches, not from each branch's current tree. That also catches versions a branch added and later renamed, so it is stricter, not looser.
- The `pnpm install` exit code is 1 (ignored build scripts, see above); the install itself completed.

What is left or risky:
- Step 3 (objects between the old and new versions): the two files only replace one policy each, `take_comments_read` on `public.take_comments` and `plan_messages_member_read` on `public.plan_messages`, and do not define tables or functions. Main files with versions between the old (20261206130000) and new (20261211150000) numbers that mention those tables: only `20261208123000_pbp41b_01_good_for.sql`, which has a `delete from public.plan_messages` inside a deletion-job query string. It changes neither policy, so the new order gives the same result. No other file in that window mentions `take_comments`, and none redefines either policy (both policies were created in 20261130100400 and 20261130100600, before the window).
- Main's migration versions again, just before the merge: main's newest at this time is `20261208123000_pbp41b_01_good_for.sql`. Open branches reach 20261210120000 (plg3k_01_organiser_note), 20261209130000 (pbp96), 20261208171000 (ps14), 20261208140000 (ps11). Main keeps moving, so list `git ls-tree --name-only origin/main supabase/migrations/` once more right before merging. If a branch lands at 20261211150000 or later first, rename again.
- `TRACKER.md` line 172 may still name the older versions (flagged by fix1b); it is outside my allowed files.

Blocked on (only if blocked): n/a

## Founder said
nothing
