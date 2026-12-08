# ps30 rev1 hand-over (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/ps30-rev1-a1-2qvc0c (from origin/oracle/ps30 at e1523901)
Report: `.review/ps30-r1.md`. 14 findings: 0 blockers, 7 majors, 6 minors, 1 low. Tests: pass. Verdict: fix needed.

## Round 1 earned? (decision 144 (6))

1. The build brief's "Done when" has a test for each edge case: yes. The builder's self-check names a test for each line (rules.test.ts, paths.test.ts, tilly.test.ts, admin unit and database tests, ps30_advisory_test.sql, eval ADV-01).
2. The build hand-over pastes the test, typecheck and lint output of what the diff touches: tests yes (count lines for api advisory, admin, contracts, agents eval, route-table and coverage). Typecheck and lint get one summary line, not pasted output. Recorded as finding 13 (minor); not counted as missing.
3. It has a self-check and known limits: yes (both sections, plus "What is left or risky" 1 to 6).

So round 1 was earned.

## Build "Done when": what holds and what does not

- Active from 00:00 on the first day to the end of the last day, Nairobi time: holds. Multi-day Ask windows break it in use (finding 6).
- "hide" drops places and events; "warn" keeps them with the message; "hide" wins: holds for places. Fails for events with no place row (finding 5) and for warned events in Tilly's answers (finding 4).
- Each suggestion path applies it: search, feeds, events list, Ask (live), Tilly's picks and Let Tilly pick are wired. Fails for the finder's answer cache (finding 1), live web finds (finding 2), the notify pushes (finding 7), and Quick re-pick, Trending and collections (finding 8).
- Asking by name for a hidden area gets the reason and other areas: fails in what Tilly actually says (finding 3). Let Tilly pick does give the sentence.
- Existing plans, pitches, bookings and the place page are unchanged: holds.
- Only ops and founder can raise or lift, with an audit row: holds (migration reviewed: role gate, audit in the same transaction, row-level security, grants, `security definer` with `search_path = ''`, 1 to 14 days, applies after main's last migration).
- The protest-day ask is in the eval asks: holds (ADV-01). It mocks find_things with live web off, so it cannot catch findings 2 and 3.

## Builder's risky items 1 to 4

All four confirmed and filed as majors (findings 1, 4, 2 and 3). Where the fixes go: router.ts plus ask/runtime.ts, in a ps30 fix round cut from main after ps114 merges. ps114 (head 4b0f1ade) edits router.ts and also caches confident rules answers, which widens finding 1. It does not touch runtime.ts. main has neither change.

## Merge checks (dry runs with `git merge-tree`, nothing pushed)

- ps25: conflicts in ask/catalog.ts and places/routes.ts. Taking ps25's side drops the event advisory (finding 11). places/discovery.ts merges cleanly with both changes kept.
- ps29: conflicts in admin/src/contract/admin.ts, admin/test/db/rights.test.ts and api/src/app.ts (keep both sides).
- ps114: a conflict in services/agents/eval/suites.test.ts (keep both describes).

## Tests run (targeted only; each wrapped in `timeout 900`)

`pnpm install --frozen-lockfile` exited 1 on ignored build scripts but linked. Before the api run I built @tonightly/huddle-engine and @tonightly/geo with `pnpm --filter <package> run build`. @tonightly/contracts has no build script.

- `pnpm --filter @tonightly/api exec vitest run --config src/modules/advisory/vitest.config.ts`
  ` Test Files  3 passed (3)` / ` Tests  26 passed (26)`
- `pnpm --filter @tonightly/admin test`
  ` Test Files  4 passed (4)` / ` Tests  43 passed (43)`
- `pnpm --filter @tonightly/contracts exec vitest run test/advisory.test.ts`
  ` Test Files  1 passed (1)` / ` Tests  2 passed (2)`
- `pnpm --filter @tonightly/agents eval:suites`
  ` Test Files  1 passed (1)` / ` Tests  4 passed (4)`
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/coverage.test.ts test/route-table.test.ts`
  ` Test Files  2 passed (2)` / ` Tests  13 passed (13)`

Not run (not counted as run): the database tests (supabase/tests/ps30_advisory_test.sql, apps/admin/test/db/advisory.test.ts, rights.test.ts, apps/api/test/contract/advisories.test.ts). There is no database or Docker here; they gate later on the server. No typecheck or lint was run (the brief did not ask for them).

## Rules

No secrets, no real people's data, no workflow or `main` changes in the diff. Nothing was pushed except this branch. Files touched: `.review/ps30-r1.md` and `.handover/ps30-rev1.md` only.

## Founder said

(nothing: Nilay did not write in this session)
