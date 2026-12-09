# Review: pdigfx, round 2 (resolve diff)

Reviewer: fresh cloud session, opus, effort high. Not the builder and not a resumed session.
Reviewed: `oracle/pdigfx` at `75cc80a4`. I read only the resolve diff, `git diff 493cee35 75cc80a4 -- services supabase`.
The merge commit `493cee35` has parents `91db1382` (^1, this branch) and `8e23aa9a` (^2, main). Their merge base is `0d9fafc6`.

Round: 2
Findings: 0
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean

## 1. Conflict markers: none left

- `git grep -nE '^(<<<<<<<|=======|>>>>>>>)( |$)' 75cc80a4` over the whole tree printed nothing.
- `git grep -nE '(<<<<<<<|>>>>>>>) '` on the two files (markers at any indent) also printed nothing.
- The resolve diff removes the 3 marker lines in `cost-map.ts` and the 3 in `001_coverage_test.sql`. It adds back one comma in the SQL file (see 2b). Nothing else changes.

## 2. Each side kept once: yes, in both files

### 2a. `services/agents/src/guardrails/cost-map.ts`, `PYTHON_NETWORK_FILES`
- `guard.py` (this branch) is at line 185 and `categorise.py` (main) is at line 187. Each appears exactly once (`git grep`).
- `git diff 493cee35^2 75cc80a4`: the only change is the 2 `guard.py` lines from this branch. Main's entries, before and after, are unchanged.
- `git diff 493cee35^1 75cc80a4`: the only changes are main's own additions. Those are `categorise.py`, `wikidata.py`, two `PASS_THROUGH_FILES` lines and two `FREE_NETWORK_FILES` lines. The branch's entries are unchanged, and none are dropped or doubled.
- Valid TypeScript: every entry ends with a comma, and the quotes and the two-line key/value layout match the lines around them. `tsc --noEmit` passes (see 4).

### 2b. `supabase/tests/001_coverage_test.sql`, service-only `set_eq` list (lines 69-87)
- The six `discovery_trend_*` tables are on lines 83-84 (tag_days, venue_days, area_days, own_posts, targets, runs). `plan_album_photos` is on line 86. Each appears exactly once.
- The branch line used to end with `'discovery_trend_runs'],`. It now ends with `'discovery_trend_runs',`. The array closes once, after `'plan_album_photos']`. That is followed by the message string and `);`, so the `set_eq(query, array[...], 'msg')` call is well formed.
- `git diff 493cee35^2 75cc80a4`: the only change is the branch's 3 lines (comment and six names). `git diff 493cee35^1 75cc80a4`: the only change is main's comment and `'plan_album_photos'`, plus the moved `]`.

## 3. Plan count: right (no fixed count to move)

- There is no `plan(N)` in `001_coverage_test.sql`. Both parents and the merge use `select * from no_plan();` (line 4), and the file ends with `finish()`.
- No file in `supabase/tests` uses a fixed `plan(N)`. `git grep -cE "select \* from plan\("` printed nothing.
- The resolve hand-over says the list is one `set_eq`, so it is one test. That is true: lines 69-87 are a single `set_eq`. Even with `no_plan`, the number of tests did not change.
- Other test files: 001 is the only test file both sides changed (merge base to each parent). The branch adds `pdig_trends_test.sql`. Main adds `pdttc_tiktok_trend_counts_test.sql`, `ps2013_album_takedown_test.sql`, `ps2013_takedown_drill_test.sql`, `ps203_place_kinds_test.sql` and `pt41_plan_album_test.sql`. Each comes from one side only and uses `no_plan`, so the merge cannot shift a count.

## 4. Targeted checks

- `timeout 900 pnpm --filter @tonightly/agents exec vitest run test/cost-map.test.ts`: 53 passed, 1 failed (54). The one failure is the known line, `cost map: the discovery readers and the Python code > matches the Python code on main`, which received only `services/ingest/tonightly_ingest/tiktok_trends_client.py: opens an outbound connection and is not listed in PYTHON_NETWORK_FILES`. Another task fixes it, so by the brief this counts as a pass. There are no other failures, and no complaint about `guard.py` or `categorise.py`.
- `timeout 900 pnpm --filter @tonightly/agents typecheck` (`tsc --noEmit`): pass, with no errors.
- SQL test (`001_coverage_test.sql`): NOT run. This cloud session has no Docker daemon or Postgres, so I judged it by reading (2b, 3).
- `pnpm install --frozen-lockfile` exited 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp) but installed every package. That is expected, not a finding. No CI or workflow was run.

## 5. Scope and rules

- `git diff --stat 493cee35 75cc80a4`: only `.handover/pdigfx-resolve.md`, `services/agents/src/guardrails/cost-map.ts` (-3 lines) and `supabase/tests/001_coverage_test.sql` (+1/-4) changed.
- No secrets, no personal data, no hard-coded paths, no workflow file and no vendor name. `main` is untouched.

## Did the merge undo anything round 1 accepted? No

Round 1 accepted two things: the check 39 rework in `supabase/tests/pdig_trends_test.sql`, and the `guard.py` line in the cost map.
- Main's side of the merge does not touch `pdig_trends_test.sql`, `trends/guard.py`, `config/trends/nairobi.toml` or the `20261208140000_pdig_01_trends.sql` migration. In `services/discovery` and `services/agents`, `git diff 493cee35^1 493cee35` lists none of them.
- The `guard.py` line survives once (2a).
- Main adds no new definition of `ranking.refresh_buzz` or `private.trends_record_buzz`. The only definitions are in b46_01, b46_03 and pdig_01.
- Main's `ps2013_01_takedown_gaps` adds a `before insert` trigger on `ranking.buzz_observations`. It drops rows only for removed or taken-down items, so the pdig fixture places are not affected and the round 1 reasoning stands. I did not run it: there is no database here.
- No migration timestamps clash between the two sides.
