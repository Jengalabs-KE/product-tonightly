# ps209 rev1: review round 1 hand-over

Status: finished
Model: Opus 5.5, effort high
Branch: claude/ps209-rev1-a1-h0zri8, started from origin/oracle/ps209 (29349a05)
Report: `.review/ps209-r1.md`. 17 findings: 0 blockers, 7 majors, 9 minors, 1 low. Tests: pass. Verdict: fix needed.

## Round 1 earned (decision 144 (6))

- Build brief "Done when" with a test per case: yes. The summary in the review brief maps every case to tests 1 to 45. The build brief file itself is not in the repo, so I checked the summary.
- Pasted output of the touched tests in `.handover/ps209-build.md`: yes, as count lines ("20 passed, 2 deselected", "Tests 39 passed (39)", ruff and tsc clean). These are summary lines, not full output.
- Self-check and known limits: yes, both sections are there.

Round 1 was earned.

## Each rule and "Look for" point

1. Matches plan/20, nothing extra. No: findings 2, 3, 4, 6, 7 and 8. Nothing extra was found beyond the `instagram` field (2).
2. SQL by reading. A helper diffed every replaced function, policy and check against its latest definition on main. No other source loses a rule (finding 17 is the one guard change). No enum is changed (check constraints only). Version order is fine. RLS is on all 3 new tables. Every `security definer` function has `search_path = ''`. Gaps in the append-only rules: finding 16. No later main migration overrides ps209.
3. Getting past the switches:
   - Import into a paused source or market: the importer refuses it and the database returns 55000. That holds.
   - Switching on without a founder: finding 5. Any UUID works as the actor.
   - Curator doing a founder action: `admin_source_update` and `admin_switch_set` stay founder-only. That holds.
   - Review text on where vendor text is off: `source_review_text_on` starts with `review_text_on`. That holds.
   - Own data beating another source: rank 7 in the recompute. That holds.
   - The dry run on a paused source breaks: finding 1.
4. Personal data: the `instagram` field (2), unscrubbed address and URL query strings (4), file text in process logs (10). Trend files: the tripwire keys refuse the whole file, and rows are `'*'` with no link. That holds.
5. Hostile folders: finding 11. The allow-list `pick()` never iterates a record, and bad encoding is replaced and counted. That holds.
6. Takedown and purge: copies left behind (7). The block triggers drop re-imports at the door. That holds. The block table's foreign key breaks the retention job (16).
7. The 45 tests: all exist except `own_on_refuses_non_founder_actor`, the second half of test 20. Some do not test the whole rule (14). The in-memory store passes where Postgres would fail: the dry run (1). The in-memory store also has none of the database triggers.
8. Admin: roles match the plan (own.takedown for curator, ops and founder; the own review-text switch founder-only with 10+ characters), and the inputs are checked by zod and SQL. A `review_text` decision row is missing (12).
9. Repo rules:
   - No secrets, real data or hard-coded hosts. The samples are made up (`.example`).
   - No `main` changes, and no AI credit in the branch.
   - No GitHub Actions were touched or run.
   - Rule 1 / DECISIONS #46 against review text: finding 13 says what the code allows when the switch is on.

## Tests run (targeted, about 5 minutes)

`services/own-import`, Python 3.13 venv outside the repo (3.12 not installed here):
```
ruff check .            -> All checks passed!
ruff format --check .   -> 24 files already formatted
timeout 900 python3 -m pytest -m "not db"
tests/test_delivery.py ..   tests/test_formats.py ......   tests/test_import.py ...........   tests/test_network.py .
======================= 20 passed, 2 deselected in 0.34s =======================
```
`pnpm install --frozen-lockfile` exited 1 with ERR_PNPM_IGNORED_BUILDS only (esbuild, sharp). Then:
```
pnpm --filter @tonightly/admin typecheck -> tsc --noEmit (clean)
pnpm --filter @tonightly/admin lint      -> eslint . (clean)
pnpm --filter @tonightly/admin test      -> Test Files 3 passed (3)  Tests 39 passed (39)
```
No Docker, database or GitHub Actions were used. The pgTAP file, the `db` tests and `test:db` did not run. They are owed to the server gate.

## Founder said

(nothing)
