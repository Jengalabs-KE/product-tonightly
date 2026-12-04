# pui41 review round 1: hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pui41-rev1-a1-bbykjw (base dbf780ff, the tip of oracle/pui41)
Report: `.review/pui41-r1.md`. 6 findings: 0 blockers, 0 majors, 5 minors, 1 low. Tests: pass. Verdict: minors only.

## Round 1 earned (decision 144 (6))
- "Done when" with a test per edge case: yes. Plan row 133.41 lists one contract test per case. The builder's self-check maps each case to a unit test in `buzz-map.test.ts` and a contract test in `test/contract/buzz.test.ts`.
- Tests the diff touches, plus typecheck and lint, with output pasted: yes. The hand-over pastes the count lines for buzz-map with route-table (26), coverage with cost-map (4), contracts (23), both typechecks, and eslint on the changed files. Database tests are listed as not run.
- Self-check and known limits: yes. Both are there. The limits cover the footer, the `eventFlags` copy, places having no warning flag, the hourly job, and the read failure.
- Result: earned.

## Look for, 1 to 10
1. Scope: it does all of the row and nothing extra. The extra file `apps/api/test/buzz-map.test.ts` is a database-free unit test, which is fine. `GET /explore` is untouched. Footer: keeping the full built text is right. It matches doc 19 line 129, and `packages/ranking` may not change. The plan row's quote is the one to update (note in the report, not a finding).
2. Leaks: none found. Both buzz routes read the item as the caller, with the same RLS select as the detail routes (`listing_status = 'live' or is_staff`), so hidden, removed and candidate items get the same 404. Bad ids get 400 from the `Uuid` params. Staff can see non-live items, but `buzz_labels()` requires live, so staff get nulls, not buzz. Sources are read only after a label passes. Counts and families come from `ranking.buzz` counts. Link `source` is `public.sources.name` (an outlet or seller), never a post author. `ranking.creditLink` in the writer refuses Instagram, Facebook and TikTok links, so no handle-bearing social URL reaches the table today. Closed places: finding 1.
3. Held and opted-out: the label is null (`buzz_labels()` filters held, opted-out, label null, not live, cancelled). The sheet is then null, and `readBuzzSources` is never called (`read.ts:34`). `buzz_sources()` also re-checks label and held itself. The contract test checks the raw text for buzz words.
4. Warning rules: `eventFlags` matches `ranking.event_flags` for `sold_out` and `not_rechecked` (same `<` comparisons, 48 hours and 3 days), and adds `cancelled`. It hard-codes the values instead of reading the city's `stale` config: finding 4 (no wrong result today, because the Nairobi values are the defaults). Places: no sold-out, cancelled or not-re-checked flag applies by spec. `closed_temporarily` is not a warning that wins in doc 19, so a label there follows the spec. `closed_permanently` keeps a label for up to an hour: finding 1.
5. 48 hours: correct, and consistent with `refresh_buzz` (`>= as_of - 48h`). Times are absolute instants. I checked that `Date.parse` reads Postgres jsonb timestamps with microseconds and `+03:00` offsets. Stale labels when the hourly job stops: finding 2. Ended or postponed events between runs: finding 3.
6. Errors and cost: the buzz read uses `rankingDb`, a separate `deps.db.service` transaction, so a failure never breaks the caller's transaction. The detail route logs ids only and returns `buzz: null`. The buzz routes let errors through to the normal 500. Cost per request: the detail routes gain 1 query (`buzz_labels`). The buzz routes make 1 caller select plus 1 or 2 service queries, using indexed lookups. The "read" limit class and `access: public` match `getPlace`. No paid call, so nothing to add to the cost map. The route-table, coverage and cost-map tests pass. A buzz value that broke the contract would 500 the whole detail page through response validation. Every value is constrained in the database (family and signal checks, `sources.name` not null), so I found no real case.
7. Contract: `buzz` sits on `Place` and `Event` only, not on `PlaceCard` or `EventCard`, so the list routes are unaffected. No other module uses `Place`, `Event`, `PlaceResponse` or `EventResponse`. `.nullable().optional()` is fine; the API always sends the field.
8. `test/contract/buzz.test.ts`, read against the migrations: the inserts match the columns and checks.
   - `events`: status `scheduled`, `listing_status` `hidden`, `label` `verified`, and `place_id` set to satisfy `events_has_venue`.
   - `sources`: `type` `site`, `licence_class` `public_page`, `url_or_handle` unique.
   - `buzz_observations`: a hex `voice_key`, family `press`, channel `mention`, url `https?`.
   - `ranking.buzz`: every not-null column is set.
   - Events RLS lets anon read cancelled live events, so the cancelled case reaches the code and does not 404.
   - Weak spots: the signed-in test passes when everything is null (finding 5), and one test name lists a case it does not test (finding 6).
9. Merge: no hand merge needed. `git merge-tree` against `origin/main` is clean. `main`'s `routes.ts` change is two unrelated lines (`cancelPlan` and `reopenPlan` responses).
10. Rules: nothing in `packages/ranking` changed. No migration, no lockfile change, no workflow change. No secrets. Fixtures are invented ("Test Place", "Mookh Test Tickets", `*.example.test`). No vendor name in the diff's files.

## Tests
- `TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/buzz-map.test.ts test/route-table.test.ts test/coverage.test.ts test/cost-map.test.ts`: Test Files 4 passed (4), Tests 30 passed (30)
- `timeout 900 pnpm --filter @tonightly/contracts exec vitest run`: Test Files 3 passed (3), Tests 23 passed (23)
- `timeout 900 pnpm --filter @tonightly/contracts typecheck`: clean
- `timeout 900 pnpm --filter @tonightly/api typecheck`: clean (after building `@tonightly/geo` and `@tonightly/huddle-engine`)
- eslint on the changed files: clean
- Not run, need the database: `apps/api/test/contract/buzz.test.ts`, `places-approvals-system.test.ts`, `linkouts.test.ts`, `linkouts-db.test.ts`, `trending.test.ts`.
- Setup note: `pnpm install --frozen-lockfile` exited 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts skipped). The packages were installed and every test above ran. The lockfile did not change.

## Founder said

(nothing)
