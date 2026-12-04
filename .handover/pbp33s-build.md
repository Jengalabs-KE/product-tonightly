Status: blocked
Model and effort I ran as: sonnet, high
What I did: Ran step 1 (check that every row in After is on `main`). Found pex30 is not merged, so I wrote no code. Pushed only this hand-over.
Files changed: .handover/pbp33s-build.md
Wiring files touched: none
Tests run and result: none run (blocked before any code)
Self-check against the brief: not started. None of the "Done when" lines can be checked yet.
Known limits: none
What is left or risky:
- The whole row is left. It needs `ranking.window()` and `ranking.explore()` from pex30, and they are not in the database on `main`.
- The row owns a migration (the spec doc 21 names `20261208120000_pbp_01_trending_windows.sql`), but this brief's "Files this part may touch" has no `supabase/migrations/` path. When it is released again, the brief must add `supabase/migrations/20261208120000_pbp_01_trending_windows.sql` (or the next free stamp after pex30's migration) to the allowed files. The migration is where the window and area columns go on `ranking.trending_lists`, and `ranking.trending_feed()` takes a window.
- `trendingJob.ts` still has a comment saying `jumpHeld` is stored "once the database has its column (row pbp33)". That column is part of this row's migration.

Blocked on:
- `pex30` is not merged to `main`. I fetched `origin/main` (694d007, 60 commits). `git log origin/main --oneline | grep -E "\((pbp32b?|pex30)\)"` finds only `db796e5 ... (pbp32b)`. There is no `(pex30)` commit.
- `supabase/migrations/20261207120000_pex_04_explore.sql` (pex30's migration in the plan row) is not in `supabase/migrations/` on `main`, and no `ranking.window` or `ranking.explore` function is defined in any migration there.
- `packages/ranking/src/explore.ts` exists, but it is only the pure TypeScript window rules (`resolveExploreWindow`). It makes no database call, so the job has no shared windows to read.
- pbp32b is on `main` (`db796e5`). Only pex30 is missing.
- No `.handover/pex30-*.md` or `.handover/pbp32*.md` exists on `main` either.

## Founder said
nothing
