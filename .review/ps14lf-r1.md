# ps14lf review, round 1

Round: 1
Findings: 0
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean

## What was reviewed

`git diff 6178424d..oracle/ps14lf` (tip 64dafb71): two lines added to `FREE_NETWORK_FILES` in
`services/agents/src/guardrails/cost-map.ts`, plus `.handover/ps14lf-build.md`. Nothing else changed:
the admin module and the test's scan are untouched (`git diff --name-only` lists only those two files).

## Round 1 was earned (decision 144 (6))

- The brief has a definition of done with a test for each point. Yes.
- The builder ran the touched test and pasted its result in `.handover/ps14lf-build.md` (54 of 54). Yes.
- The builder's self-check is there, with its known limit (no failing run seen first). Yes. I ran
  that missing "before" run myself (below), so the limit is closed.

## Are the two reasons true?

- `apps/api/src/modules/admin/auth.ts`: true. Its only outbound call is `checkStaffToken`, one GET to
  `${ADMIN_AUTH_URL}/auth/v1/user` with the anon key and the staff token (line 42), 10 s timeout, no
  redirects. `loadAdminAuth` returns null while either setting is empty, and `runAction` then refuses
  before any call (index.ts:86). Hosted auth is billed per active user, not per call, so "no fee per
  call" holds. No model call or paid tool is imported or reachable.
- `apps/api/src/modules/admin/index.ts`: true. It makes no outbound call. The scan flags it only for the
  type `fetch?: typeof fetch` (line 35); it passes `opts.fetch` to `checkStaffToken` (line 93). Its other
  work is our own database (`deps.db`) and rate limiter. No model call or paid tool.

## Other files ps14 added

Checked every file ps14 added or changed (`git diff --name-status cee1baed 6178424d`):
- In the scanned folders (`apps/api/src`, `services/*`): only `admin/auth.ts`, `admin/contract.ts`,
  `admin/index.ts` and `app.ts`. `contract.ts` and the `app.ts` change make no outbound call.
- Outside the scan, by the test's own design: `apps/admin/src/collections/run.ts` calls our own API
  (`/admin/actions/...`); `apps/web/src/consumer/lib/collections.ts` makes no fetch;
  `ops/tools/seed_demo_collections.py` runs `psql` through `docker exec` only (no network module).
  None reaches a paid tool or a model.

## Merge into main

`git merge-tree --write-tree origin/main oracle/ps14lf` (main 0d9fafc6): no conflict. Main's two new
`FREE_NETWORK_FILES` lines (bake-off `pacing.ts`, `compare.ts`) sit higher in the same block. I built
the merged tree as a local, unpushed commit in a scratch worktree and ran the cost-map test there:
54 of 54 pass. The worktree was removed afterwards.

## Tests and checks run

- `timeout 900 pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts` on oracle/ps14lf:
  1 file, 54 passed.
- The same test on the merged tree (main + oracle/ps14lf): 54 passed.
- The same test at 6178424d (before the change), "every line is true" only: fails with exactly
  `admin/auth.ts` and `admin/index.ts` "makes outbound calls and is not a listed adapter". So the test
  was red before and the fix is what turns it green.
- `pnpm --filter @tonightly/agents typecheck`: pass.
- `pnpm --filter @tonightly/agents lint`: pass.
- Full suite: not run (not asked for). No CI started.

## Notes (not findings)

- The orchestrator's merge commit 64dafb71 says "Merge claude/ps14lf-build-a1-...". The repo's
  `CLAUDE.md` rule 8 (decision 146) bars the vendor name in commit messages and branch names. The
  builder did not write it and it is outside this diff; earlier ps14 merges carry the same pattern.
  Worth a look by whoever lands the work.
- The `// Our own Supabase Storage` comment above the block already covered entries that are not
  Storage before this change; the new lines follow the existing pattern. Style only.
