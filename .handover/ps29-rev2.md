# Hand-over: ps29 rev2 (review round 2)

Status: finished
Model and effort I ran as: Opus 5.5, high
Branch: claude/ps29-rev2-a1-n3ij44 (from origin/oracle/ps29 at 01428162)
Report: .review/ps29-r2.md (4 findings: 0 blockers, 1 major, 2 minor, 1 low; Verdict: fix needed)

## The round 1 major

Fixed in the code. The trigger `places_editorial_drop` now fires only when the listing goes to `removed`
(`new.listing_status = 'removed' and old.listing_status is distinct from new.listing_status`), so
`hidden` to `removed` fires too. I checked every way a place listing leaves `live` on main:
- B21 remove (admin_remove_listing, from a listing-status change or a takedown "remove") sets `removed`: picks go.
- Moderation hide, merge, takedown hide, takedown reject/correct, appeal-style restore, merge undo: `hidden` and back: picks stay.
- A removed listing brought back by the founder: picks are already gone (a removal is final, as before).
- Source purges (b08_09 and the b27 vendor purge) set `hidden`, not `removed`, and no code deletes a place row: a purged place now keeps its picks. Report finding 2 (minor).

Tests that cover it:
- apps/admin/test/unit/editorial-rules.test.ts (new case, ran, passes; by reading, it fails on the old trigger text, which held `'hidden'` and no `= 'removed'`).
- apps/api/test/contract/editorial.test.ts (hidden left out, 10 rows kept, back in place when live, removed drops it to 9): read, logic correct, not run (needs the database).
- supabase/tests/ps29_editorial_test.sql section 9: not run; will FAIL at line 207 on its first run (place 6 has a pick this month and next month, the count is 2, the test expects 1). Report finding 1 (major). The fix is one `and month = pg_temp.month()`.

## Other checks
- Hide one pick, remove another, un-hide: the remove renumbers every row after it, hidden ones included, so positions stay unique and within 1 to 20. A hidden pick counts towards the 20 (row count) and publish refuses it with "cannot publish; remove or re-check: <name> (its listing is hidden)".
- Builder's limit (hidden pick in a published month shows below 10, admin counts rows): minor, finding 3. The curator sees a red "its listing is hidden" badge on that row but a green "10 of 10–20" count and no below-10 warning.
- Round 1 findings 2 (lock order) and 3 (position gaps): not reached more often. The trigger now fires on fewer changes, and no code path deletes a place row.
- Rules: no secrets, no real people's data, no workflow or `main` changes in the fix diff.

## Tests run (targeted, in this container)
- `pnpm install --frozen-lockfile`: exit 1 on ignored build scripts (esbuild, sharp), packages linked.
- `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo run build`: exit 0.
- `pnpm --filter @tonightly/admin test`: ` Test Files  6 passed (6)` / `      Tests  61 passed (61)`
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/editorial/vitest.config.ts`: ` Test Files  1 passed (1)` / `      Tests  6 passed (6)`
- `pnpm --filter @tonightly/api run typecheck`: output only `$ tsc --noEmit` (no errors).
- Not run: the pgTAP file and the API contract test (no database here; they gate later on the server). "Tests: pass" in the report means the runs above passed; finding 1 says the pgTAP file will fail when it runs.

## Founder said

(nothing)
